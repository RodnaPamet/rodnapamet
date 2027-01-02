# What the programs write down contains addresses of visitors. By itself Google keeps it "global", which
# can be anywhere. Here it stays in Belgium and disappears after 30 days.

locals {
  written_by_us = "logName:\"run.googleapis.com\" OR logName:\"cloudsql.googleapis.com\""
}

resource "google_logging_project_bucket_config" "programs" {
  project        = var.project
  location       = local.region
  bucket_id      = "programs"
  description    = "What the site and its database write down"
  retention_days = 30
}

resource "google_logging_project_sink" "programs" {
  name                   = "programs"
  destination            = "logging.googleapis.com/${google_logging_project_bucket_config.programs.id}"
  filter                 = local.written_by_us
  unique_writer_identity = true
}

resource "google_logging_project_exclusion" "programs" {
  name        = "programs"
  description = "Kept in Belgium instead"
  filter      = local.written_by_us
  depends_on  = [google_logging_project_sink.programs]
}

# The front door would note every visitor a second time. The site itself has written down all we need.
resource "google_logging_project_exclusion" "front" {
  count       = local.is_real ? 1 : 0
  name        = "front"
  description = "Not kept at all"
  filter      = "resource.type=\"http_load_balancer\""
}

# Of a few requests Google itself notes how long they took, together with their addresses: one in ten seconds at
# the most. Nobody can switch that off. By itself it may keep them anywhere.
resource "google_observability_project_settings" "traces" {
  location                 = "global"
  default_storage_location = "eu"
}

# Google never stops anything because of its cost, but it writes to whoever pays: at half of the amount, at
# most of it, at all of it, and when the month looks as if it will get there.
resource "google_billing_budget" "month" {
  billing_account = data.google_project.this.billing_account
  display_name    = local.is_real ? "The site, a month" : "Test site, a month"

  budget_filter {
    projects = ["projects/${data.google_project.this.number}"]
  }
  amount {
    specified_amount {
      units = tostring(coalesce(var.budget, local.size.budget))
    }
  }
  dynamic "threshold_rules" {
    for_each = [0.5, 0.8, 1.0]
    content {
      threshold_percent = threshold_rules.value
    }
  }
  threshold_rules {
    threshold_percent = 1.0
    spend_basis       = "FORECASTED_SPEND"
  }
}
