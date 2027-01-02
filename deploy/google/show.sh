#!/usr/bin/env bash
# Shows visitors another version of a site at Google Cloud. To go back to the one before the last:
#
#   deploy/google/show.sh <name of the project> before
#
# With the name of a version instead of "before" it shows that one. deploy.sh has to have built it. With
# "again" it shows the same one with the settings that up.sh has changed since. The name of the one that is
# shown starts it anew, which a changed key needs.
# A tenth of the visitors see a newer version first. If anything fails, all of them see what they saw before.
# An older one is shown to everybody at once.
#
# It also keeps visitors out for a while, and lets them in again:
#
#   deploy/google/show.sh <name of the project> closed
#   deploy/google/show.sh <name of the project> open
#
# Of a closed site everybody sees that it is closed, also while its database is away. Whoever has its password sees
# it as it is. It stays closed, whichever version comes meanwhile, and opens only if all is well.
set -euo pipefail
export LC_ALL=C # Versions are compared as text.
cd "$(dirname "$0")"

fail() {
  echo "$1" >&2
  exit 1
}

project=${1:?Name the project.}
version=${2:?Name the version, or say \"before\", \"again\", \"closed\" or \"open\".}
region=europe-west1
images=$region-docker.pkg.dev/$project/images

run() { gcloud run "$@" --project="$project" --region="$region" --quiet; }

# What Google knows about the site. A "revision" is a version of it with the settings of its time.
site=$(run services describe site --format=json)
known() { jq --raw-output "$1" <<<"$site"; }
setting() { known ".spec.template.spec.containers[0].env[]? | select(.name == \"$1\") | .$2"; }
# Whether one of them is closed, and its version. The page that Google shows at the very beginning has none.
about() {
  run revisions describe "$1" --format=json | jq --raw-output '.spec.containers[0] |
    (if any(.env[]?; .name == "CLOSED_PASSWORD") then "closed" else "open" end)
    + " " + (.image | if contains("/images/site:") then sub(".*:"; "") else "" end)'
}

address=$(setting SITE_URL value)
FRONT=$(known '.metadata.annotations["rodnapamet.bg/front"] // empty')
export FRONT

now=$(known '[.status.traffic[] | select(.percent > 0)] | max_by(.percent).revisionName')
was=$(about "$now")
state=${was%% *}
shown=${was#* }
if [[ $version == closed || $version == open ]]; then
  [[ -n $shown ]] || fail 'There is no version of ours yet.'
  [[ $version == open ]] || cat <<END
While it is closed, whoever has the password comes in at $address/enter. The password:
gcloud secrets versions access latest --secret=CLOSED_PASSWORD --project=$project
END
  if [[ $state == "$version" ]]; then
    echo "$address is $state already."
    exit
  fi
  state=$version
  version=$shown
fi

# Who tries the site has to get in. The password of a closed one goes before that of the test site.
secret=
[[ -z $(setting STAGING_PASSWORD name) ]] || secret=STAGING_PASSWORD
[[ $state == open ]] || secret=CLOSED_PASSWORD
if [[ -n $secret ]]; then
  password=$(gcloud secrets versions access latest --secret="$secret" --project="$project") ||
    fail 'The password of the site is needed to try it. Repeat up.sh, which allows to read it.'
  export "$secret=$password"
fi

# It starts, but no visitor sees it yet.
start() {
  local secret=--remove-secrets=CLOSED_PASSWORD
  [[ $state == open ]] || secret=--update-secrets=CLOSED_PASSWORD=CLOSED_PASSWORD:latest
  run services update site --image="$images/site:$version" "$secret" --no-traffic --format=none
  next=$(run services describe site --format='value(status.latestCreatedRevisionName)')
}
if [[ $version == before ]]; then
  next=$(known '[.status.traffic[] | select(.tag == "before")][0].revisionName // empty')
  [[ -n $next ]] || fail 'No version was shown before this one.'
  [[ $next != "$now" ]] || fail "$shown is the one before already. Name an older version to go back further."
  older=$(about "$next")
  version=${older#* }
  # It may have been closed at that time, and now it is open, or the other way round.
  [[ $older == "$state $version" ]] || start
elif [[ $version == again ]]; then
  [[ -n $shown ]] || fail 'There is no version of ours to show again.'
  version=$shown
  next=$(known .status.latestCreatedRevisionName)
  [[ $(about "$next") == "$was" ]] || start
else
  [[ $version =~ ^[0-9]{4}-[0-9]{2}-[0-9]{2}\.[0-9]{4}\.[0-9a-f]+$ ]] || fail "$version is no version."
  start
fi

# There is no worker before letters.sh, and it sleeps unless somebody has woken it. Whether the site is closed is
# nothing to it.
has_worker=
[[ $was != "$state "* ]] ||
  has_worker=$(run worker-pools list --filter='metadata.name=worker' --format='value(metadata.name)')
change_worker() {
  [[ -z $has_worker ]] || run worker-pools update worker \
    --container worker --image="$images/worker:$version" \
    --container scanner --image="$images/scanner:$version" --format=none
}
send() { run services update-traffic site "$@" --format=none; }
give_up() {
  send --to-revisions="$now=100"
  fail "$1 Visitors see ${shown:-what they saw before}."
}

# A new site can write down something that an old worker does not know, so the worker is never the older
# of the two. Versions begin with their time.
if [[ $version < $shown || ($version == "$shown" && $state == closed) ]]; then
  # Whoever goes back or closes the site is in a hurry, and what they leave may not even answer.
  send --to-revisions="$next=100"
  change_worker
  ../smoke.sh "$address" "$version" || fail "Visitors see $version, but it has failed its test."
  exit
fi

if [[ $next != "$now" ]]; then
  change_worker
  send --to-revisions="$next=10,$now=90"
  how=(--silent --fail --max-time 30)
  name=${address#*://}
  [[ -z $FRONT ]] || how+=(--resolve "$name:443:$FRONT")
  met=0
  for asked in {1..300}; do
    answer=$(curl "${how[@]}" "$address/api/v1/health") || give_up 'The site did not answer a visitor.'
    [[ $answer != *"\"$version\""* ]] || met=$((met + 1))
    [[ $asked -lt 60 || $met -lt 5 ]] || break
  done
  [[ $met -ge 5 ]] || give_up "$version does not answer."

  # What "before" means. The page that Google shows at the very beginning is no version of ours.
  before=()
  [[ -z $shown || $version == "$shown" ]] || before=(--update-tags="before=$now")
  send --to-revisions="$next=100" "${before[@]}"
fi
../smoke.sh "$address" "$version" || give_up "$version has failed its test."
