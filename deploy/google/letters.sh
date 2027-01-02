#!/usr/bin/env bash
# Asks who sends the letters of a site, and then makes its worker:
#
#   deploy/google/letters.sh <name of the project>
#
# Run it again to change the answers. They go into the store for secrets and nowhere else.
set -euo pipefail
cd "$(dirname "$0")"

fail() {
  echo "$1" >&2
  exit 1
}

project=${1:?Name the project.}
gcloud secrets describe SMTP_URL --project="$project" --format=none 2>/dev/null ||
  fail "There is no site in $project yet. Make it with up.sh, or repeat up.sh with the newest main."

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

# Signs in and leaves again. The password goes through a pipe, so no list of programs shows it.
result=0
printf 'url = "%s"\n' "$url" |
  curl --silent --config - --ssl-reqd --max-time 30 --output /dev/null || result=$?
case $result in
  0 | 8 | 56) ;; # Some servers say nothing useful to somebody who sends no letter.
  67) fail "$server does not accept this address and password." ;;
  *) fail "$server can not be reached with encryption (curl says $result)." ;;
esac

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

exec ./up.sh "$project"
