#!/usr/bin/env bash
# Wakes the worker of a site, or lets it sleep. The real one is awake unless somebody says "off":
#
#   deploy/google/worker.sh <name of the project> on
#   deploy/google/worker.sh <name of the project> off
#
# While it sleeps, letters and new files wait. That of the test site costs about eleven cents an hour while it
# is awake, which is 80 dollars a month.
set -euo pipefail

project=${1:?Name the project.}
case ${2:-} in
  on) instances=1 ;;
  off) instances=0 ;;
  *)
    echo 'Say "on" or "off" behind the name of the project.' >&2
    exit 1
    ;;
esac

gcloud run worker-pools update worker --instances="$instances" \
  --project="$project" --region=europe-west1 --quiet
echo "The worker is $2. What it writes down:"
echo "https://console.cloud.google.com/run/worker-pools/details/europe-west1/worker/logs?project=$project"
