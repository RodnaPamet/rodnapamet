#!/usr/bin/env bash
# The one check that merging depends on. Every job must have succeeded. Only two may be skipped, and
# only for the reason written here; a job that was cancelled or never ran counts as failed.
set -euo pipefail

jq --null-input --raw-output --exit-status '
  (env.NEEDS | fromjson) as $jobs
  | ($jobs | length) as $count
  | if $count == 0 then "No jobs were reported." | halt_error(1) else . end
  | ($jobs.guarded.outputs.changed) as $limits
  | [ $jobs | to_entries[]
      | select(.value.result != "success")
      | select((
          .value.result == "skipped" and (
            (.key == "dependencies" and env.EVENT != "pull_request")
            or (.key == "approval" and (env.EVENT != "pull_request" or $limits == "false"))
          )) | not)
      | "\(.key): \(.value.result)" ] as $bad
  | if ($bad | length) > 0 then ($bad | join("\n")) + "\n" | halt_error(1)
    else "All \($count) jobs are fine." end
'
