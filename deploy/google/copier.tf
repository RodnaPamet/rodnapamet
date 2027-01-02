# Every hour it copies what is new to a second company, locked before it leaves Google
# (docs/adr/0081-a-copy-with-a-second-company.md).

variable "copier" {
  description = "The version that the copying program begins with. Empty while there is no second company."
  type        = string
  default     = ""
}

locals {
  copier = var.copier == "" ? [] : [var.copier]
}

resource "google_cloud_run_v2_job" "copier" {
  count               = length(local.copier)
  name                = "copier"
  location            = local.region
  deletion_protection = false

  template {
    template {
      service_account = google_service_account.program["copier"].email
      # The next hour tries again.
      max_retries = 0
      # Most runs take a minute. The first one with many files takes as long as it needs, and those that begin
      # meanwhile see it and end at once.
      timeout = "86400s"

      containers {
        image = "${local.images}/copier:${local.copier[count.index]}"
        # It remembers the name of every file while it compares both places: docs/capacity.md.
        resources {
          limits = { cpu = "1", memory = "4Gi" }
        }
        dynamic "env" {
          for_each = local.secrets_of.copier
          content {
            name = env.value
            value_source {
              secret_key_ref {
                secret  = google_secret_manager_secret.this[env.value].secret_id
                version = "latest"
              }
            }
          }
        }
        volume_mounts {
          name       = "cloudsql"
          mount_path = "/cloudsql"
        }
      }
      volumes {
        name = "cloudsql"
        cloud_sql_instance {
          instances = [google_sql_database_instance.site.connection_name]
        }
      }
    }
  }

  lifecycle {
    ignore_changes = [client, client_version, template[0].template[0].containers[0].image]
  }

  depends_on = [
    google_project_iam_member.database,
    google_secret_manager_secret_iam_member.reader,
    google_secret_manager_secret_version.this,
    terraform_data.key,
  ]
}

# May start this one program, and nothing else.
resource "google_service_account" "clock" {
  count        = length(local.copier)
  account_id   = "rodnapamet-clock"
  display_name = "Starts the copying program every hour"
}

resource "google_cloud_run_v2_job_iam_member" "clock" {
  count    = length(local.copier)
  name     = google_cloud_run_v2_job.copier[count.index].name
  location = local.region
  role     = "roles/run.invoker"
  member   = google_service_account.clock[count.index].member
}

resource "google_cloud_scheduler_job" "copier" {
  count     = length(local.copier)
  name      = "copier"
  region    = local.region
  schedule  = "17 * * * *"
  time_zone = "Etc/UTC"

  http_target {
    http_method = "POST"
    uri = join("/", [
      "https://run.googleapis.com/v2/projects/${var.project}/locations/${local.region}/jobs",
      "${google_cloud_run_v2_job.copier[count.index].name}:run",
    ])
    oauth_token {
      service_account_email = google_service_account.clock[count.index].email
    }
  }

  depends_on = [google_cloud_run_v2_job_iam_member.clock]
}
