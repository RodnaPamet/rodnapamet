#!/usr/bin/env bash
# A throwaway PostgreSQL for development and tests: "start" or "stop". It keeps nothing safe, asks
# for no password, and listens on this computer only.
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

case ${1:-} in
start)
  if "$programs/pg_isready" --quiet --host=127.0.0.1 --port=$port; then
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
  echo "PostgreSQL runs on port $port."
  ;;
stop)
  run "$programs/pg_ctl" stop --mode=fast --silent --pgdata="$folder"
  run rm -rf "$folder"
  ;;
*)
  echo "Usage: $0 start|stop" >&2
  exit 2
  ;;
esac
