# Working on yawc

## Scope and evidence

- For a new change, check the working tree and branch from current main. Preserve existing work and follow the user's requested branch or workflow.
- Start with [architecture](docs/architecture.md) and [protocol](docs/protocol.md) for cross-client changes. Keep each PR focused.
- For reviews, report evidence, location, impact, confidence and a proposed test. Separate reproduced failures from hypotheses. A review request alone does not authorize edits.
- For fixes, reproduce the behavior, write a regression that fails on the original code when practical, then implement the smallest correction. Record any limits on reproduction. Preserve existing assertions and test coverage.
- For features, define observable acceptance criteria. Keep unrelated gameplay, controls, timing and balance stable. Match local conventions and explain non-obvious decisions in comments.

## Game constraints

- Keep movement, cooldowns and damage on the 60 Hz simulation clock. Rendering must not advance gameplay. Preserve collision ordering, per-sprite exceptions and local polygon coordinates.
- Measure performance before and after changes on comparable hardware. Avoid per-frame allocations and report median, p95 and hit counts. See [benchmarks](tests/heavy.md).
- Validate messages at the server boundary. Check sender, room, phase, target and bounds. Cover disconnects, slot reuse, team games and rematches where relevant.
- Update Protocol.js for incompatible wire changes and document the rollout. Avoid unnecessary runtime dependencies.

## Verification and delivery

Run these from the root as applicable. See [quality checks](docs/quality.md) for setup.

- `deno check server/main.ts`
- `deno test tests/*.mjs` and `node --test tests/*.mjs`
- `python3 tests/browser.py` for client, protocol and integration changes
- `deno run --allow-net=127.0.0.1 tests/endurance.js 10` for server lifecycle changes
- `python3 tests/heavy.py --runs 3 --compare tests/baseline.json` for performance changes
- `git diff --check` and inspect the complete diff, including new files.

Report failures, unrun checks and limitations. Include a verification plan, compatibility implications and rollout notes in PRs. Request an independent review for high-risk changes. Commit, push, open a PR or merge only when requested.
