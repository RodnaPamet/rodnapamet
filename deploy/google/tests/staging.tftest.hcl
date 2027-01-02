# Asks a pretended Google for everything, and looks at the plan. It needs no account.

mock_provider "google" {
  mock_data "google_project" {
    defaults = {
      number          = "123456789012"
      billing_account = "000000-000000-000000"
    }
  }
  mock_resource "google_service_account" {
    defaults = {
      name   = "projects/a-project/serviceAccounts/one@a-project.iam.gserviceaccount.com"
      member = "serviceAccount:one@a-project.iam.gserviceaccount.com"
    }
  }
}

variables {
  project = "a-project"
  alarms  = "somebody@example.org"
}

run "the_test_site" {
  command = plan

  assert {
    condition     = output.site == "https://site-123456789012.europe-west1.run.app"
    error_message = "The site would be told a wrong address."
  }

  # docs/settings.md says what the site has to be told. The image itself says NODE_ENV.
  assert {
    condition = length(setsubtract(
      flatten(regexall("(?m)^\\| `([A-Z_]+)` +\\| (?:yes|test) ", file("../../docs/settings.md"))),
      concat(["NODE_ENV"], google_cloud_run_v2_service.site.template[0].containers[0].env[*].name),
    )) == 0
    error_message = "The site needs a setting that it does not get."
  }

  assert {
    condition = !anytrue([
      for name in google_cloud_run_v2_service.site.template[0].containers[0].env[*].name :
      startswith(name, "FILES_") || startswith(name, "SMTP_")
    ])
    error_message = "The site could change files that are checked, or send letters."
  }

  # It would stop at once, because it refuses to start without somebody who sends letters.
  assert {
    condition     = length(google_cloud_run_v2_worker_pool.worker) == 0
    error_message = "The worker comes too early."
  }

  assert {
    condition = alltrue([
      for name in ["ADMIN_DATABASE_URL", "OWNER_DATABASE_URL"] :
      !contains(google_cloud_run_v2_service.site.template[0].containers[0].env[*].name, name)
      && !contains(keys(google_secret_manager_secret_iam_member.reader), "site ${name}")
    ])
    error_message = "The site could change the tables themselves."
  }

  assert {
    condition = (
      !contains(google_cloud_run_v2_service.site.template[0].containers[0].env[*].name, "CLOSED_PASSWORD")
      && contains(keys(google_secret_manager_secret_iam_member.reader), "site CLOSED_PASSWORD")
      && contains(keys(google_secret_manager_secret_iam_member.deployment), "CLOSED_PASSWORD")
    )
    error_message = "The site would be closed, or could not be closed when it has to be."
  }
}

# The front door of the real site costs about eighteen dollars a month, also when nobody comes.
run "no_front_door" {
  command = plan

  assert {
    condition = (
      length(google_compute_global_address.front) == 0
      && length(google_compute_global_forwarding_rule.site) == 0
      && length(google_storage_bucket.public) == 0
      && google_cloud_run_v2_service.site.ingress == "INGRESS_TRAFFIC_ALL"
    )
    error_message = "The test site would get a front door."
  }
}

# Google notes by itself how long some requests took, with the addresses that were opened.
run "what_google_notes" {
  command = plan

  assert {
    condition     = google_observability_project_settings.traces.default_storage_location == "eu"
    error_message = "Google would keep what somebody opened anywhere in the world."
  }
}

run "the_worker" {
  command = plan

  variables {
    worker = "0-version"
  }

  assert {
    condition = length(setsubtract(
      concat(["UPLOADS", "SCANNER_URL"], flatten(regexall(
        "(?m)^\\| `([A-Z_]+)` +\\| [a-z]* +\\| (?:yes|test) ", file("../../docs/settings.md")
      ))),
      concat(["NODE_ENV"], google_cloud_run_v2_worker_pool.worker[0].template[0].containers[0].env[*].name),
    )) == 0
    error_message = "The worker needs a setting that it does not get."
  }

  # It costs about eleven cents an hour, so somebody has to wake it on purpose.
  assert {
    condition     = google_cloud_run_v2_worker_pool.worker[0].scaling[0].manual_instance_count == 0
    error_message = "The worker would be awake, and cost money, without anybody having asked for it."
  }

  assert {
    condition = toset(google_cloud_run_v2_worker_pool.worker[0].template[0].containers[0].env[*].name) == toset(
      google_cloud_run_v2_job.trial[0].template[0].template[0].containers[0].env[*].name
    )
    error_message = "The trial is told something else than the worker that it stands for."
  }
}

run "without_a_second_company" {
  command = plan

  assert {
    condition = (
      length(google_cloud_run_v2_job.copier) + length(google_cloud_scheduler_job.copier) == 0
      && !contains(keys(local.keys), "backup") && !contains(keys(google_monitoring_alert_policy.counted), "copy")
    )
    error_message = "Something would copy, or wait for a copy, without a place for it."
  }
}

run "the_copier" {
  command = plan

  variables {
    copier = "0-version"
  }

  assert {
    condition = toset(google_cloud_run_v2_job.copier[0].template[0].template[0].containers[0].env[*].name) == toset(
      flatten(regexall("(?m)^\\| `(BACKUP_[A-Z_]+)`", file("../../docs/settings.md")))
    )
    error_message = "The copier needs other settings than it gets."
  }

  # Whoever takes over the copier still can not harm our files.
  assert {
    condition     = google_storage_bucket_iam_member.key["backup"].role == "roles/storage.objectViewer"
    error_message = "The copier could change our files."
  }

  assert {
    condition = (
      google_cloud_scheduler_job.copier[0].schedule == "17 * * * *"
      && google_cloud_run_v2_job_iam_member.clock[0].role == "roles/run.invoker"
      && google_cloud_run_v2_job.copier[0].template[0].template[0].max_retries == 0
    )
    error_message = "It does not start once an hour, or whatever starts it may do more than that."
  }
}

run "the_files" {
  command = plan

  assert {
    condition = alltrue([
      for bucket in [google_storage_bucket.uploads, google_storage_bucket.files] :
      bucket.public_access_prevention == "enforced" && bucket.uniform_bucket_level_access
    ])
    error_message = "Somebody could open files without our link."
  }

  # Google would keep them for a week longer, and the pages promise that they are gone.
  assert {
    condition = alltrue([
      for bucket in [google_storage_bucket.uploads, google_storage_bucket.files] :
      bucket.soft_delete_policy[0].retention_duration_seconds == 0
    ])
    error_message = "Files would stay longer than our pages say."
  }

  assert {
    condition = (
      toset(google_storage_bucket.uploads.cors[0].origin) == toset([output.site])
      && toset(google_storage_bucket.uploads.cors[0].method) == toset(["PUT"])
    )
    error_message = "Pages of somebody else could send files."
  }

  assert {
    condition     = google_storage_bucket_iam_member.key["downloads"].role == "roles/storage.legacyObjectReader"
    error_message = "The links to files could do more than show them."
  }
}

run "the_database" {
  command = plan

  assert {
    condition = (
      google_sql_database_instance.site.settings[0].connector_enforcement == "REQUIRED"
      && length(google_sql_database_instance.site.settings[0].ip_configuration[0].authorized_networks) == 0
    )
    error_message = "The database can be reached from outside."
  }

  assert {
    condition = (
      google_sql_database_instance.site.settings[0].backup_configuration[0].point_in_time_recovery_enabled
      && google_sql_database_instance.site.settings[0].backup_configuration[0].enabled
      && google_sql_database_instance.site.deletion_protection
    )
    error_message = "The database could be lost."
  }

  assert {
    condition = alltrue([
      for version in google_secret_manager_secret_version.this : version.secret_data == null
    ])
    error_message = "OpenTofu would remember a password."
  }
}

# show.sh closes the site for a while, and up.sh says "closed" then.
run "while_it_is_closed" {
  command = plan

  variables {
    closed = true
  }

  assert {
    condition     = contains(google_cloud_run_v2_service.site.template[0].containers[0].env[*].name, "CLOSED_PASSWORD")
    error_message = "A change of the settings would open the site."
  }
}

run "who_may_deploy" {
  command = plan

  assert {
    condition = google_iam_workload_identity_pool_provider.github.attribute_condition == join(" && ", [
      "assertion.repository_id == '1501195662'",
      "assertion.ref == 'refs/heads/main'",
      "assertion.workflow_ref.endsWith('/.github/workflows/staging.yml@refs/heads/main')",
    ])
    error_message = "Somebody else could bring a version to the test site."
  }
}
