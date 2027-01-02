# Asks a pretended Scaleway for the place, and looks at what it would be. It needs no account.

mock_provider "scaleway" {
  mock_resource "scaleway_account_project" {
    defaults = { id = "11111111-1111-1111-1111-111111111111" }
  }
  mock_resource "scaleway_iam_application" {
    defaults = { id = "22222222-2222-2222-2222-222222222222" }
  }
}

variables {
  project = "a-project"
  keeper  = "the-keeper"
}

run "what_can_happen_to_a_copy" {
  command = plan

  assert {
    condition     = scaleway_object_bucket.copies.versioning[0].enabled
    error_message = "Whoever deletes a copy would delete it for good."
  }

  # The older ones come back from older versions, so a copy that somebody deletes has to outlive a holiday.
  assert {
    condition = alltrue([
      for rule in scaleway_object_bucket.copies.lifecycle_rule :
      rule.noncurrent_version_expiration[0].noncurrent_days >= 28
      if length(rule.noncurrent_version_expiration) > 0
    ])
    error_message = "A copy that was deleted would be gone before anybody has noticed."
  }

  # Lifecycle rules run once a day, so the last day may count twice.
  assert {
    condition = alltrue([
      for rule in scaleway_object_bucket.copies.lifecycle_rule :
      coalesce(one(rule.expiration[*].days), 0) + rule.noncurrent_version_expiration[0].noncurrent_days < 35
      if length(rule.noncurrent_version_expiration) > 0
    ])
    error_message = "Somebody who has left us would still be in a copy after 35 days."
  }

  # Zero stands for never.
  assert {
    condition = {
      for rule in scaleway_object_bucket.copies.lifecycle_rule : rule.prefix => coalesce(one(rule.expiration[*].days), 0)
      if rule.prefix != null && length(rule.noncurrent_version_expiration) > 0
    } == { "database/" = 5, "done/" = 5, "files/" = 0 }
    error_message = "A file, or the list of who is gone, would end although ours is still there."
  }

  assert {
    condition = {
      for rule in scaleway_object_bucket.copies.lifecycle_rule : rule.prefix => one(rule.transition[*].storage_class)
      if length(rule.transition) > 0
    } == { "files/originals/" = "GLACIER" }
    error_message = "Something else than the originals would take a day to come back."
  }

  # What the copier may do has to be said twice, for its account and for the bucket.
  assert {
    condition = {
      for statement in jsondecode(scaleway_object_bucket_policy.copies.policy).Statement :
      statement.Principal.SCW => statement.Action
      } == {
      "user_id:the-keeper" = ["s3:*"]
      "application_id:22222222-2222-2222-2222-222222222222" = [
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
    }
    error_message = "Somebody else gets to the copies, or the copier may do more than bring them."
  }

  assert {
    condition = (
      scaleway_iam_policy.copier.rule[0].project_ids == tolist(["11111111-1111-1111-1111-111111111111"])
      && alltrue([
        for name in scaleway_iam_policy.copier.rule[0].permission_set_names : startswith(name, "ObjectStorage")
      ])
    )
    error_message = "The key of the copier opens more at Scaleway than files in this project."
  }

  assert {
    condition     = output.place == "https://s3.fr-par.scw.cloud fr-par a-project-copies"
    error_message = "BACKUP_STORE would begin with something else than the place."
  }
}
