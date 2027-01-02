#!/usr/bin/env bash
# Makes a site at Google Cloud, or changes it after a change in this folder:
#
#   deploy/google/up.sh <name of the project>             the test site
#   deploy/google/up.sh <name of the project> <address>   the real one, for example www.example.org
#
# Each has a project of its own. To change the real site later its project is enough.
# Whoever runs it owns the project and its bill, or will own them: what is missing is made.
# docs/deploy.md says how, and what it costs. Nothing changes before a "yes" is typed.
set -euo pipefail
cd "$(dirname "$0")"

fail() {
  echo "$1" >&2
  exit 1
}

project=${1:-}
[[ $project =~ ^[a-z][a-z0-9-]{4,28}[a-z0-9]$ ]] ||
  fail 'Name the project: 6 to 30 small Latin letters, digits and dashes, for example rodnapamet-test.'
domain=${2:-}
[[ -z $domain || $domain =~ ^www\.([a-z0-9-]+\.)+[a-z]{2,}$ ]] ||
  fail 'Name the address of the real site as visitors write it, beginning with "www.".'
region=europe-west1
state=gs://$project-state
repository=https://github.com/RodnaPamet/rodnapamet

ask() {
  local answer
  read -r -p "$1 (yes/no) " answer
  [[ $answer == yes ]] || fail 'Then nothing more happens.'
}

if ! gcloud projects describe "$project" --format=none 2>/dev/null; then
  ask "You have no project $project at Google Cloud. Make it?"
  gcloud projects create "$project" --name=RodnaPamet
fi

if [[ $(gcloud billing projects describe "$project" --format='value(billingEnabled)') != True ]]; then
  accounts=$(gcloud billing accounts list --filter=open=true --format='value(name.basename())')
  account=${BILLING_ACCOUNT:-$accounts}
  [[ -n $account ]] || fail 'Google needs a way to pay first: https://console.cloud.google.com/billing/create'
  if [[ $(wc -w <<<"$account") -gt 1 ]]; then
    gcloud billing accounts list --filter=open=true
    fail "Several accounts can pay. Choose one: BILLING_ACCOUNT=<its ID> $0 $project"
  fi
  ask "Shall the account $account pay for $project?"
  gcloud billing projects link "$project" --billing-account="$account" --format=none
fi

echo 'Switching on what the site needs. This can take a few minutes.'
more=()
[[ -z $domain ]] || more=(certificatemanager.googleapis.com compute.googleapis.com)
gcloud services enable --project="$project" "${more[@]}" \
  artifactregistry.googleapis.com \
  billingbudgets.googleapis.com \
  cloudbilling.googleapis.com \
  cloudresourcemanager.googleapis.com \
  cloudscheduler.googleapis.com \
  iam.googleapis.com \
  iamcredentials.googleapis.com \
  logging.googleapis.com \
  monitoring.googleapis.com \
  observability.googleapis.com \
  run.googleapis.com \
  secretmanager.googleapis.com \
  serviceusage.googleapis.com \
  sqladmin.googleapis.com \
  storage.googleapis.com \
  sts.googleapis.com

# What has been made is remembered in a bucket that nobody else can read.
if ! gcloud storage buckets describe "$state" --format=none 2>/dev/null; then
  gcloud storage buckets create "$state" --project="$project" --location="$region" \
    --uniform-bucket-level-access --public-access-prevention
  gcloud storage buckets update "$state" --versioning
fi

# OpenTofu acts as whoever is signed in here.
GOOGLE_OAUTH_ACCESS_TOKEN=$(gcloud auth print-access-token)
export GOOGLE_OAUTH_ACCESS_TOKEN TF_VAR_project=$project

./tofu.sh init -input=false -reconfigure -lockfile=readonly -backend-config="bucket=${state#gs://}" >/dev/null

# What a project holds stays what it is: everything in it would have to be made anew.
held=$(./tofu.sh output -json | jq --raw-output '.site.value // empty')
if [[ -n $held ]]; then
  name=${held#https://}
  [[ $name == www.* ]] || name=
  [[ -z $domain || $domain == "$name" ]] || fail "$project holds $held already. Name another project."
  domain=$name
fi
export TF_VAR_domain=$domain

# Google writes to this mailbox when something goes wrong. It stays the one that was named before.
told=$(./tofu.sh output -json | jq --raw-output '.alarms.value // empty')
TF_VAR_alarms=${ALARMS:-${told:-$(gcloud config get-value account 2>/dev/null)}}
export TF_VAR_alarms
echo "When something goes wrong, Google writes to $TF_VAR_alarms. ALARMS=<mailbox> in front of this command changes it."

# What show.sh has closed stays closed. A new site for everybody begins closed, until somebody has looked at it.
seen=$({ gcloud run services describe site --project="$project" --region="$region" --format=json 2>/dev/null ||
  echo '{}'; } | jq --raw-output '[.status.traffic[]? | select(.percent > 0)] | max_by(.percent).revisionName // empty')
TF_VAR_closed=false
[[ -z $domain ]] || TF_VAR_closed=true
[[ -z $seen ]] || TF_VAR_closed=$(gcloud run revisions describe "$seen" --project="$project" --region="$region" \
  --format=json | jq 'any(.spec.containers[0].env[]?; .name == "CLOSED_PASSWORD")')
export TF_VAR_closed

# ready <secret> <image>: names the version that visitors see, if somebody has brought this secret and there is
# an image of that version.
ready() {
  local shown version
  gcloud secrets versions describe latest --secret="$1" --project="$project" --format=none 2>/dev/null || return 0
  shown=$(gcloud run services describe site --project="$project" --region="$region" \
    --format='value(spec.template.spec.containers[0].image)')
  version=${shown##*/images/site:}
  if gcloud artifacts docker images describe \
    "$region-docker.pkg.dev/$project/images/$2:$version" --format=none 2>/dev/null; then
    echo "$version"
  else
    echo "There is no image \"$2\" of the version that visitors see. Run this once more after the next deployment." >&2
  fi
}
# The worker comes once letters.sh has asked who sends our letters, and brings the scanner with it. The copier
# comes once there is a place at the second company.
TF_VAR_worker=$(ready TEAM_MAILBOX scanner)
TF_VAR_copier=$(ready BACKUP_STORE copier)
export TF_VAR_worker TF_VAR_copier
echo 'Now follows a list of everything that will be made or changed. The database takes about ten minutes.'
./tofu.sh apply

# Visitors see changed settings as they see a new version: a tenth of them first, and only if all is well.
if [[ $(gcloud run services describe site --project="$project" --region="$region" \
  --format='value(spec.template.spec.containers[0].image)') == */images/site:* ]]; then
  ./show.sh "$project" again
fi
[[ $TF_VAR_closed == false ]] || echo "Visitors see that it is closed. This opens it: deploy/google/show.sh $project open"

if [[ -n $domain ]]; then
  cat <<END

The real site:  https://$domain

Save these where the name of the site is looked after. They change nothing for visitors, and Google needs
them for the certificate. It takes up to an hour and is there when this says ACTIVE:
  gcloud certificate-manager certificates describe site --format='value(managed.state)' --project=$project
$(./tofu.sh output -json proofs | jq --raw-output '.[] | "  " + .')

Save these only on the day when visitors shall come here:
$(./tofu.sh output -json names | jq --raw-output '.[] | "  " + .')

Save this once at $repository/settings/variables/actions/new
  Name:   PRODUCTION
  Value:  $(./tofu.sh output -raw for_github)
and say at $repository/settings/environments who has to agree before "production"
changes. Then press "Run workflow" at $repository/actions/workflows/production.yml
END
  exit
fi

cat <<END

The test site:  $(./tofu.sh output -raw site)
Its password:   gcloud secrets versions access latest --secret=STAGING_PASSWORD --project=$project

So that every merge gets there by itself, save this once at $repository/settings/variables/actions/new
  Name:   STAGING
  Value:  $(./tofu.sh output -raw for_github)
and press "Run workflow" at $repository/actions/workflows/staging.yml
END
