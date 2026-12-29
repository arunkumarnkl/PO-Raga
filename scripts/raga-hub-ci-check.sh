#!/usr/bin/env bash
set -euo pipefail
[[ "$CANDIDATE_SHA" =~ ^[0-9a-f]{40}$ ]]
gh api "repos/$REPO/pulls/143" > "$RUNNER_TEMP/raga-pr.json"
jq -e --arg sha "$CANDIDATE_SHA" '.head.sha==$sha and .base.sha=="5059f67b55536daf37120f3cae662d17a611a7b5"' "$RUNNER_TEMP/raga-pr.json" >/dev/null
gh api "repos/$REPO/actions/runs?head_sha=$CANDIDATE_SHA&event=pull_request&per_page=100" > "$RUNNER_TEMP/raga-ci.json"
for name in \
  "Ragasaan PO web-migration checks" \
  "Ragasaan PO live authentication security tests" \
  "Validate isolated staging Worker bundle" \
  "Validate Ragasaan supplier Word export and page layout"; do
  if [[ "${1:-production}" != production && "$name" == "Ragasaan PO web-migration checks" ]]; then
    echo "::warning::Full browser CI is required for production; staging and backup verification may proceed independently."
    continue
  fi
  jq -e --arg name "$name" '[.workflow_runs[]|select(.name==$name)]|sort_by(.id)|last|.conclusion=="success"' "$RUNNER_TEMP/raga-ci.json" >/dev/null || { echo "Required CI has not passed: $name"; exit 1; }
  echo "Passed: $name"
done
