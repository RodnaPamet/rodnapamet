# The same questions for the real site, where they differ from those in staging.tftest.hcl.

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
  mock_resource "google_certificate_manager_dns_authorization" {
    defaults = {
      dns_resource_record = [{ name = "_acme-challenge.example.org.", type = "CNAME", data = "a-sign.example.com." }]
    }
  }
}

variables {
  project = "a-project"
  alarms  = "somebody@example.org"
  domain  = "www.example.org"
  worker  = "0-version"
}

run "the_site" {
  command = plan

  assert {
    condition     = output.site == "https://www.example.org"
    error_message = "The site would be told a wrong address."
  }

  assert {
    condition = length(setsubtract(
      flatten(regexall("(?m)^\\| `([A-Z_]+)` +\\| yes ", file("../../docs/settings.md"))),
      concat(["NODE_ENV"], google_cloud_run_v2_service.site.template[0].containers[0].env[*].name),
    )) == 0
    error_message = "The site needs a setting that it does not get."
  }

  # With them it would ask visitors for a password, and send the codes for telephones to our mailbox.
  assert {
    condition = !anytrue([
      for name in concat(
        google_cloud_run_v2_service.site.template[0].containers[0].env[*].name,
        google_cloud_run_v2_worker_pool.worker[0].template[0].containers[0].env[*].name,
        keys(google_secret_manager_secret.this),
      ) : startswith(name, "STAGING_")
    ])
    error_message = "The real site would behave like the test site."
  }

  assert {
    condition = (
      google_cloud_run_v2_service.site.scaling[0].min_instance_count >= 2
      && google_cloud_run_v2_worker_pool.worker[0].scaling[0].manual_instance_count >= 1
      && google_sql_database_instance.site.settings[0].availability_type == "REGIONAL"
      && google_sql_database_instance.site.settings[0].backup_configuration[0].point_in_time_recovery_enabled
    )
    error_message = "The site would stop together with a single computer."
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

run "the_front_door" {
  command = plan

  # Whoever came past it could write into the header who they are.
  assert {
    condition = (
      google_cloud_run_v2_service.site.ingress == "INGRESS_TRAFFIC_INTERNAL_LOAD_BALANCER"
      && google_cloud_run_v2_service.site.default_uri_disabled
    )
    error_message = "A way leads past the front door."
  }

  assert {
    condition = contains(
      google_compute_backend_service.site[0].custom_request_headers,
      "${one([
        for setting in google_cloud_run_v2_service.site.template[0].containers[0].env :
        setting.value if setting.name == "CALLER_HEADER"
      ])}:{client_ip_address}",
    )
    error_message = "The site looks for the address of a visitor where the front door does not write it."
  }

  # Most pages look different for each member.
  assert {
    condition     = google_compute_backend_service.site[0].enable_cdn != true
    error_message = "Somebody could get the page of somebody else."
  }

  assert {
    condition = alltrue([
      for map in [google_compute_url_map.site[0], google_compute_url_map.unencrypted[0]] :
      map.default_url_redirect[0].https_redirect
      && map.default_url_redirect[0].redirect_response_code == "MOVED_PERMANENTLY_DEFAULT"
    ])
    error_message = "Visitors could stay without encryption."
  }

  assert {
    condition = (
      google_compute_url_map.site[0].default_url_redirect[0].host_redirect == "www.example.org"
      && toset(google_certificate_manager_certificate.site[0].managed[0].domains)
      == toset(["www.example.org", "example.org"])
    )
    error_message = "Whoever leaves out the www. would not arrive."
  }

  assert {
    condition     = google_compute_ssl_policy.site[0].min_tls_version == "TLS_1_2"
    error_message = "Encryption that is broken would be accepted."
  }
}

run "what_everybody_may_open" {
  command = plan

  assert {
    condition = (
      google_storage_bucket_iam_member.public[0].member == "allUsers"
      && google_storage_bucket_iam_member.public[0].role == "roles/storage.legacyObjectReader"
    )
    error_message = "Everybody could list our files, or change them."
  }

  assert {
    condition = alltrue([
      for bucket in [google_storage_bucket.uploads, google_storage_bucket.files] :
      bucket.public_access_prevention == "enforced"
      && bucket.name != google_compute_backend_bucket.public[0].bucket_name
    ])
    error_message = "Somebody could open what members send without our link."
  }
}

run "who_may_deploy" {
  command = plan

  assert {
    condition = google_iam_workload_identity_pool_provider.github.attribute_condition == join(" && ", [
      "assertion.repository_id == '1501195662'",
      "assertion.ref == 'refs/heads/main'",
      "assertion.workflow_ref.endsWith('/.github/workflows/production.yml@refs/heads/main')",
      "assertion.environment == 'production'",
    ])
    error_message = "A version could come to the real site without anybody having agreed."
  }
}

run "an_address_without_www" {
  command = plan
  variables {
    domain = "example.org"
  }
  expect_failures = [var.domain]
}
