#!/usr/bin/env bash
# Every action is pinned as "owner/repo@<commit> # <tag>". This asks GitHub whether the commit really
# is that tag, so that a wrong or hostile commit cannot hide behind a trustworthy label.
set -euo pipefail

pins=$(grep -rhoE 'uses: +[^./][^@ ]+@[0-9a-f]{40} # v[0-9.]+' .github | sed 's/uses: *//' | sort -u)
[[ -n "$pins" ]] || { echo "No pinned actions found, so nothing was checked." >&2; exit 1; }

failed=0
while read -r action _ tag; do
  commit=${action#*@}
  repository=$(cut -d/ -f1,2 <<<"${action%@*}")
  # An annotated tag lists its commit on a second line that ends in ^{}.
  actual=$(git ls-remote "https://github.com/$repository" "refs/tags/$tag" "refs/tags/$tag^{}" |
    tail -n 1 | cut -f1)
  if [[ "$actual" == "$commit" ]]; then
    echo "ok    $repository $tag"
  else
    echo "WRONG $repository $tag is ${actual:-missing}, not $commit" >&2
    failed=1
  fi
done <<<"$pins"
exit "$failed"
