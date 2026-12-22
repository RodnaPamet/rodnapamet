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

# Google never stops anything because of its cost, but it writes to whoever pays: at half of the amount,
# at all of it, and when the month looks as if it will get there.
resource "google_billing_budget" "month" {
  billing_account = data.google_project.this.billing_account
  display_name    = "Test site, a month"

  budget_filter {
    projects = ["projects/${data.google_project.this.number}"]
  }
  amount {
    specified_amount {
      units = tostring(var.budget)
    }
  }
  threshold_rules {
    threshold_percent = 0.5
  }
  threshold_rules {
    threshold_percent = 1.0
  }
  threshold_rules {
    threshold_percent = 1.0
    spend_basis       = "FORECASTED_SPEND"
  }
}
