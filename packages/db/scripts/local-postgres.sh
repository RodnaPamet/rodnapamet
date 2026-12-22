#!/usr/bin/env bash
# A throwaway PostgreSQL for development and tests: "start" or "stop". It keeps nothing safe, asks
# for no password, and listens on this computer only. "fill" makes a second database in it, as full
# as the site is planned to become, for measuring speed.
set -euo pipefail

port=54329
folder=${TMPDIR:-/tmp}/rodnapamet-postgres

for programs in /usr/lib/postgresql/16/bin /opt/homebrew/opt/postgresql@16/bin \
  /usr/local/opt/postgresql@16/bin missing; do
  [[ -x "$programs/initdb" ]] && break
done
[[ $programs != missing ]] || { echo "PostgreSQL 16 is not installed." >&2; exit 1; }

# PostgreSQL refuses to run as root, as in a container.
run() {
  if [[ $EUID -eq 0 ]]; then (cd / && runuser -u postgres -- "$@"); else "$@"; fi
}

sql() {
  "$programs/psql" --quiet --no-psqlrc --tuples-only --no-align --set=ON_ERROR_STOP=1 \
    "postgres://postgres@127.0.0.1:$port/postgres" "$@"
}

# A database for the site on this computer, with the newest tables. Tests make their own.
prepare() {
  cd "$(dirname "$0")/.."
  sql --file=prisma/roles.sql
  if [[ -z $(sql --command="SELECT 1 FROM pg_database WHERE datname = '$1'") ]]; then
    sql --command="CREATE DATABASE $1 OWNER rodnapamet_owner"
  fi
  OWNER_DATABASE_URL="postgres://rodnapamet_owner@127.0.0.1:$port/$1" \
    pnpm --silent exec prisma migrate deploy >/dev/null
}

case ${1:-} in
start)
  if "$programs/pg_isready" --quiet --host=127.0.0.1 --port=$port; then
    prepare rodnapamet
    echo "Already running on port $port."
    exit 0
  fi
  if ! run test -f "$folder/PG_VERSION"; then
    run "$programs/initdb" --pgdata="$folder" --username=postgres --auth=trust \
      --encoding=UTF8 --locale=C.UTF-8 >/dev/null
  fi
  # Speed instead of safety: after a crash the folder is deleted, not repaired.
  run "$programs/pg_ctl" start --wait --silent --pgdata="$folder" --log="$folder/server.log" \
    --options="-p $port -c listen_addresses=127.0.0.1 -c unix_socket_directories='' \
      -c fsync=off -c synchronous_commit=off -c full_page_writes=off -c max_connections=200"
  prepare rodnapamet
  echo "PostgreSQL runs on port $port."
  ;;
fill)
  PGOPTIONS='-c client_min_messages=warning' \
    sql --command="DROP DATABASE IF EXISTS rodnapamet_full WITH (FORCE)"
  prepare rodnapamet_full
  node scripts/fill.ts "postgres://postgres@127.0.0.1:$port/rodnapamet_full"
  ;;
stop)
  run "$programs/pg_ctl" stop --mode=fast --silent --pgdata="$folder"
  run rm -rf "$folder"
  ;;
*)
  echo "Usage: $0 start|fill|stop" >&2
  exit 2
  ;;
esac
