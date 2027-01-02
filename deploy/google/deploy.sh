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
# The pages have to know where files go and where they come from, so each site is built for its own places.
site=https://site-$(gcloud projects describe "$project" --format='value(projectNumber)').$region.run.app
storage=https://storage.googleapis.com
for image in site worker scanner; do
  docker buildx build --quiet --push --platform linux/amd64 --provenance=false \
    --file deploy/Dockerfile --target "$image" --build-arg VERSION="$version" \
    --build-arg SITE_URL="$site" \
    --build-arg NEXT_PUBLIC_UPLOADS_URL="$storage/$project-uploads/" \
    --build-arg NEXT_PUBLIC_DOWNLOADS_URL="$storage/$project-files/" \
    --tag "$registry/$project/images/$image:$version" .
done

# First the tables. If that fails, everything stays as it was: the old version works with new tables.
run jobs update set-up --image="$registry/$project/images/worker:$version"
run jobs execute set-up --wait

# The worker first, because a new site can write down something that an old worker does not know. There is
# none before letters.sh, and it sleeps unless worker.sh has woken it.
has_worker=$(run worker-pools list --filter='metadata.name=worker' --format='value(metadata.name)')
if [[ -n $has_worker ]]; then
  run worker-pools update worker \
    --container worker --image="$registry/$project/images/worker:$version" \
    --container scanner --image="$registry/$project/images/scanner:$version"
fi

# Google sends visitors to the new version once it says that it is ready, and to the old one until then.
run services update site --image="$registry/$project/images/site:$version"

answer=$(curl --fail --silent --show-error --retry 5 --retry-all-errors "$site/api/v1/health")
if [[ $answer != *"\"$version\""* ]]; then
  echo "The test site should answer with $version, but says: $answer" >&2
  exit 1
fi
echo "The test site now shows $version."

# This tries the places for files and the programs that open them, as they are at Google.
if [[ -n $has_worker ]]; then
  run jobs update trial --image="$registry/$project/images/worker:$version"
  run jobs execute trial --wait
fi
