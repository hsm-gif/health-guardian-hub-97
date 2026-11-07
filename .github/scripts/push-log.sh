#!/usr/bin/env bash
# After a job, publishes its result (JOB_STATUS: success or failure) and its
# log ($RUNNER_TEMP/ci.log) on the branch ci-logs/<job>, so both can be read
# with `git fetch` by anyone who can clone the repository (the Actions pages
# need a GitHub session). The branch is replaced on each run; CI ignores it.
set -euo pipefail
dir="$(mktemp -d)"
cp "$RUNNER_TEMP/ci.log" "$dir/ci.log" 2>/dev/null || echo "(journal vide)" > "$dir/ci.log"
{
  echo "result: ${JOB_STATUS:-unknown}"
  echo "commit: $GITHUB_SHA"
  echo "job: $GITHUB_JOB"
  echo "run: $GITHUB_SERVER_URL/$GITHUB_REPOSITORY/actions/runs/$GITHUB_RUN_ID"
} > "$dir/run.txt"
cd "$dir"
git init -q
git add ci.log run.txt
git -c user.name="CI" -c user.email="ci@users.noreply.github.com" commit -q -m "CI $GITHUB_JOB ${GITHUB_SHA:0:7} : ${JOB_STATUS:-unknown}"
git push -q -f "https://x-access-token:${GITHUB_TOKEN}@github.com/${GITHUB_REPOSITORY}.git" "HEAD:refs/heads/ci-logs/${GITHUB_JOB}"
