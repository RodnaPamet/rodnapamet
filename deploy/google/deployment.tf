# How a new version gets here. GitHub proves with every run who it is, so no key is stored there.

resource "google_artifact_registry_repository" "images" {
  repository_id = "images"
  location      = local.region
  format        = "DOCKER"
  description   = "What has been deployed. Old versions disappear by themselves."

  cleanup_policies {
    id     = "old"
    action = "DELETE"
    condition {
      older_than = "2592000s" # 30 days
    }
  }
  cleanup_policies {
    id     = "keep-the-last"
    action = "KEEP"
    most_recent_versions {
      keep_count = 5
    }
  }
}

resource "google_iam_workload_identity_pool" "github" {
  workload_identity_pool_id = "github"
  display_name              = "GitHub"
}

resource "google_iam_workload_identity_pool_provider" "github" {
  workload_identity_pool_id          = google_iam_workload_identity_pool.github.workload_identity_pool_id
  workload_identity_pool_provider_id = "github"
  display_name                       = "GitHub"

  attribute_mapping = {
    "google.subject"          = "assertion.sub"
    "attribute.repository_id" = "assertion.repository_id"
  }
  # Only this one workflow, and only as it stands on main.
  attribute_condition = join(" && ", [
    "assertion.repository_id == '${var.repository}'",
    "assertion.ref == 'refs/heads/main'",
    "assertion.workflow_ref.endsWith('/.github/workflows/staging.yml@refs/heads/main')",
  ])
  oidc {
    issuer_uri = "https://token.actions.githubusercontent.com"
  }
}

resource "google_service_account" "deployment" {
  account_id   = "rodnapamet-deployment"
  display_name = "Brings new versions here"
}

resource "google_service_account_iam_member" "github" {
  service_account_id = google_service_account.deployment.name
  role               = "roles/iam.workloadIdentityUser"
  member             = "principalSet://iam.googleapis.com/${google_iam_workload_identity_pool.github.name}/attribute.repository_id/${var.repository}"
}

resource "google_artifact_registry_repository_iam_member" "deployment" {
  repository = google_artifact_registry_repository.images.name
  location   = local.region
  role       = "roles/artifactregistry.writer"
  member     = google_service_account.deployment.member
}

resource "google_project_iam_member" "deployment" {
  project = var.project
  role    = "roles/run.developer"
  member  = google_service_account.deployment.member
}

# Whoever starts a program has to be allowed to act under its name.
resource "google_service_account_iam_member" "deployment" {
  for_each           = google_service_account.program
  service_account_id = each.value.name
  role               = "roles/iam.serviceAccountUser"
  member             = google_service_account.deployment.member
}
