#!/usr/bin/env bash
# Gives the worker of a site one of its commands, and shows what it answers:
#
#   deploy/google/ask.sh <name of the project> failures
#   deploy/google/ask.sh <name of the project> replay <consumer> <position>
#
# "help" shows all of them. The worker itself goes on working, or sleeping: this is a program of its own, which
# ends with the answer.
set -euo pipefail

fail() {
  echo "$1" >&2
  exit 1
}

project=${1:?Name the project.}
shift
case ${1:-} in
  '') fail 'Write behind the project what the worker shall do, for example "failures".' ;;
  sealed | old-accounts | old-recordings) fail "\"$1\" needs a folder, which the program at Google does not have." ;;
  work) fail 'This would be a second worker. deploy/google/worker.sh wakes the one of the site.' ;;
  sign-out)
    # Google writes down for more than a year who asked for what, in these words.
    [[ ${2:-} == everybody ]] ||
      fail 'Only "sign-out everybody" can be asked from here: docs/procedures/sign-out.md.'
    ;;
esac
run() { gcloud run jobs "$@" --project="$project" --region=europe-west1; }

execution=$(run execute trial --args="$*" --async --format='value(metadata.name)')
echo 'Asked. The answer takes about a minute.' >&2

ended=
while [[ -z $ended ]]; do
  sleep "${PAUSE:-5}"
  ended=$(run executions describe "$execution" --format=json |
    jq --raw-output '.status.conditions[]? | select(.type == "Completed" and .status != "Unknown") | .status')
done

# What a program says needs a moment to arrive.
sleep "${PAUSE:-10}"
gcloud logging read "
  labels.\"run.googleapis.com/execution_name\"=\"$execution\"
  (log_id(\"run.googleapis.com/stdout\") OR log_id(\"run.googleapis.com/stderr\"))
" --project="$project" --bucket=programs --location=europe-west1 --view=_AllLogs --order=asc --format=json |
  jq --raw-output '.[] | .textPayload // (.jsonPayload | tojson)'

[[ $ended == True ]] || exit 1
