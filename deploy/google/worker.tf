# The worker sends letters and looks at files. Beside it lives the scanner for harmful files, so that what
# members send never goes through a network.

variable "worker" {
  description = "The version that the worker begins with. Empty while nobody has said who sends our letters."
  type        = string
  default     = ""
}

locals {
  images = "${local.region}-docker.pkg.dev/${var.project}/images"

  told_to_worker = {
    SITE_URL     = local.site_url
    FILES_URL    = local.storage
    FILES_REGION = local.region
    FILES_BUCKET = local.buckets.files
    # The worker and its scanner share one address, and nobody else is there.
    SCANNER_URL = "tcp://127.0.0.1:3310"
  }
}

resource "google_cloud_run_v2_worker_pool" "worker" {
  count               = var.worker == "" ? 0 : 1
  name                = "worker"
  location            = local.region
  deletion_protection = false

  scaling {
    manual_instance_count = local.size.workers.awake
  }

  template {
    service_account = google_service_account.program["worker"].email

    containers {
      name  = "worker"
      image = "${local.images}/worker:${var.worker}"
      # Writing down a recording takes the most.
      resources {
        limits = { cpu = local.size.workers.cores, memory = "4Gi" }
      }
      depends_on = ["scanner"]

      dynamic "env" {
        for_each = local.told_to_worker
        content {
          name  = env.key
          value = env.value
        }
      }
      dynamic "env" {
        for_each = local.secrets_of.worker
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
      volume_mounts {
        name       = "worker"
        mount_path = "/tmp"
      }
    }

    containers {
      name  = "scanner"
      image = "${local.images}/scanner:${var.worker}"
      # What it knows about harmful files takes one gigabyte, and two while it learns something new.
      resources {
        limits = { cpu = "1", memory = "3Gi" }
      }
      # It answers once it has fetched all of that.
      startup_probe {
        period_seconds    = 10
        failure_threshold = 24
        tcp_socket {
          port = 3310
        }
      }
      liveness_probe {
        period_seconds    = 30
        failure_threshold = 3
        tcp_socket {
          port = 3310
        }
      }
      volume_mounts {
        name       = "scanner"
        mount_path = "/tmp"
      }
      volume_mounts {
        name       = "known"
        mount_path = "/var/lib/clamav"
      }
    }

    volumes {
      name = "cloudsql"
      cloud_sql_instance {
        instances = [google_sql_database_instance.site.connection_name]
      }
    }
    # Without a disk of their own, files would lie in memory. Ten gigabytes together are what Google gives
    # without being asked.
    dynamic "volumes" {
      for_each = { worker = "4Gi", scanner = "4Gi", known = "1Gi" }
      content {
        name = volumes.key
        empty_dir {
          medium     = "DISK"
          size_limit = volumes.value
        }
      }
    }
  }

  # Which version runs is decided by deploy.sh, and whether it is awake by worker.sh.
  lifecycle {
    ignore_changes = [
      client,
      client_version,
      scaling[0].manual_instance_count,
      template[0].containers[0].image,
      template[0].containers[1].image,
    ]
  }

  depends_on = [
    google_project_iam_member.database,
    google_secret_manager_secret_iam_member.reader,
    google_secret_manager_secret_version.this,
    terraform_data.key,
  ]
}

# After each deployment it tries what nobody can try outside Google: whether the places for files do what we
# rely on, and whether the programs that open members' files are locked in.
resource "google_cloud_run_v2_job" "trial" {
  count               = var.worker == "" ? 0 : 1
  name                = "trial"
  location            = local.region
  deletion_protection = false

  template {
    template {
      service_account = google_service_account.program["worker"].email
      max_retries     = 0
      timeout         = "600s"

      containers {
        image = "${local.images}/worker:${var.worker}"
        # One command behind the other. ask.sh starts the same job with something else to do.
        command = ["sh", "-c", "for one; do node apps/worker/src/main.ts $one || exit; done", "worker"]
        args    = ["storage", "converters"]
        resources {
          limits = { cpu = "1", memory = "2Gi" }
        }
        dynamic "env" {
          for_each = local.told_to_worker
          content {
            name  = env.key
            value = env.value
          }
        }
        dynamic "env" {
          for_each = local.secrets_of.worker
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
