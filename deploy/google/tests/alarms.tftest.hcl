# Who is told when something goes wrong, and by what. It asks a pretended Google, and needs no account.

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
}

# Without a worker nobody has to notice that it is silent.
run "the_site_alone" {
  command = plan

  assert {
    condition     = toset(keys(google_monitoring_alert_policy.counted)) == toset(["broken", "reads", "writes"])
    error_message = "An alarm watches what is not there, or one is missing."
  }

  assert {
    condition = (
      google_monitoring_notification_channel.mailbox.labels.email_address == "somebody@example.org"
      && output.alarms == "somebody@example.org"
    )
    error_message = "Somebody else would be told."
  }

  # The home page of the test site asks for a password.
  assert {
    condition = (
      [for check in google_monitoring_uptime_check_config.site : check.http_check[0].path] == ["/api/v1/ready"]
      && google_monitoring_uptime_check_config.site["ready"].period == "300s"
    )
    error_message = "Google asks the test site for something that it may not have, or too often."
  }
}

run "with_every_program" {
  command = plan

  variables {
    worker = "0-version"
    copier = "0-version"
  }

  # What the worker calls late is an alarm of its own.
  assert {
    condition = toset(keys(local.late)) == toset(concat(["rounds", "failures", "scanner"], flatten(regexall(
      "(?m)^  (\\w+): [0-9* ]+,$",
      regex("(?s)PATIENCE = [{].*?\n[}]", file("../../apps/worker/src/watch.ts")),
    ))))
    error_message = "The watch of the worker knows other names."
  }

  # An alarm without these would never ring.
  assert {
    condition = length(setsubtract(
      flatten(regexall("jsonPayload\\.(\\w+)", join("\n", concat(
        values(local.seen),
        values(google_logging_metric.requests.label_extractors),
        values(google_logging_metric.late.label_extractors),
        [google_logging_metric.requests.value_extractor],
      )))),
      flatten(regexall("(?m)^  readonly (\\w+)\\?: ", file("../../packages/core/src/log.ts"))),
    )) == 0
    error_message = "An alarm counts lines that no program writes."
  }

  assert {
    condition = alltrue([
      for alarm in concat(
        values(google_monitoring_alert_policy.counted), values(google_monitoring_alert_policy.from_outside),
      ) :
      contains(
        flatten(regexall("(?m)^## (.+)$", file("../../docs/procedures/alarms.md"))), alarm.display_name,
      )
      && endswith(alarm.documentation[0].content, "#${lower(replace(alarm.display_name, " ", "-"))}")
    ])
    error_message = "docs/procedures/alarms.md does not say what to do."
  }

  # alarm.sh lets each of them ring on purpose.
  assert {
    condition = toset(flatten([
      for names in flatten(regexall("(?m)^by_(?:site|worker|copier)=[(]([a-z ]+)[)]$", file("alarm.sh"))) : split(" ", names)
      ])) == toset(concat(
      keys(google_monitoring_alert_policy.counted), keys(google_monitoring_alert_policy.from_outside),
    ))
    error_message = "An alarm can not be tried, or alarm.sh tries one that does not exist."
  }

  # It is switched off most of the time.
  assert {
    condition     = strcontains(local.alarms.silence.query, "[1h])) >= 1")
    error_message = "The test site would complain all the time that its worker sleeps."
  }
}

run "the_real_site" {
  command = plan

  variables {
    domain = "www.example.org"
    worker = "0-version"
  }

  assert {
    condition = (
      toset([for check in google_monitoring_uptime_check_config.site : check.http_check[0].path])
      == toset(["/", "/api/v1/ready"])
      && alltrue([
        for check in google_monitoring_uptime_check_config.site :
        check.period == "60s" && check.monitored_resource[0].labels.host == "www.example.org"
      ])
    )
    error_message = "Nobody looks at the real site from outside."
  }

  assert {
    condition     = !strcontains(local.alarms.silence.query, "[1h]")
    error_message = "After an hour nobody would say any more that the worker is silent."
  }
}

run "nobody" {
  command = plan
  variables {
    alarms = "somebody"
  }
  expect_failures = [var.alarms]
}
