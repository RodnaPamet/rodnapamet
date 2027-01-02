# The place at Scaleway where the locked copies of a site lie (ADR 0081). "up.sh" makes it, docs/deploy.md
# explains it. Nothing in here is secret, and the site itself knows nothing of it.

terraform {
  required_version = "~> 1.13"
  required_providers {
    scaleway = { source = "scaleway/scaleway", version = "2.96.0" }
  }
  # What exists is remembered at Google, beside what the site is made of. up.sh says in which bucket.
  backend "gcs" {
    prefix = "scaleway"
  }
}

variable "project" {
  description = "The project at Google Cloud that holds the site. At Scaleway its copies get a project of this name."
  type        = string
}

variable "keeper" {
  description = "The person at Scaleway who looks after the copies, as the id of their account."
  type        = string
}

provider "scaleway" {
  region = "fr-par" # Paris
}

resource "scaleway_account_project" "this" {
  name        = var.project
  description = "Locked copies of the site. Whoever deletes this deletes all of them."
}

resource "scaleway_object_bucket" "copies" {
  name       = "${var.project}-copies"
  project_id = scaleway_account_project.this.id

  # Whatever is deleted or written again stays here as an older version. Only the rules below delete those.
  versioning {
    enabled = true
  }

  # A copy of the database is there for five days, and for another 28 as an older version. So whoever leaves us
  # is in none of them after 35 days, even if Scaleway takes its time.
  dynamic "lifecycle_rule" {
    for_each = toset(["database", "done"])
    content {
      id      = lifecycle_rule.key
      prefix  = "${lifecycle_rule.key}/"
      enabled = true

      expiration {
        days = 5
      }
      noncurrent_version_expiration {
        noncurrent_days = 28
      }
    }
  }

  # A file stays as long as ours does, and then for another 33 days.
  lifecycle_rule {
    id      = "files"
    prefix  = "files/"
    enabled = true

    expiration {
      expired_object_delete_marker = true
    }
    noncurrent_version_expiration {
      noncurrent_days = 33
    }
  }

  # What people have brought is large, and we need it only if Google is gone. To get it back from there takes up
  # to a day. The pictures that visitors see stay at hand.
  lifecycle_rule {
    id      = "originals"
    prefix  = "files/originals/"
    enabled = true

    transition {
      days          = 90
      storage_class = "GLACIER"
    }
  }

  lifecycle_rule {
    id                                     = "unfinished"
    enabled                                = true
    abort_incomplete_multipart_upload_days = 2
  }

  lifecycle {
    prevent_destroy = true
  }
}

# The program that brings the copies. up.sh makes its key, because what is made here is written down.
resource "scaleway_iam_application" "copier" {
  name        = "${var.project}-copier"
  description = "Brings the copies. It can not delete an older version."
}

# It may work with files in this project, and with nothing else at Scaleway.
resource "scaleway_iam_policy" "copier" {
  name           = "${var.project}-copier"
  description    = "The bucket says what exactly."
  application_id = scaleway_iam_application.copier.id

  rule {
    project_ids = [scaleway_account_project.this.id]
    permission_set_names = [
      "ObjectStorageBucketsRead",
      "ObjectStorageObjectsRead",
      "ObjectStorageObjectsWrite",
      "ObjectStorageObjectsDelete",
    ]
  }
}

# Both have to allow something, Scaleway and the bucket. What is not named here nobody can do.
resource "scaleway_object_bucket_policy" "copies" {
  bucket     = scaleway_object_bucket.copies.id
  project_id = scaleway_account_project.this.id

  policy = jsonencode({
    Version = "2023-04-17"
    Id      = "copies"
    Statement = [
      {
        Sid       = "The keeper"
        Effect    = "Allow"
        Principal = { SCW = "user_id:${var.keeper}" }
        Action    = ["s3:*"]
        Resource  = [scaleway_object_bucket.copies.name, "${scaleway_object_bucket.copies.name}/*"]
      },
      {
        Sid       = "The copier"
        Effect    = "Allow"
        Principal = { SCW = "application_id:${scaleway_iam_application.copier.id}" }
        Action = [
          "s3:AbortMultipartUpload",
          "s3:DeleteObject",
          "s3:GetObject",
          "s3:GetObjectVersion",
          "s3:ListBucket",
          "s3:ListBucketMultipartUploads",
          "s3:ListBucketVersions",
          "s3:ListMultipartUploadParts",
          "s3:PutObject",
        ]
        Resource = [scaleway_object_bucket.copies.name, "${scaleway_object_bucket.copies.name}/*"]
      },
    ]
  })
}

output "place" {
  description = "Where the copier works: the server, its region and the bucket, as the setting BACKUP_STORE begins."
  value       = "https://s3.fr-par.scw.cloud fr-par ${scaleway_object_bucket.copies.name}"
}

output "copier" {
  description = "Whose key up.sh makes, and for which project."
  value = {
    application_id     = scaleway_iam_application.copier.id
    default_project_id = scaleway_account_project.this.id
  }
}
