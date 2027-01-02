# Who is told when something goes wrong. Each alarm is about something that people notice, and its name is the
# heading in docs/procedures/alarms.md under which stands what to do. Google opens the site from outside, and
# counts the lines that our own programs write (docs/adr/0078-what-the-site-writes-down.md).

variable "alarms" {
  description = "The mailbox that is told when something goes wrong. It stands nowhere in this repository."
  type        = string

  validation {
    condition     = can(regex("^[^@ ]+@[^@ ]+\\.[^@ ]+$", var.alarms))
    error_message = "Name a mailbox, for example somebody@example.org."
  }
}

variable "certificate_days" {
  description = "How many days before its end the certificate should have been renewed."
  type        = number
  default     = 14
}

locals {
  site_host = trimprefix(local.site_url, "https://")

  seen = {
    # The machines that look after the site ask for the two addresses that are left out.
    requests = <<-END
      resource.type="cloud_run_revision"
      resource.labels.service_name="site"
      jsonPayload.milliseconds>=0
      (jsonPayload.page:* OR jsonPayload.route:*)
      NOT jsonPayload.route=~" /api/v1/(health|ready)$"
    END
    watch    = <<-END
      resource.type="cloud_run_worker_pool"
      jsonPayload.task="watch"
      jsonPayload.outcome="done"
    END
    late     = <<-END
      resource.type="cloud_run_worker_pool"
      jsonPayload.task="watch"
      jsonPayload.late:*
    END
    copied   = <<-END
      resource.type="cloud_run_job"
      resource.labels.job_name="copier"
      jsonPayload.task="backup"
      jsonPayload.outcome="done"
    END
  }
  requests = "logging_googleapis_com:user_requests"
  by_site  = "monitored_resource=\"cloud_run_revision\""
  # A page has no method, and is read.
  read     = "${local.by_site},method=~\"(GET)?\""
  written  = "${local.by_site},method!~\"(GET)?\""
  by_watch = "monitored_resource=\"cloud_run_worker_pool\""
  looks    = "logging_googleapis_com:user_watch{${local.by_watch}}"

  # 19 of 20 have to be quicker than this. With very few requests a single one would ring.
  slower_than = { for which, one in {
    read    = { labels = local.read, milliseconds = 500 }
    written = { labels = local.written, milliseconds = 1000 }
    } : which => <<-END
      histogram_quantile(0.95, sum by (le) (increase(${local.requests}_bucket{${one.labels}}[30m]))) > ${one.milliseconds}
      and sum(increase(${local.requests}_count{${one.labels}}[30m])) >= 50
    END
  }

  # What the watch of the worker calls late (apps/worker/src/watch.ts). It looks every minute, and one look
  # can be unlucky.
  late = {
    uploads  = "Uploads wait"
    letters  = "Letters wait"
    texts    = "Recordings and scans wait for their text"
    rest     = "Other work waits"
    failures = "Something was given up"
    rounds   = "A regular task has stopped"
    scanner  = "The scanner is away or out of date"
  }

  alarms = merge(
    {
      broken = {
        title = "Requests break"
        query = <<-END
          sum(increase(${local.requests}_count{${local.by_site},kind="5"}[10m])) >= 5
          and sum(increase(${local.requests}_count{${local.by_site},kind="5"}[10m]))
            / sum(increase(${local.requests}_count{${local.by_site}}[10m])) > 0.01
        END
      }
      reads  = { title = "Pages are slow", query = local.slower_than.read }
      writes = { title = "Saving is slow", query = local.slower_than.written }
    },
    var.worker == "" ? {} : merge(
      {
        silence = {
          title = "The worker is silent"
          # That of the test site mostly sleeps, so after an hour its silence is no news any more.
          query = join("\nand ", concat(
            ["(sum(increase(${local.looks}[10m])) or vector(0)) < 1"],
            local.is_real ? [] : ["sum(increase(${local.looks}[1h])) >= 1"],
          ))
        }
      },
      {
        for duty, title in local.late : duty => {
          title = title
          query = "sum(increase(logging_googleapis_com:user_late{${local.by_watch},duty=\"${duty}\"}[10m])) >= 5"
        }
      },
    ),
    var.copier == "" ? {} : {
      copy = {
        title = "The safety copy is late"
        query = "(sum(increase(logging_googleapis_com:user_copied{monitored_resource=\"cloud_run_job\"}[6h])) or vector(0)) < 1"
        # Right after everything was made there is no copy yet.
        lasting = "7200s"
      }
    },
  )

  procedures = "https://github.com/RodnaPamet/rodnapamet/blob/main/docs/procedures/alarms.md"
}

resource "google_monitoring_notification_channel" "mailbox" {
  display_name = "Whoever looks after the site"
  type         = "email"
  labels       = { email_address = var.alarms }
}

resource "google_logging_metric" "requests" {
  name        = "requests"
  description = "How long the site took to answer"
  filter      = local.seen.requests

  metric_descriptor {
    metric_kind = "DELTA"
    value_type  = "DISTRIBUTION"
    unit        = "ms"
    labels { key = "method" }
    labels { key = "kind" }
  }
  value_extractor = "EXTRACT(jsonPayload.milliseconds)"
  label_extractors = {
    method = "REGEXP_EXTRACT(jsonPayload.route, \"^([A-Z]+) \")"
    # The first digit of the status: 5 when something broke.
    kind = "REGEXP_EXTRACT(jsonPayload.status, \"^([0-9])\")"
  }
  bucket_options {
    explicit_buckets {
      bounds = [5, 10, 25, 50, 75, 100, 150, 200, 300, 400, 500, 600, 800, 1000, 1250, 1500, 2000, 3000, 5000, 10000, 30000]
    }
  }
}

resource "google_logging_metric" "watch" {
  name        = "watch"
  description = "The worker is alive and has looked what is late"
  filter      = local.seen.watch

  metric_descriptor {
    metric_kind = "DELTA"
    value_type  = "INT64"
  }
}

resource "google_logging_metric" "late" {
  name        = "late"
  description = "What the worker has found late"
  filter      = local.seen.late

  metric_descriptor {
    metric_kind = "DELTA"
    value_type  = "INT64"
    labels { key = "duty" }
  }
  label_extractors = { duty = "EXTRACT(jsonPayload.late)" }
}

resource "google_logging_metric" "copied" {
  name        = "copied"
  description = "Everything new lies with the second company as well"
  filter      = local.seen.copied

  metric_descriptor {
    metric_kind = "DELTA"
    value_type  = "INT64"
  }
}

resource "google_monitoring_alert_policy" "counted" {
  for_each     = local.alarms
  display_name = each.value.title
  combiner     = "OR"

  conditions {
    display_name = each.value.title
    condition_prometheus_query_language {
      query               = trimspace(each.value.query)
      evaluation_interval = "60s"
      duration            = try(each.value.lasting, "120s")
      # Google knows our numbers only once the first line was counted.
      disable_metric_validation = true
    }
  }

  notification_channels = [google_monitoring_notification_channel.mailbox.name]
  alert_strategy {
    notification_prompts = ["OPENED", "CLOSED"]
  }
  documentation {
    subject = "${each.value.title}: ${local.site_host}"
    content = "What to do: ${local.procedures}#${lower(replace(each.value.title, " ", "-"))}"
  }

  depends_on = [
    google_logging_metric.requests,
    google_logging_metric.watch,
    google_logging_metric.late,
    google_logging_metric.copied,
  ]
}

# From several parts of the world, once a minute. The test site may sleep a little longer in between. Its home
# page asks for a password, which Google does not have.
resource "google_monitoring_uptime_check_config" "site" {
  for_each     = local.is_real ? { ready = "/api/v1/ready", home = "/" } : { ready = "/api/v1/ready" }
  display_name = "${local.site_host}${each.value}"
  period       = local.is_real ? "60s" : "300s"
  timeout      = "10s"

  http_check {
    path         = each.value
    port         = 443
    use_ssl      = true
    validate_ssl = true
  }
  monitored_resource {
    type   = "uptime_url"
    labels = { project_id = var.project, host = local.site_host }
  }
}

locals {
  from_outside = {
    down = {
      title      = "The site does not answer"
      metric     = "check_passed"
      comparison = "COMPARISON_GT"
      # Two places at once. The way from a single one can be broken without us.
      threshold = 1
      reducer   = "REDUCE_COUNT_FALSE"
      duration  = "60s"
    }
    certificate = {
      title      = "The certificate ends soon"
      metric     = "time_until_ssl_cert_expires"
      comparison = "COMPARISON_LT"
      threshold  = var.certificate_days
      reducer    = "REDUCE_MIN"
      duration   = "600s"
    }
  }
}

resource "google_monitoring_alert_policy" "from_outside" {
  for_each     = local.from_outside
  display_name = each.value.title
  combiner     = "OR"

  conditions {
    display_name = each.value.title
    condition_threshold {
      filter          = "metric.type=\"monitoring.googleapis.com/uptime_check/${each.value.metric}\" AND resource.type=\"uptime_url\""
      comparison      = each.value.comparison
      threshold_value = each.value.threshold
      duration        = each.value.duration
      aggregations {
        alignment_period     = "1200s"
        per_series_aligner   = "ALIGN_NEXT_OLDER"
        cross_series_reducer = each.value.reducer
        group_by_fields      = ["metric.label.check_id"]
      }
      trigger {
        count = 1
      }
    }
  }

  notification_channels = [google_monitoring_notification_channel.mailbox.name]
  alert_strategy {
    notification_prompts = ["OPENED", "CLOSED"]
  }
  documentation {
    subject = "${each.value.title}: ${local.site_host}"
    content = "What to do: ${local.procedures}#${lower(replace(each.value.title, " ", "-"))}"
  }

  depends_on = [google_monitoring_uptime_check_config.site]
}

output "alarms" {
  description = "Who is told"
  value       = var.alarms
}
