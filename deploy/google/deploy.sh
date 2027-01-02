#!/usr/bin/env bash
# Brings the version that is checked out to a site at Google Cloud. GitHub does it: after every merge for
# the test site, when somebody asks for it for the real one. By hand:
#
#   deploy/google/deploy.sh <name of the project>
set -euo pipefail
cd "$(dirname "$0")/../.."

project=${1:?Name the project.}
region=europe-west1
registry=$region-docker.pkg.dev
version=$(deploy/version.sh)

run() { gcloud run "$@" --project="$project" --region="$region" --quiet; }

gcloud auth configure-docker "$registry" --quiet
# The pages have to know where files go and where they come from, so each site is built for its own places.
site=$(run services describe site --format=json |
  jq --raw-output '.spec.template.spec.containers[0].env[] | select(.name == "SITE_URL").value')
storage=https://storage.googleapis.com
for image in site worker scanner copier; do
  docker buildx build --quiet --push --platform linux/amd64 --provenance=false \
    --file deploy/Dockerfile --target "$image" --build-arg VERSION="$version" \
    --build-arg SITE_URL="$site" \
    --build-arg NEXT_PUBLIC_UPLOADS_URL="$storage/$project-uploads/" \
    --build-arg NEXT_PUBLIC_DOWNLOADS_URL="$storage/$project-files/" \
    --tag "$registry/$project/images/$image:$version" .
done

# The front door of the real site serves scripts, styles and fonts by itself. What earlier versions left
# there stays, because somebody may still read a page of theirs.
if gcloud storage buckets describe "gs://$project-public" --format=none 2>/dev/null; then
  kept=$(mktemp --directory)
  built=$(docker create --platform linux/amd64 "$registry/$project/images/site:$version")
  docker cp "$built:/srv/apps/web/.next/static" "$kept"
  docker rm "$built" >/dev/null
  gcloud storage rsync "$kept/static" "gs://$project-public/_next/static" --recursive --no-clobber \
    --cache-control='public, max-age=31536000, immutable'
  rm -r "$kept"
fi

# First the tables. If that fails, everything stays as it was: the old version works with new tables.
run jobs update set-up --image="$registry/$project/images/worker:$version"
run jobs execute set-up --wait

deploy/google/show.sh "$project" "$version"

# The next hour copies with it. This job is there once there is a second company.
if [[ -n $(run jobs list --filter='metadata.name=copier' --format='value(metadata.name)') ]]; then
  run jobs update copier --image="$registry/$project/images/copier:$version"
fi

# This tries the places for files and the programs that open them, as they are at Google. The job is there
# as soon as the worker is.
if [[ -n $(run jobs list --filter='metadata.name=trial' --format='value(metadata.name)') ]]; then
  run jobs update trial --image="$registry/$project/images/worker:$version"
  run jobs execute trial --wait
fi
