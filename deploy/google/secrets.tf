# Passwords are made up here once and go straight to Google's store for secrets. OpenTofu writes neither
# them nor the addresses that contain them into what it remembers.

locals {
  admin = "rodnapamet_admin"

  # Each program gets only what it needs. Every name is a setting in docs/settings.md, and those that begin
  # with "STAGING_" are for a test site only. The site hears "CLOSED_PASSWORD" only while it is closed.
  secrets_of = {
    for program, names in local.all_secrets_of :
    program => [for name in names : name if !(local.is_real && startswith(name, "STAGING_"))]
  }
  all_secrets_of = {
    site = [
      "APP_DATABASE_URL",
      "SYSTEM_DATABASE_URL",
      "RATE_LIMIT_SECRET",
      "LINK_SECRET",
      "SECOND_STEP_KEYS",
      "STAGING_PASSWORD",
      "CLOSED_PASSWORD",
      "UPLOADS",
      "DOWNLOADS",
    ]
    worker = [
      "APP_DATABASE_URL",
      "SYSTEM_DATABASE_URL",
      "LINK_SECRET",
      "UPLOADS",
      "FILES_ACCESS_KEY_ID",
      "FILES_SECRET_ACCESS_KEY",
      "SMTP_URL",
      "MAIL_FROM",
      "TEAM_MAILBOX",
      "STAGING_SMS_MAILBOX",
    ]
    set-up = [
      "ADMIN_DATABASE_URL",
      "OWNER_DATABASE_URL",
      "APP_DATABASE_URL",
      "SYSTEM_DATABASE_URL",
      "BACKUP_DATABASE_URL",
    ]
    copier = [
      "BACKUP_DATABASE_URL",
      "BACKUP_SOURCE",
      "BACKUP_STORE",
      "BACKUP_KEY",
    ]
  }
  secrets = toset(flatten(values(local.secrets_of)))

  # These are not made up here. key.sh brings the keys to our own places, letters.sh asks for what letters need,
  # and the last two belong to the second company.
  brought = toset([
    "UPLOADS",
    "DOWNLOADS",
    "FILES_ACCESS_KEY_ID",
    "FILES_SECRET_ACCESS_KEY",
    "SMTP_URL",
    "MAIL_FROM",
    "TEAM_MAILBOX",
    "STAGING_SMS_MAILBOX",
    "BACKUP_SOURCE",
    "BACKUP_STORE",
    "BACKUP_KEY",
  ])
  made_up = setsubtract(local.secrets, local.brought)

  # Which role an address is for, and in which database it begins.
  roles = {
    ADMIN_DATABASE_URL  = { name = local.admin, database = "postgres" }
    OWNER_DATABASE_URL  = { name = "rodnapamet_owner", database = "rodnapamet" }
    APP_DATABASE_URL    = { name = "rodnapamet_app", database = "rodnapamet" }
    SYSTEM_DATABASE_URL = { name = "rodnapamet_system", database = "rodnapamet" }
    BACKUP_DATABASE_URL = { name = "rodnapamet_backup", database = "rodnapamet" }
  }

  # Google puts the way to the database into this folder of a program. No network lies between them.
  socket = "/cloudsql/${var.project}:${local.region}:site"
}

ephemeral "random_password" "made_up" {
  for_each = local.made_up
  # Somebody types the two passwords of the site by hand.
  length  = endswith(each.key, "_PASSWORD") ? 20 : 40
  special = false
}

resource "google_secret_manager_secret" "this" {
  for_each  = local.secrets
  secret_id = each.key
  replication {
    user_managed {
      replicas { location = local.region }
    }
  }
}

resource "google_secret_manager_secret_version" "this" {
  for_each = local.made_up
  secret   = google_secret_manager_secret.this[each.key].id
  # Written once. A higher number would replace all of them.
  secret_data_wo_version = 1
  secret_data_wo = (
    contains(keys(local.roles), each.key)
    ? "postgres://${local.roles[each.key].name}:${ephemeral.random_password.made_up[each.key].result}@cloudsql/${local.roles[each.key].database}?host=${local.socket}"
    : ephemeral.random_password.made_up[each.key].result
  )
}

# Read back rather than taken from above: if the first run stops half-way, the second one makes up new
# passwords, but the store keeps the old ones.
ephemeral "google_secret_manager_secret_version" "admin" {
  secret  = google_secret_manager_secret_version.this["ADMIN_DATABASE_URL"].secret
  version = "latest"
}

resource "google_secret_manager_secret_iam_member" "reader" {
  for_each = merge([
    for program, names in local.secrets_of :
    { for name in names : "${program} ${name}" => { program = program, name = name } }
  ]...)
  secret_id = google_secret_manager_secret.this[each.value.name].id
  role      = "roles/secretmanager.secretAccessor"
  member    = google_service_account.program[each.value.program].member
}
