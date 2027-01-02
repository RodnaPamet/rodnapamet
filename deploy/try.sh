#!/usr/bin/env bash
# Builds our four images, starts them with an empty database as a hosting company would, and checks that
# they work together. It leaves the images behind, named after the version, and nothing else.
set -euo pipefail
cd "$(dirname "$0")/.."

VERSION=$(deploy/version.sh)
export VERSION
for name in ADMIN OWNER APP SYSTEM BACKUP STAGING STORAGE; do
  export "${name}_PASSWORD=$(openssl rand -hex 16)"
done
RATE_LIMIT_SECRET=$(openssl rand -hex 32) LINK_SECRET=$(openssl rand -hex 32)
SECOND_STEP_KEYS=$(openssl rand -hex 32) FILES_SECRET_ACCESS_KEY=$(openssl rand -hex 16)
BACKUP_KEY=$(openssl rand -hex 32)
export RATE_LIMIT_SECRET LINK_SECRET SECOND_STEP_KEYS FILES_SECRET_ACCESS_KEY BACKUP_KEY

# The whole output only when it fails: "--quiet" would hide the reason as well.
output=$(mktemp)
for image in site worker scanner copier; do
  docker buildx build --progress plain --load --file deploy/Dockerfile --target "$image" \
    --build-arg VERSION="$VERSION" --tag "rodnapamet-$image:$VERSION" . >"$output" 2>&1 || {
    tail -n 80 "$output" >&2
    rm "$output"
    exit 1
  }
  echo "rodnapamet-$image:$VERSION is built."
done
rm "$output"

# A server takes no storage without encryption, so the one for trying has to say who it is.
PAPERS=$(mktemp --directory)
export PAPERS
openssl req -x509 -newkey rsa:2048 -nodes -days 1 -subj /CN=storage -addext subjectAltName=DNS:storage \
  -keyout "$PAPERS/key.pem" -out "$PAPERS/certificate.pem" 2>/dev/null
# The programs in the containers are somebody else than we are.
chmod -R a+rX "$PAPERS"

try() { docker compose --progress quiet --file deploy/compose.yaml "$@"; }

finish() {
  local result=$?
  [[ $result -eq 0 ]] || try logs --no-color --tail=40 >&2
  try --profile copier down --volumes --timeout=10 >/dev/null 2>&1
  rm -r "$PAPERS"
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

# What a second company gets: the database and the files, locked. A second run finds everything there.
stored() { try exec storage sh -c "cd /data/files && $1"; }
stored 'mkdir --parents ours/originals ours/gone/members theirs && echo "a family story" >ours/originals/1'
stored 'touch ours/gone/members/2'
for run in first second; do
  try run --rm copier || fail "The copier fails in its $run run."
done
stored 'test -s theirs/files/originals/1 && test -e theirs/files/gone/members/2' ||
  fail 'The copy lacks a file.'
[[ $(stored 'ls theirs/database theirs/done | grep -c 20') == 3 ]] ||
  fail 'There should be one copy of the database, and one record each for it and for the files.'
! stored 'grep -rq "family story" theirs' || fail 'The copy can be read without the key.'

try stop --timeout=10 site worker
for program in site worker; do
  code=$(docker inspect --format '{{.State.ExitCode}}' "$(try ps --all --quiet "$program")")
  # 143 is how a program ends that was asked to and has nothing left to do.
  [[ $code == 0 || $code == 143 ]] || fail "The $program did not end by itself, but with $code."
done
echo "The four images of $VERSION work together."
