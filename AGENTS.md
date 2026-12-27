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

## Client conventions

- Keep browser imports relative and explicit, with the .js extension. Check the import graph from index.js, tests and compatibility exports before deleting a module.
- Use camelCase for functions and variables, PascalCase for classes and UPPER_SNAKE_CASE for shared constants. Use descriptive names for units such as durationMs, cooldownTicks and angleDegrees.
- Document public contracts with JSDoc. Positions use logical pixels, velocity uses pixels per 60 Hz tick, animation timestamps use milliseconds and trigonometric functions take radians.
- Let managers own state and panels own DOM nodes. Update rows by stable ID. Pair long-lived event subscriptions with teardown and test re-entry.
- Extract one responsibility at a time. Exercise it with targeted tests before the next extraction. Keep the simulation independent of paint frequency and avoid transient objects in hot loops.
- Run `deno lint --rules-exclude=no-window,no-window-prefix,prefer-const *.js game sprites` and `deno check --check-js game/GameClock.js`. Extend type checking incrementally as modules gain typed boundaries.
- Record unfinished features in [the backlog](docs/backlog.md). A TODO must describe the missing behavior, why it is unresolved, how to verify it and an issue link when available. Delete obsolete code instead of commenting it out.
