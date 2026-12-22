#!/usr/bin/env bash
# Brings the version that is checked out to the test site at Google Cloud. GitHub does it after every
# merge (.github/workflows/staging.yml). By hand: deploy/google/deploy.sh <name of the project>
set -euo pipefail
cd "$(dirname "$0")/../.."

project=${1:?Name the project.}
region=europe-west1
registry=$region-docker.pkg.dev
version=$(deploy/version.sh)

run() { gcloud run "$@" --project="$project" --region="$region" --quiet; }

gcloud auth configure-docker "$registry" --quiet
for image in site worker; do
  docker buildx build --quiet --push --platform linux/amd64 --provenance=false \
    --file deploy/Dockerfile --target "$image" --build-arg VERSION="$version" \
    --tag "$registry/$project/images/$image:$version" .
done

# First the tables. If that fails, everything stays as it was: the old version works with new tables.
run jobs update set-up --image="$registry/$project/images/worker:$version"
run jobs execute set-up --wait

# Google sends visitors to the new version once it says that it is ready, and to the old one until then.
run services update site --image="$registry/$project/images/site:$version"

site=$(run services describe site --format='value(status.url)')
answer=$(curl --fail --silent --show-error --retry 5 --retry-all-errors "$site/api/v1/health")
if [[ $answer != *"\"$version\""* ]]; then
  echo "The test site should answer with $version, but says: $answer" >&2
  exit 1
fi
echo "The test site now shows $version."
