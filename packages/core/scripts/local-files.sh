#!/usr/bin/env bash
# A throwaway file storage for development and tests: "start" or "stop". It speaks the language of
# Amazon S3, keeps nothing safe, and listens on this computer only.
set -euo pipefail

port=54330
version=v1.12.0
folder=${TMPDIR:-/tmp}/rodnapamet-files
programs=${XDG_CACHE_HOME:-$HOME/.cache}/rodnapamet/versitygw-$version

is_running() {
  # Without a signature it answers 403, which is an answer.
  curl --silent --noproxy '*' --max-time 2 --output /dev/null "http://127.0.0.1:$port/"
}

case ${1:-} in
start)
  # The folders inside "files" are the buckets of the site on this computer. Tests make their own.
  mkdir -p "$folder/files/development" "$folder/files/quarantine" "$folder/about"
  if is_running; then
    echo "Already running on port $port."
    exit 0
  fi
  if ! [[ -x "$programs/versitygw" ]]; then
    command -v go >/dev/null || { echo "Go is not installed. It builds the storage." >&2; exit 1; }
    echo "Building the storage. This takes about a minute, and only the first time."
    # Go compares what it downloads with its public list of checksums.
    GOBIN=$programs go install "github.com/versity/versitygw/cmd/versitygw@$version"
  fi
  # The same words as the development values in src/settings.ts. They open nothing else. The pages of
  # "pnpm dev" may send files here.
  nohup "$programs/versitygw" --port "127.0.0.1:$port" --region development \
    --access development --secret devonly --quiet \
    --cors-allow-origin http://localhost:3000 \
    posix --sidecar "$folder/about" "$folder/files" >"$folder/log" 2>&1 &
  echo $! >"$folder/pid"
  for _ in {1..50}; do
    if is_running; then
      echo "The storage runs on port $port."
      exit 0
    fi
    sleep 0.1
  done
  echo "The storage did not start:" >&2
  cat "$folder/log" >&2
  exit 1
  ;;
stop)
  [[ -f "$folder/pid" ]] || { echo "It was not started from here."; exit 0; }
  kill "$(cat "$folder/pid")" || true
  rm -rf "$folder"
  ;;
*)
  echo "Usage: $0 start|stop" >&2
  exit 2
  ;;
esac
