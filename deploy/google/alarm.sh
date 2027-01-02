#!/usr/bin/env bash
# Lets alarms ring on purpose, so that somebody has seen each letter before it is needed. For the test site:
#
#   deploy/google/alarm.sh <name of the project> all
#   deploy/google/alarm.sh <name of the project> <alarm> <alarm> ...
#
# For most of them it writes the lines that our programs would write, marked with "trial". For "down",
# "certificate" and "copy" it changes something at Google, waits for a key, and puts it back.
# docs/procedures/alarms.md says more about each.
set -euo pipefail

fail() {
  echo "$1" >&2
  exit 1
}

by_site=(broken reads writes down certificate)
by_worker=(silence uploads letters texts rest failures rounds scanner)
by_copier=(copy)
every=("${by_site[@]}" "${by_worker[@]}" "${by_copier[@]}")

project=${1:?Name the project.}
shift
[[ $# -gt 0 ]] || fail "Name an alarm behind the project, or \"all\": ${every[*]}"
for one in "$@"; do
  [[ " all ${every[*]} " == *" $one "* ]] || fail "There is no alarm \"$one\"."
done

region=europe-west1
front=$(gcloud run services describe site --project="$project" --region="$region" --format=json |
  jq --raw-output '.metadata.annotations["rodnapamet.bg/front"] // empty')
[[ -z $front ]] || fail 'This is the real site. Its alarms are the same as those of the test site, so try them there.'

if gcloud run worker-pools describe worker --project="$project" --region="$region" --format=none 2>/dev/null; then
  known=("${by_site[@]}" "${by_worker[@]}")
else
  echo 'This site has no worker yet, so nobody has to watch it.'
  known=("${by_site[@]}")
fi
if gcloud run jobs describe copier --project="$project" --region="$region" --format=none 2>/dev/null; then
  known+=("${by_copier[@]}")
fi
wanted=("$@")
[[ $* != all ]] || wanted=("${known[@]}")
for one in "${wanted[@]}"; do
  [[ " ${known[*]} " == *" $one "* ]] || fail "The alarm \"$one\" is about a program that this site does not have yet."
done

token=$(gcloud auth print-access-token)
# ask <method> <address>, with what to send on its input. The key never stands among the words of a command.
ask() {
  curl --silent --show-error --fail-with-body --request "$1" \
    --config <(printf 'header = "Authorization: Bearer %s"\n' "$token") \
    --header "x-goog-user-project: $project" --header 'content-type: application/json' --data @- "$2"
}

# write <how often> <which program> <line>
write() {
  jq --null-input --arg project "$project" --arg region "$region" \
    --argjson often "$1" --arg program "$2" --argjson line "$3" '
    {
      logName: "projects/\($project)/logs/trial",
      resource: {
        type: $program,
        labels: (
          { project_id: $project, location: $region }
          + if $program == "cloud_run_revision" then { service_name: "site" } else { worker_pool_name: "worker" } end
        )
      },
      entries: [range($often) | { insertId: "\(now)-\(.)", jsonPayload: ($line + { trial: true }) }]
    }' | ask POST https://logging.googleapis.com/v2/entries:write >/dev/null
}

site=https://run.googleapis.com/v2/projects/$project/locations/$region/services/site
open() {
  echo "{\"ingress\": \"INGRESS_TRAFFIC_$1\"}" | ask PATCH "$site?updateMask=ingress" >/dev/null
}

back=()
declare -A alarms
# change <alarm> <how>: lets it ring for another reason than before. With "." it is as it was.
change() {
  jq "$2 | { conditions }" <<<"${alarms[$1]}" | ask PATCH \
    "https://monitoring.googleapis.com/v3/$(jq --raw-output .name <<<"${alarms[$1]}")?updateMask=conditions" >/dev/null
}
# ring <alarm> <its title> <how to change it>
ring() {
  alarms[$1]=$(gcloud monitoring policies list --project="$project" --format=json \
    --filter="displayName=\"$2\"" | jq '.[0] // empty')
  [[ -n ${alarms[$1]} ]] || fail 'This site has no such alarm yet. deploy/google/up.sh makes it.'
  back+=("change $1 .")
  change "$1" "$3"
}

put_back() {
  for one in "${back[@]}"; do
    $one || echo "This did not work: $one. deploy/google/up.sh $project does it as well." >&2
  done
  back=()
}
trap put_back EXIT

for one in "${wanted[@]}"; do
  case $one in
    broken) write 200 cloud_run_revision '{"route": "GET /api/v1/trial", "status": 500, "milliseconds": 1}' ;;
    reads) write 200 cloud_run_revision '{"page": "/[locale]/trial", "status": 200, "milliseconds": 4000}' ;;
    writes) write 200 cloud_run_revision '{"route": "POST /api/v1/trial", "status": 200, "milliseconds": 4000}' ;;
    # As if it had been awake until now.
    silence) write 1 cloud_run_worker_pool '{"task": "watch", "outcome": "done"}' ;;
    down)
      back+=('open ALL')
      open INTERNAL_ONLY
      ;;
    certificate)
      ring certificate 'The certificate ends soon' '.conditions[0].conditionThreshold.thresholdValue = 1000'
      ;;
    copy)
      ring copy 'The safety copy is late' \
        '.conditions[0].conditionPrometheusQueryLanguage |= (.query = "vector(1)" | .duration = "120s")'
      ;;
    *) write 20 cloud_run_worker_pool "{\"task\": \"watch\", \"late\": \"$one\"}" ;;
  esac
  echo "Tried: $one"
done

if [[ " ${wanted[*]} " == *" silence "* ]]; then
  echo "\"silence\" rings ten minutes later, and only while the worker sleeps: deploy/google/worker.sh $project off"
fi
echo 'Each of them writes a letter within a quarter of an hour, and another one when it is over.'
if [[ ${#back[@]} -gt 0 ]]; then
  read -r -p 'Once the letters have come, press Enter. Then everything is put back. ' _ || true
fi
