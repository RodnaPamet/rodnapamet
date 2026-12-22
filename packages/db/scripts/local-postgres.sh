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
  local server=127.0.0.1:$port
  cd "$(dirname "$0")"
  ADMIN_DATABASE_URL="postgres://postgres@$server/postgres" \
    OWNER_DATABASE_URL="postgres://rodnapamet_owner@$server/$1" \
    APP_DATABASE_URL="postgres://rodnapamet_app@$server/$1" \
    SYSTEM_DATABASE_URL="postgres://rodnapamet_system@$server/$1" \
    node set-up.ts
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
  node fill.ts "postgres://postgres@127.0.0.1:$port/rodnapamet_full"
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
