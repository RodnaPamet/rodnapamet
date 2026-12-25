#!/usr/bin/env bash
# Starts the built site on the named database, runs a program that asks it at SITE, and stops it again:
# with-site.sh <database> <program> [<words for it>]. It needs "pnpm db:start" and "pnpm build" first.
set -euo pipefail
cd "$(dirname "$0")"

database=127.0.0.1:54329/$1
shift
log=$(mktemp)
# The site is as fast in "test" as on a server, but accepts a database on this computer.
NODE_ENV=test \
  APP_DATABASE_URL="postgres://rodnapamet_app@$database" \
  SYSTEM_DATABASE_URL="postgres://rodnapamet_system@$database" \
  ../../apps/web/node_modules/.bin/next start ../../apps/web --port 3200 >"$log" 2>&1 &
trap 'kill $!' EXIT

site=http://localhost:3200
if ! curl --silent --fail --output /dev/null \
  --retry 20 --retry-delay 1 --retry-connrefused "$site/api/v1/ready"; then
  echo "The site did not start:" >&2
  tail -n 20 "$log" >&2
  exit 1
fi
SITE=$site "$@"
