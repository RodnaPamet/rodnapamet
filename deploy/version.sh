#!/usr/bin/env bash
# The name of the version that is checked out: when its last change was made (UTC), and which one it is.
set -euo pipefail
cd "$(dirname "$0")"
TZ=UTC git log -1 --date=format-local:%Y-%m-%d.%H%M --format=%cd.%h --abbrev=7
