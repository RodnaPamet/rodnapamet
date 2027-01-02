# Each program acts under its own name, so that it can do nothing but its work.
resource "google_service_account" "program" {
  for_each   = local.secrets_of
  account_id = "rodnapamet-${each.key}"
  display_name = {
    site   = "The site"
    worker = "Sends letters and looks at files"
    set-up = "Sets up the database"
  }[each.key]
}

resource "google_project_iam_member" "database" {
  for_each = google_service_account.program
  project  = var.project
  role     = "roles/cloudsql.client"
  member   = each.value.member
}

resource "google_cloud_run_v2_service" "site" {
  name                = "site"
  location            = local.region
  deletion_protection = false
  # Everybody may ask. What stands in front of the test site is its password.
  invoker_iam_disabled = true

  scaling {
    min_instance_count = 0
    max_instance_count = 2
  }

  template {
    service_account = google_service_account.program["site"].email
    # More visitors at the same time only wait for each other, so a second one starts to help.
    max_instance_request_concurrency = 40

    containers {
      # Google's own example, until the first deployment.
      image = "us-docker.pkg.dev/cloudrun/container/hello@sha256:45f624e3d74a837045cf4494e261de2ba0e0f82049144a77852eaaeda9fce323"

      ports {
        container_port = 3000
      }
      resources {
        limits            = { cpu = "1", memory = "1Gi" }
        cpu_idle          = true
        startup_cpu_boost = true
      }

      env {
        name  = "SITE_URL"
        value = local.site_url
      }
      # The worker has this program, and the site only tells people that there is one.
      env {
        name  = "SPEECH_PROGRAM"
        value = "/usr/local/lib/speech"
      }
      dynamic "env" {
        for_each = local.secrets_of.site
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

      # Visitors come only once the database answers too. After that it is enough that the program lives.
      startup_probe {
        period_seconds    = 2
        failure_threshold = 30
        http_get { path = "/api/v1/ready" }
      }
      liveness_probe {
        period_seconds = 30
        http_get { path = "/api/v1/health" }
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

  # Which version runs is decided by deploy.sh.
  lifecycle {
    ignore_changes = [client, client_version, template[0].containers[0].image]
  }
  depends_on = [
    google_project_iam_member.database,
    google_secret_manager_secret_iam_member.reader,
    google_secret_manager_secret_version.this,
    terraform_data.key,
  ]
}

# Runs before each new version of the site.
resource "google_cloud_run_v2_job" "set_up" {
  name                = "set-up"
  location            = local.region
  deletion_protection = false

  template {
    template {
      service_account = google_service_account.program["set-up"].email
      max_retries     = 0
      timeout         = "600s"

      containers {
        image   = "us-docker.pkg.dev/cloudrun/container/job@sha256:d07c0448d1580a80a0b01595f94e0d9ffba674c2baef19d34c3c47506e32f6b5"
        command = ["node", "packages/db/scripts/set-up.ts"]
        resources {
          limits = { cpu = "1", memory = "512Mi" }
        }

        dynamic "env" {
          for_each = local.secrets_of.set-up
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
    google_sql_user.admin,
  ]
}
