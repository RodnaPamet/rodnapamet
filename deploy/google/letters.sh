#!/usr/bin/env bash
# Asks who sends the letters of a site, sends one on trial, and then makes its worker:
#
#   deploy/google/letters.sh <name of the project>
#
# Run it again to change the answers. They go into the store for secrets and nowhere else.
# With an address behind it, it only sends another letter on trial, there:
#
#   deploy/google/letters.sh <name of the project> <address>
set -euo pipefail
cd "$(dirname "$0")"

fail() {
  echo "$1" >&2
  exit 1
}

project=${1:?Name the project.}
gcloud secrets describe SMTP_URL --project="$project" --format=none 2>/dev/null ||
  fail "There is no site in $project yet. Make it with up.sh, or repeat up.sh with the newest main."

draft=$(mktemp)
trap 'rm -f "$draft"' EXIT

# Signs in and hands over a letter. The password goes through a pipe, so no list of programs shows it.
trial() {
  local url=$1 address=$2 to=$3 result=0
  local server=${url##*@} name=${address##*@}
  cat >"$draft" <<END
From: RodnaPamet <$address>
To: $to
Subject: The letters of $project arrive
Date: $(LC_ALL=C date -R)
Message-ID: <$(date +%s).$project@$name>
Auto-Submitted: auto-generated

The site in $project can send letters to this mailbox.

Before its members get any, look at what your mail program knows about this one. In Gmail open
the three dots and then "Show original". SPF, DKIM and DMARC have to say PASS there.
If one does not, the name $name lacks a record: docs/deploy.md.
END
  echo "Sending a letter on trial to $to."
  printf 'url = "%s"\n' "$url" |
    curl --silent --config - --ssl-reqd --max-time 60 --output /dev/null \
      --mail-from "$address" --mail-rcpt "$to" --crlf --upload-file "$draft" || result=$?
  case $result in
    0) echo 'It is on its way. Open it, it says what to look for.' ;;
    67) fail "$server does not accept this address and password." ;;
    8 | 55 | 56) fail "$server lets us in, but takes no letter from $address to $to." ;;
    *) fail "$server can not be reached with encryption (curl says $result)." ;;
  esac
}

if [[ -n ${2:-} ]]; then
  saved() { gcloud secrets versions access latest --secret="$1" --project="$project"; }
  url=$(saved SMTP_URL)
  from=$(saved MAIL_FROM)
  from=${from##*<}
  trial "$url" "${from%>}" "$2"
  exit
fi

answer=
ask() {
  answer=
  while [[ -z $answer ]]; do read -r -p "$1 " answer; done
}

# In an address "@" is written as %40, and so on.
encoded() {
  local LC_ALL=C text=$1 letter number at
  for ((at = 0; at < ${#text}; at++)); do
    letter=${text:at:1}
    if [[ $letter == [a-zA-Z0-9._~-] ]]; then
      printf '%s' "$letter"
    else
      printf -v number '%d' "'$letter"
      printf '%%%02X' $((number & 255))
    fi
  done
}

ask 'The server that sends the letters, for example smtp.gmail.com:'
server=$answer
ask 'The address that they come from:'
address=$answer
read -r -p "The name to sign in with at the server? [$address] " name
echo 'The password. Google and others want one that is made for a program: https://myaccount.google.com/apppasswords'
password=
while [[ -z $password ]]; do read -r -s -p 'Nobody sees what you type: ' password; done
echo
read -r -p "Which mailbox gets the messages to the team? [$address] " team
team=${team:-$address}

# With these two numbers a server encrypts only after a greeting.
way=smtps
[[ $server != *:587 && $server != *:25 ]] || way=smtp
url=$way://$(encoded "${name:-$address}"):$(encoded "$password")@$server

trial "$url" "$address" "$team"

save() {
  printf '%s' "$2" |
    gcloud secrets versions add "$1" --data-file=- --project="$project" --quiet --format=none
}
save SMTP_URL "$url"
save MAIL_FROM "Родна Памет <$address>"
# The test site sends no texts to telephones. Their codes come as letters.
! gcloud secrets describe STAGING_SMS_MAILBOX --project="$project" --format=none 2>/dev/null ||
  save STAGING_SMS_MAILBOX "$team"
# up.sh looks for the last one.
save TEAM_MAILBOX "$team"

rm -f "$draft" # What follows takes the place of this program.

exec ./up.sh "$project"
