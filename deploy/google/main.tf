# The test site at Google Cloud. "up.sh" makes it, docs/deploy.md explains it.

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
  description = "The project at Google Cloud. It holds the test site and nothing else."
  type        = string
}

variable "budget" {
  description = "Google writes to the owner when a month costs this much, in the currency of the bill."
  type        = number
  default     = 30
}

variable "repository" {
  description = "The number that GitHub gave this repository. A name could go to somebody else one day."
  type        = string
  default     = "1501195662"
}

locals {
  region = "europe-west1" # Belgium
  labels = { site = "rodnapamet", stage = "staging" }

  # Google makes this address from the name of the service and the number of the project.
  site_url = "https://site-${data.google_project.this.number}.${local.region}.run.app"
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
  description = "Where the test site is."
  value       = local.site_url
}

output "for_github" {
  description = "The value of the variable STAGING at GitHub. Nothing in it is secret."
  value = jsonencode({
    project = var.project
    number  = data.google_project.this.number
  })
}
