# A site at Google Cloud: the test site, or the real one if it gets an address of its own. Both come from
# the same description. "up.sh" makes them, docs/deploy.md explains them.

terraform {
  required_version = "~> 1.13"
  required_providers {
    google = { source = "hashicorp/google", version = "8.12.0" }
    random = { source = "hashicorp/random", version = "3.9.1" }
  }
  # What exists is remembered here. up.sh makes the bucket and says which one it is.
  backend "gcs" {}
}

variable "project" {
  description = "The project at Google Cloud. It holds this one site and nothing else."
  type        = string
}

variable "domain" {
  description = "The address of the real site, for example www.rodnapamet.bg. Without one it is the test site."
  type        = string
  default     = ""

  validation {
    condition     = var.domain == "" || can(regex("^www\\.([a-z0-9-]+\\.)+[a-z]{2,}$", var.domain))
    error_message = "The address begins with www., in small Latin letters, and nothing stands before or behind it."
  }
}

variable "closed" {
  description = "Whether the site is closed for a while. show.sh closes and opens it, and up.sh says what it finds."
  type        = bool
  default     = false
}

variable "budget" {
  description = "Google writes to the owner when a month costs this much, in the currency of the bill."
  type        = number
  default     = null
}

variable "repository" {
  description = "The number that GitHub gave this repository. A name could go to somebody else one day."
  type        = string
  default     = "1501195662"
}

locals {
  region  = "europe-west1" # Belgium
  is_real = var.domain != ""
  stage   = local.is_real ? "production" : "staging"
  labels  = { site = "rodnapamet", stage = local.stage }

  # The test site has the address that Google makes from the name of the service and the number of the
  # project.
  site_url = (
    local.is_real
    ? "https://${var.domain}"
    : "https://site-${data.google_project.this.number}.${local.region}.run.app"
  )

  # All that differs in size. Where the numbers of the real site come from stands in docs/capacity.md.
  size = {
    staging = {
      budget = 30
      # It may sleep when nobody looks.
      sites = { least = 0, most = 2, memory = "1Gi" }
      # It sleeps until worker.sh wakes it, because an hour awake costs about eleven cents.
      workers = { awake = 0, cores = "1" }
      # The smallest that Google offers.
      database = { tier = "db-f1-micro", standby = false, disk = 10, most_disk = 20, backups = 7 }
    }
    production = {
      budget   = 500
      sites    = { least = 2, most = 10, memory = "2Gi" }
      workers  = { awake = 1, cores = "2" }
      database = { tier = "db-custom-2-8192", standby = true, disk = 50, most_disk = 500, backups = 30 }
    }
  }[local.stage]
}

provider "google" {
  project = var.project
  region  = local.region
  # Alerts about cost belong to the bill, and Google wants to know which project asks for them.
  user_project_override = true
  billing_project       = var.project
  default_labels        = local.labels
}

data "google_project" "this" {
  project_id = var.project
}

output "site" {
  description = "Where the site is."
  value       = local.site_url
}

output "for_github" {
  description = "The value of the variable STAGING or PRODUCTION at GitHub. Nothing in it is secret."
  value = jsonencode({
    project = var.project
    number  = data.google_project.this.number
  })
}
