#!/usr/bin/env bash
# Makes the place at Scaleway for the locked copies of a site, or changes it after a change in this folder, and
# then the program at Google that brings them:
#
#   deploy/scaleway/up.sh <name of the project at Google>
#
# With "new" behind it, that program gets another key. docs/deploy.md says how, and what it costs.
# Nothing changes before a "yes" is typed.
set -euo pipefail
cd "$(dirname "$0")"

fail() {
  echo "$1" >&2
  exit 1
}

project=${1:?Name the project.}
gcloud secrets describe BACKUP_STORE --project="$project" --format=none 2>/dev/null ||
  fail "There is no site in $project yet. Make it with deploy/google/up.sh, or repeat that with the newest main."

is_known() {
  gcloud secrets versions describe latest --secret="$1" --project="$project" --format=none 2>/dev/null
}
# "printf" belongs to the shell, so no list of running programs shows what it prints.
save() {
  printf '%s' "$2" |
    gcloud secrets versions add "$1" --data-file=- --project="$project" --quiet --format=none
}

cat <<END
This needs a key of yours to Scaleway. Make one at https://console.scaleway.com/iam/api-keys, for yourself,
and let it end after an hour.
END
own=
while [[ -z $own ]]; do read -r -p 'Its access key, which begins with SCW: ' own; done
secret=
while [[ -z $secret ]]; do read -r -s -p 'Its secret key. Nobody sees what you type: ' secret; done
echo

iam=https://api.scaleway.com/iam/v1alpha1
scaleway() {
  printf 'header = "X-Auth-Token: %s"\n' "$secret" |
    curl --silent --show-error --fail --config - --max-time 60 "$@"
}
whose=$(scaleway "$iam/api-keys/$own") || fail 'Scaleway does not accept this key.'
keeper=$(jq --raw-output '.user_id // empty' <<<"$whose")
[[ -n $keeper ]] || fail 'This key belongs to a program. Make one for yourself.'

# OpenTofu acts with both: it remembers at Google what it makes at Scaleway.
GOOGLE_OAUTH_ACCESS_TOKEN=$(gcloud auth print-access-token)
SCW_DEFAULT_ORGANIZATION_ID=$(scaleway "$iam/users/$keeper" | jq --raw-output .organization_id)
SCW_DEFAULT_PROJECT_ID=$(jq --raw-output .default_project_id <<<"$whose")
export GOOGLE_OAUTH_ACCESS_TOKEN SCW_DEFAULT_ORGANIZATION_ID SCW_DEFAULT_PROJECT_ID
export SCW_ACCESS_KEY=$own SCW_SECRET_KEY=$secret TF_VAR_project=$project TF_VAR_keeper=$keeper

tofu() { ../google/tofu.sh -chdir=../scaleway "$@"; }
tofu init -input=false -reconfigure -lockfile=readonly -backend-config="bucket=$project-state" >/dev/null
echo 'Now follows a list of everything that will be made or changed at Scaleway.'
tofu apply
place=$(tofu output -raw place)

# What locks the copies. Another one would not open those that are there already, so it is made once.
if ! is_known BACKUP_KEY; then
  # Only digits and the letters a to f: on paper nobody takes one for another.
  key=$(openssl rand -hex 20 | fold -w 5 | paste -s -d - -)
  cat <<END

This key opens the copies, and nothing else does:

    $key

On the day when they are needed there may be no Google to ask. So write it down where Google has no part in it,
on paper or in a password safe, and give it to a second person whom you trust.
END
  typed=
  while [[ $typed != "$key" ]]; do read -r -p 'Now type it from there: ' typed; done
  save BACKUP_KEY "$key"
fi

# s3 <name and secret of a key> <what to do with curl>: says what number the server answers with.
s3() {
  printf 'user = "%s"\n' "$1" |
    curl --silent --config - --aws-sigv4 aws:amz:fr-par:s3 --max-time 60 --output /dev/null "${@:2}"
}

if [[ ${2:-} == new ]] || ! is_known BACKUP_STORE; then
  echo 'Making the key of the program that brings the copies, and trying what it can do.'
  asked=$(tofu output -json copier | jq --compact-output '. + {description: "Brings the copies"}')
  made=$(scaleway --header 'Content-Type: application/json' --data "$asked" "$iam/api-keys")
  read -r id key <<<"$(jq --raw-output '"\(.access_key) \(.secret_key)"' <<<"$made")"
  trial=${place%% *}/${place##* }/done/trial
  refuse() {
    scaleway --request DELETE "$iam/api-keys/$id"
    fail "$1 The key is deleted again."
  }

  # Scaleway needs a moment until it knows a key that has just been made.
  for pause in 5 10 20 40 0; do
    version=$(s3 "$id:$key" --data-binary trial --request PUT \
      --write-out '%{http_code} %header{x-amz-version-id}' "$trial" || true)
    [[ $version != '200 '?* ]] || break
    [[ $pause -gt 0 ]] || refuse "The new key can not bring anything: Scaleway says $version."
    sleep "$pause"
  done
  removed=$(s3 "$id:$key" --request DELETE --write-out '%{http_code}' "$trial?versionId=${version#* }")
  [[ $removed == 403 ]] ||
    refuse "The new key must not be able to delete an older version, but Scaleway says $removed."
  removed=$(s3 "$id:$key" --request DELETE --write-out '%{http_code}' "$trial")
  [[ $removed == 204 ]] || refuse "The new key can not put anything away: Scaleway says $removed."

  # google/up.sh looks for this one.
  save BACKUP_STORE "$place $id $key"
  [[ ${2:-} != new ]] ||
    echo "The older key still works. Delete it at https://console.scaleway.com/iam/api-keys, all but $id."
fi

unset SCW_ACCESS_KEY SCW_SECRET_KEY # What follows needs nothing from Scaleway.
exec ../google/up.sh "$project"
