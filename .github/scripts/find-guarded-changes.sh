#!/usr/bin/env bash
# Reports whether a change touches the limits this repository sets for itself: coverage floors,
# ratchet baselines, approved images, budgets, how long a page may take, and the share of mistakes
# that tests must notice. Such a change waits for Ivaylo (rule G15).
set -euo pipefail

base=$1
changed=$(git diff --name-only "$(git merge-base "$base" HEAD)" HEAD -- \
  coverage-floors.json 'tooling/ratchets/baselines/' '*/golden/*' budgets.json speed.json \
  '*/stryker.config.json')

if [[ -n "$changed" ]]; then
  echo "These limits changed:"
  echo "$changed"
  result=true
else
  echo "No limits changed."
  result=false
fi
echo "changed=$result" | tee -a "${GITHUB_OUTPUT:-/dev/null}"
