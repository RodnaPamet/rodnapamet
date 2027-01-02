#!/usr/bin/env bash
# Makes a key to a place for files and puts it into the store for secrets. up.sh calls it. It does nothing
# if there is a key already, unless it is asked for a new one:
#
#   deploy/google/key.sh <name of the project> <uploads, files, downloads or backup> new
#
# Nobody sees the key.
set -euo pipefail

project=${1:?Name the project.}
key=${2:?Name the key: uploads, files, downloads or backup.}
region=europe-west1
account=rodnapamet-$key@$project.iam.gserviceaccount.com

secrets() { gcloud secrets versions "$@" --project="$project" --quiet; }

case $key in
  uploads) name=UPLOADS bucket=$project-uploads ;;
  downloads) name=DOWNLOADS bucket=$project-files ;;
  backup) name=BACKUP_SOURCE bucket=$project-files ;;
  # Of the two parts this one is written last, so a run that stopped half-way starts again.
  files) name=FILES_SECRET_ACCESS_KEY bucket=$project-files ;;
  *)
    echo "There is no key $key." >&2
    exit 1
    ;;
esac

if [[ ${3:-} != new ]] && secrets describe latest --secret="$name" --format=none 2>/dev/null; then
  exit 0
fi

# Google needs a moment until it knows an account that has just been made.
for pause in 5 10 20 40 0; do
  if made=$(gcloud storage hmac create "$account" --project="$project" \
    --format='value(metadata.accessId,secret)'); then
    break
  fi
  [[ $pause -gt 0 ]] || exit 1
  sleep "$pause"
done
read -r id secret <<<"$made"
[[ -n $id && -n $secret ]] || {
  echo 'Google made a key, but did not say which.' >&2
  exit 1
}

# "printf" belongs to the shell, so no list of running programs shows what it prints.
save() { printf '%s' "$2" | secrets add "$1" --data-file=- --format=none; }
if [[ $key == files ]]; then
  save FILES_ACCESS_KEY_ID "$id"
  save "$name" "$secret"
else
  save "$name" "https://storage.googleapis.com $region $bucket $id $secret"
fi
echo "The key $key is made."
