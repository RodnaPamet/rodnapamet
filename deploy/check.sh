#!/usr/bin/env bash
# Checks the descriptions of what we have at Google and at Scaleway. It needs no account at either.
set -euo pipefail
cd "$(dirname "$0")"

for company in google scaleway; do
  tofu() { google/tofu.sh -chdir="../$company" "$@"; }
  echo "deploy/$company"
  tofu fmt -check -diff -recursive
  tofu init -backend=false -input=false -lockfile=readonly -no-color >/dev/null
  tofu validate -no-color
  tofu test -no-color
done
