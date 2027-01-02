# Two places for files. What members send arrives in "uploads", and nobody has looked at it yet. What has
# been looked at moves to "files", and pages show it from there.
#
# Nobody can open a file without an address that we have signed, and such an address works for minutes.

locals {
  storage = "https://storage.googleapis.com"
  buckets = {
    uploads = "${var.project}-uploads"
    files   = "${var.project}-files"
  }

  # One key for each way to use a file. None of them opens anything else.
  keys = merge({
    uploads = {
      bucket = "uploads"
      role   = "roles/storage.objectUser"
      name   = "Takes in what members send"
    }
    files = {
      bucket = "files"
      role   = "roles/storage.objectUser"
      name   = "Keeps and removes files"
    }
    # Reads a file whose name it knows, and can not ask for a list of names.
    downloads = {
      bucket = "files"
      role   = "roles/storage.legacyObjectReader"
      name   = "Shows files to visitors"
    }
    }, var.copier == "" ? {} : {
    # Reads everything and changes nothing.
    backup = {
      bucket = "files"
      role   = "roles/storage.objectViewer"
      name   = "Reads files for the copy with a second company"
    }
  })
}

resource "google_storage_bucket" "uploads" {
  name                        = local.buckets.uploads
  location                    = local.region
  uniform_bucket_level_access = true
  public_access_prevention    = "enforced"

  # What is removed here is gone at once. Google would keep it for seven days by itself.
  soft_delete_policy {
    retention_duration_seconds = 0
  }

  # Browsers send straight to this place, and only from our own pages.
  cors {
    origin          = [local.site_url]
    method          = ["PUT"]
    response_header = ["Content-Type"]
    max_age_seconds = 3600
  }

  # The worker gives up after 14 days what nobody finishes. This is for the case that it can not.
  lifecycle_rule {
    action {
      type = "AbortIncompleteMultipartUpload"
    }
    condition {
      age = 30
    }
  }
  lifecycle_rule {
    action {
      type = "Delete"
    }
    condition {
      age = 30
    }
  }
}

resource "google_storage_bucket" "files" {
  name                        = local.buckets.files
  location                    = local.region
  uniform_bucket_level_access = true
  public_access_prevention    = "enforced"

  # What is removed stays as an old version for a while, and then it is really gone.
  versioning {
    enabled = true
  }
  soft_delete_policy {
    retention_duration_seconds = 0
  }

  # Programs of other libraries may show our pictures too.
  cors {
    origin          = ["*"]
    method          = ["GET"]
    response_header = ["Accept-Ranges", "Content-Length", "Content-Range", "Content-Type"]
    max_age_seconds = 3600
  }

  # docs/adr/0040-originals-and-links.md promises 30 days for an original, and 35 at the most.
  lifecycle_rule {
    action {
      type = "Delete"
    }
    condition {
      with_state                 = "ARCHIVED"
      days_since_noncurrent_time = 30
    }
  }
  # Smaller pictures and sound can be made again from the original.
  lifecycle_rule {
    action {
      type = "Delete"
    }
    condition {
      with_state                 = "ARCHIVED"
      days_since_noncurrent_time = 1
      matches_prefix             = ["copies/"]
    }
  }
  lifecycle_rule {
    action {
      type = "AbortIncompleteMultipartUpload"
    }
    condition {
      age = 7
    }
  }
}

resource "google_service_account" "key" {
  for_each     = local.keys
  account_id   = "rodnapamet-${each.key}"
  display_name = each.value.name
}

resource "google_storage_bucket_iam_member" "key" {
  for_each = local.keys
  bucket = (
    each.value.bucket == "files" ? google_storage_bucket.files.name : google_storage_bucket.uploads.name
  )
  role   = each.value.role
  member = google_service_account.key[each.key].member
}

# The program key.sh makes each key and puts it straight into the store for secrets. OpenTofu would write
# it into what it remembers.
resource "terraform_data" "key" {
  for_each         = local.keys
  triggers_replace = [google_service_account.key[each.key].unique_id, local.buckets[each.value.bucket]]

  provisioner "local-exec" {
    command = "./key.sh \"$PROJECT\" \"$KEY\""
    environment = {
      PROJECT = var.project
      KEY     = each.key
    }
  }

  depends_on = [
    google_secret_manager_secret.this,
    google_storage_bucket_iam_member.key,
  ]
}
