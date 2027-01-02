#!/usr/bin/env bash
# Builds our three images, starts them with an empty database as a hosting company would, and checks that
# they work together. It leaves the images behind, named after the version, and nothing else.
set -euo pipefail
cd "$(dirname "$0")/.."

VERSION=$(deploy/version.sh)
export VERSION
for name in ADMIN OWNER APP SYSTEM STAGING; do
  export "${name}_PASSWORD=$(openssl rand -hex 16)"
done
RATE_LIMIT_SECRET=$(openssl rand -hex 32) LINK_SECRET=$(openssl rand -hex 32)
SECOND_STEP_KEYS=$(openssl rand -hex 32) FILES_SECRET_ACCESS_KEY=$(openssl rand -hex 16)
export RATE_LIMIT_SECRET LINK_SECRET SECOND_STEP_KEYS FILES_SECRET_ACCESS_KEY

# The whole output only when it fails: "--quiet" would hide the reason as well.
output=$(mktemp)
for image in site worker scanner; do
  docker buildx build --progress plain --load --file deploy/Dockerfile --target "$image" \
    --build-arg VERSION="$VERSION" --tag "rodnapamet-$image:$VERSION" . >"$output" 2>&1 || {
    tail -n 80 "$output" >&2
    rm "$output"
    exit 1
  }
  echo "rodnapamet-$image:$VERSION is built."
done
rm "$output"

try() { docker compose --progress quiet --file deploy/compose.yaml "$@"; }

finish() {
  local result=$?
  [[ $result -eq 0 ]] || try logs --no-color --tail=40 >&2
  try down --volumes --timeout=10 >/dev/null 2>&1
  exit $result
}
trap finish EXIT

fail() {
  echo "$1" >&2
  exit 1
}

try up --detach
site=http://$(try port site 3000)

deploy/smoke.sh "$site" "$VERSION"

# There is a file that harms nobody and that every scanner has to find. Finding it proves that ours is
# awake and that the worker can reach it.
for _ in {1..20}; do
  try exec worker node apps/worker/src/main.ts scanner >/dev/null 2>&1 && break
  sleep 0.5
done
try exec worker node apps/worker/src/main.ts scanner || fail 'The scanner does not find a harmful file.'
try exec worker node apps/worker/src/main.ts converters ||
  fail 'The converters do not work, or a hostile file could get out of them.'

# A scanner that knows no signatures would call every file clean.
if timeout 120 docker run --rm --network=none "rodnapamet-scanner:$VERSION" >/dev/null 2>&1; then
  fail 'The scanner starts although it knows nothing.'
elif [[ $? -eq 124 ]]; then
  fail 'The scanner does not say that it knows nothing.'
fi

# Every deployment runs this again, and then there is nothing to do.
try run --rm set-up || fail 'The database cannot be set up a second time.'

try stop --timeout=10 site worker
for program in site worker; do
  code=$(docker inspect --format '{{.State.ExitCode}}' "$(try ps --all --quiet "$program")")
  # 143 is how a program ends that was asked to and has nothing left to do.
  [[ $code == 0 || $code == 143 ]] || fail "The $program did not end by itself, but with $code."
done
echo "The three images of $VERSION work together."
