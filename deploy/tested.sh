#!/usr/bin/env bash
# Says which commit the test site shows: deploy/tested.sh <address of the test site>
set -euo pipefail
cd "$(dirname "$0")"

version=$(curl --fail --silent --show-error --max-time 60 "${1:?Name the address.}/api/v1/health" |
  jq --raw-output .version)
commit=${version##*.}
if [[ ! $commit =~ ^[0-9a-f]{7,40}$ ]] || ! git merge-base --is-ancestor "$commit" HEAD; then
  echo "The test site shows $version, which was never merged." >&2
  exit 1
fi
echo "$commit"
