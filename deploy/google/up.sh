#!/usr/bin/env bash
# Makes the test site at Google Cloud, or changes it after a change in this folder:
#
#   deploy/google/up.sh <name of the project>
#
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
  gcloud projects create "$project" --name='RodnaPamet test site'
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
gcloud services enable --project="$project" \
  artifactregistry.googleapis.com \
  billingbudgets.googleapis.com \
  cloudbilling.googleapis.com \
  cloudresourcemanager.googleapis.com \
  iam.googleapis.com \
  iamcredentials.googleapis.com \
  logging.googleapis.com \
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

# The worker comes once letters.sh has asked who sends our letters, and once there is a version of it.
if gcloud secrets versions describe latest --secret=STAGING_SMS_MAILBOX --project="$project" \
  --format=none 2>/dev/null; then
  shown=$(gcloud run services describe site --project="$project" --region="$region" \
    --format='value(spec.template.spec.containers[0].image)')
  version=${shown##*/images/site:}
  if gcloud artifacts docker images describe \
    "$region-docker.pkg.dev/$project/images/scanner:$version" --format=none 2>/dev/null; then
    export TF_VAR_worker=$version
  else
    echo 'The worker has to wait for the next deployment. Run this once more after it.'
  fi
fi
./tofu.sh init -input=false -reconfigure -lockfile=readonly -backend-config="bucket=${state#gs://}" >/dev/null
echo 'Now follows a list of everything that will be made or changed. The database takes about ten minutes.'
./tofu.sh apply

cat <<END

The test site:  $(./tofu.sh output -raw site)
Its password:   gcloud secrets versions access latest --secret=STAGING_PASSWORD --project=$project

So that every merge gets there by itself, save this once at $repository/settings/variables/actions/new
  Name:   STAGING
  Value:  $(./tofu.sh output -raw for_github)
and press "Run workflow" at $repository/actions/workflows/staging.yml
END
