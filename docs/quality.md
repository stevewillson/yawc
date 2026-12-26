# Reviewing and testing changes

Start with the [repository guidance](../AGENTS.md). For a bug, capture a reproducible case and show that the regression test detects it. For a feature, agree on observable behavior and edge cases. Review the final diff against those criteria. For risky changes, ask a second reviewer to trace the affected paths independently and record any unresolved concerns in the PR.

## Local checks and CI

Use Deno 2, Node 24 and Python 3.12 to match [Game regressions](../.github/workflows/regression.yml). The [README](../README.md#tests-and-benchmarks) lists setup and test commands. Set `PLAYWRIGHT_BUNDLED=1` to use Playwright's installed Chromium even when a system Chromium is available.

The `test` job checks formatting, server types, both unit test runners, multiplayer teardown and browser behavior. On pull requests it also checks dependency changes for high and critical vulnerabilities. CI fails on benchmark errors, missing baseline scenarios or changed hit counts. Median and p95 timing changes are advisory. Run `python3 tests/test_heavy.py` to check the comparison logic. Download the `combat-benchmark` artifact within 30 days and follow the [comparison guide](../tests/heavy.md).

The browser suite counts game callbacks between independent animation frame markers. Each player must make more than ten callbacks per tested rematch. Equal browser timestamps alone cannot establish duplicate work. The [probe regression](../tests/frame-probe.test.mjs) exercises both equal timestamps across frames and multiple calls within a frame.

## Multiplayer endurance

Run a longer check from the repository root with this command.

```sh
deno run --allow-net=127.0.0.1 tests/endurance.js 1800
```

Eight WebSocket clients exercise a real server on an ephemeral loopback port. The test checks attacks, disconnects, scores, slot reuse and cleanup of clients, users and rooms. It completes at least two rounds and finishes the current round after the requested duration. The reported heap peak is sampled at round boundaries and cannot establish leak freedom.

The regular job requests 10 seconds. A separate 30-minute job runs Mondays at 05:17 UTC and on manual workflow dispatch. Use **Actions → Game regressions → Run workflow** once the workflow is on the default branch.

## Enabling main protection

The [ruleset](../.github/main-ruleset.json) is a proposed GitHub configuration. Checking in the file alone has no effect. It requires a pull request, resolved review threads and an up-to-date branch with a passing GitHub Actions `test` check. It blocks deletion and force pushes. Zero required approvals allows a solo maintainer to merge after checks pass.

Use an authenticated GitHub CLI with repository Administration write permission. First check existing rulesets and confirm the workflow still reports a check named `test`.

```sh
gh api repos/stevewillson/yawc/rulesets --jq '.[] | [.id, .name, .enforcement]'
```

If no equivalent rule is active and the named ruleset does not exist, run the following once from the repository root. Update an existing matching ruleset in GitHub settings instead of creating a duplicate.

```sh
gh api --method POST repos/stevewillson/yawc/rulesets --input .github/main-ruleset.json
gh api repos/stevewillson/yawc/rules/branches/main --jq '.[].type'
```

Verify that the output includes `pull_request`, `required_status_checks`, `deletion` and `non_fast_forward`. Coordinate any check rename with the ruleset to avoid blocking merges.
