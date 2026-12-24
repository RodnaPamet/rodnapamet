#!/usr/bin/env bash
# The analysis by CodeQL succeeds even when it finds something. What fails then is a check of its own,
# "CodeQL", which GitHub sets on the last commit of a pull request after comparing it with main. This
# waits for that check, so that a finding stops a merge like any other fault. A check that never came
# proves nothing and counts as failed.
set -euo pipefail

commit=$1
end=$((SECONDS + ${WAIT_SECONDS:-600}))

while true; do
  # Other programs may call a check "CodeQL" as well. Only GitHub's own one compares findings.
  results=$(gh api "repos/$GITHUB_REPOSITORY/commits/$commit/check-runs?check_name=CodeQL&per_page=100" |
    jq --raw-output '[.check_runs[]
      | select(.app.slug == "github-advanced-security")
      | .conclusion // "unfinished"] | unique | join(" ")') || results=unreadable

  case "$results" in
    success)
      echo "This pull request brings no new finding."
      exit 0
      ;;
    '' | *unfinished* | unreadable) ;;
    *)
      echo "CodeQL ended with: $results. Its findings are under \"Files changed\" and \"Checks\"." >&2
      exit 1
      ;;
  esac

  if ((SECONDS >= end)); then
    echo "GitHub did not say within the time whether there are findings (${results:-no check})." >&2
    exit 1
  fi
  sleep "${PAUSE_SECONDS:-10}"
done
