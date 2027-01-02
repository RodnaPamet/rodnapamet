#!/usr/bin/env bash
# Asks a site that has just been started for what its visitors need, and fails if something is missing:
#
#   deploy/smoke.sh <address> <version>
#
# STAGING_PASSWORD is the password of a site that is not for everybody, CLOSED_PASSWORD that of one that is closed
# for a while. FRONT is the address in numbers of the site's front door, while its name still leads elsewhere.
set -euo pipefail

site=${1:?Name the address of the site.}
version=${2:?Name the version that it should show.}

fail() {
  echo "$site: $1" >&2
  exit 1
}

how=(--silent --max-time 30 --noproxy 'localhost,127.0.0.1,0.0.0.0')
name=${site#*://}
[[ -z ${FRONT:-} ]] || how+=(--resolve "${name%%/*}:443:$FRONT")
# What everybody else is told.
told=401
[[ -z ${CLOSED_PASSWORD:-} ]] || told=503
word=${CLOSED_PASSWORD:-${STAGING_PASSWORD:-}}
password=()
[[ -z $word ]] || password=(--user "anyone:$word")

# Which status an address answers with, and "ask" with the password.
status() { curl "${how[@]}" --output /dev/null --write-out '%{http_code}' "$@" || true; }
ask() { curl "${how[@]}" --fail "${password[@]}" "$@"; }

for _ in {1..60}; do
  ready=$(status "$site/api/v1/ready")
  [[ $ready != 200 ]] || break
  sleep 0.5
done
[[ $ready == 200 ]] || fail 'It is not ready.'
answer=$(ask "$site/api/v1/health") || fail 'It does not say which version it is.'
[[ $answer == *"\"$version\""* ]] || fail "It should show $version, but says: $answer"

[[ ${#password[@]} -eq 0 || $(status "$site/") == "$told" ]] || fail 'It is open without its password.'
home=$(ask "$site/") || fail 'The first page is missing.'
grep --quiet '<html[^>]* lang="bg"' <<<"$home" || fail 'The page in Bulgarian is missing.'
grep --quiet '<html[^>]* lang="en"' <<<"$(ask "$site/en")" || fail 'The page in English is missing.'

# The part that names the scripts of a page stands beside the framework, and is easily lost on the way.
headers=$(ask --dump-header - --output /dev/null "$site/")
grep --quiet --ignore-case "^content-security-policy: .*'sha256-" <<<"$headers" ||
  fail 'The page does not name its own scripts.'

# The first address in the page that begins and ends like this.
named() { grep --only-matching "$1[^\"\\\\ ]*$2" <<<"$home" | head -n 1 || true; }

# Scripts can come from another place than the page.
script=$(named /_next/static/chunks/ '\.js')
[[ -n $script ]] || fail 'The page has no script.'
kind=$(ask --output /dev/null --write-out '%{content_type}' "$site$script") || kind=nothing
[[ $kind == *javascript* ]] || fail "$script should be a script, but is $kind."

# Shrinking a picture needs a program of its own, which is easily lost on the way too. Without it the
# site answers with the whole picture.
picture=$(named /_next/static/media/ '\.webp')
[[ -n $picture ]] || fail 'The page has no picture of ours.'
size() { ask --header 'accept: image/webp' --output /dev/null --write-out '%{size_download}' "$1" || true; }
whole=$(size "$site$picture")
small=$(size "$site/_next/image?url=${picture//\//%2F}&w=32&q=75")
[[ $small -gt 0 && $small -lt $whole ]] || fail 'It cannot shrink a picture.'

echo "$site shows $version and has passed its test."
