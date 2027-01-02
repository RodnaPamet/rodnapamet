resource "google_sql_database_instance" "site" {
  name                = "site"
  database_version    = "POSTGRES_18"
  region              = local.region
  deletion_protection = true

  settings {
    # The other edition has none that is small.
    edition = "ENTERPRISE"
    tier    = local.size.database.tier
    # With a standby in another building, which takes over within a minute or two.
    availability_type           = local.size.database.standby ? "REGIONAL" : "ZONAL"
    disk_type                   = "PD_SSD"
    disk_size                   = local.size.database.disk
    disk_autoresize_limit       = local.size.database.most_disk
    deletion_protection_enabled = true
    user_labels                 = local.labels

    # Nobody reaches it from the internet. Only programs that may act for this project get through.
    connector_enforcement = "REQUIRED"
    ip_configuration {
      ipv4_enabled = true
      ssl_mode     = "ENCRYPTED_ONLY"
    }

    # Back to any minute of the last seven days.
    backup_configuration {
      enabled                        = true
      point_in_time_recovery_enabled = true
      transaction_log_retention_days = 7
      start_time                     = "01:00"
      location                       = "eu"
      backup_retention_settings {
        retained_backups = local.size.database.backups
      }
    }

    maintenance_window {
      day          = 2
      hour         = 2
      update_track = "stable"
    }

    # Each site takes two times ten connections, and so does the worker. The rest is for the set-up.
    database_flags {
      name  = "max_connections"
      value = tostring(20 * (local.size.sites.most + local.size.workers.awake) + 10)
    }
  }
}

# Only the set-up program signs in as this one. It makes the three roles that the site knows.
resource "google_sql_user" "admin" {
  name     = local.admin
  instance = google_sql_database_instance.site.name
  # What stands between the last ":" and the "@" of its address.
  password_wo         = reverse(split(":", split("@", ephemeral.google_secret_manager_secret_version.admin.secret_data)[0]))[0]
  password_wo_version = 1
}
