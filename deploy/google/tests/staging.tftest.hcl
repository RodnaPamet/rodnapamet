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
    condition = alltrue([
      for name in ["ADMIN_DATABASE_URL", "OWNER_DATABASE_URL"] :
      !contains(google_cloud_run_v2_service.site.template[0].containers[0].env[*].name, name)
      && !contains(keys(google_secret_manager_secret_iam_member.reader), "site ${name}")
    ])
    error_message = "The site could change the tables themselves."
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
