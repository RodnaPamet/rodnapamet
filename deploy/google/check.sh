#!/usr/bin/env bash
# Checks the description of the test site without an account at Google.
set -euo pipefail
cd "$(dirname "$0")"

./tofu.sh fmt -check -diff -recursive
./tofu.sh init -backend=false -input=false -lockfile=readonly -no-color >/dev/null
./tofu.sh validate -no-color
./tofu.sh test -no-color
