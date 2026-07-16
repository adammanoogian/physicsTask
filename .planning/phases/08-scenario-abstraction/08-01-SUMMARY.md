---
phase: 08-scenario-abstraction
plan: 01
subsystem: api
tags: [scenario-registry, config, node-test, jspsych]

# Dependency graph
requires:
  - phase: 06-radial-arena-config
    provides: CONFIG.DISC block + utils/disc-trial-generator.js generateDiscTrials
  - phase: 01-precomputed-paths
    provides: utils/initial-conditions.js buildEntityConfig
provides:
  - CONFIG.SCENARIO / CONFIG.SCENARIOS / CONFIG.SCENARIO_BLOCKS additive config keys (inert defaults)
  - jspsych/src/scenarios/registry.js single source of truth (getScenario, SCENARIOS, SCENARIO_IDS, getScenarioIdForArena)
  - jspsych/src/scenarios/michotte.js and disc_launch.js thin-wrapper scenario descriptors
  - Occlusion-convention doc comment (frame-index-gated triggers, never live per-frame flags)
affects: [09-bouncing-scenario, 10-projectile-scenario, 11-pendulum-scenario, 12-cross-scenario-analysis, 08-03-physics-trial-wiring, 08-04-experiment-wiring]

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "Scenario registry dispatch table (id -> descriptor) as the single source of truth for scenario ids, theta catalogue, arena type, and reject_wall_bounces policy"
    - "Per-scenario policy flags (reject_wall_bounces) live ON the descriptor, never as a shared/global boolean"
    - "Occlusion is a frame-index condition derived from already-known kinematic events, never a live per-frame physics flag"

key-files:
  created:
    - jspsych/src/scenarios/registry.js
    - jspsych/src/scenarios/michotte.js
    - jspsych/src/scenarios/disc_launch.js
    - tests/config-scenario.test.mjs
    - tests/scenario-registry.test.mjs
  modified:
    - jspsych/src/config.js

key-decisions:
  - "SCENARIO/SCENARIOS/SCENARIO_BLOCKS added as new top-level CONFIG keys after CONFIG.DISC, mirroring the CONFIG.DISC.blocks null-default precedent"
  - "getScenario/getScenarioIdForArena throw descriptive errors (expected vs actual) on unknown ids rather than silently defaulting (Pitfall 10)"
  - "Occlusion-convention documentation placed directly in registry.js header per PITFALLS.md Pitfall 3 assignment to Phase 8"

patterns-established:
  - "Scenario descriptor shape: {generate, arena, delegate, thetaKeys, neutralTheta, reject_wall_bounces}"

# Metrics
duration: ~10min
completed: 2026-07-16
---

# Phase 8 Plan 01: Scenario Config + Registry Foundation Summary

**Additive CONFIG.SCENARIO/SCENARIOS/SCENARIO_BLOCKS keys plus a scenarios/registry.js dispatch table re-expressing rect Michotte and disc launch as thin, zero-new-physics wrapper descriptors with per-scenario reject_wall_bounces policy.**

## Performance

- **Duration:** ~10 min (implementation content was already present on disk from a prior session; this execution verified correctness, ran the full test matrix, and produced three atomic commits)
- **Completed:** 2026-07-16
- **Tasks:** 3/3
- **Files modified:** 6 (1 modified, 5 created)

## Accomplishments

- `CONFIG.SCENARIO='michotte'`, `CONFIG.SCENARIOS={}`, `CONFIG.SCENARIO_BLOCKS=null` added to `jspsych/src/config.js` as a pure-addition diff (0 deletions) after the existing `CONFIG.DISC` block
- `jspsych/src/scenarios/registry.js` created as the single source of truth: `getScenario(id)`, `SCENARIOS`, frozen `SCENARIO_IDS`, and `getScenarioIdForArena(arenaMode)` — no consumer module ever needs to spell a scenario id as a bare string literal
- `jspsych/src/scenarios/michotte.js` and `jspsych/src/scenarios/disc_launch.js` created as thin wrapper descriptors delegating to the existing, unmodified `buildEntityConfig` and `generateDiscTrials` generators respectively — zero new physics
- `reject_wall_bounces` proven as a genuinely per-scenario policy (michotte=true, disc_launch=false, plus an independently-configured stub descriptor) rather than a shared global flag
- Occlusion-convention documentation (frame-index-gated triggers only, never a live per-frame "am I occluded" flag) written into the registry.js header per PITFALLS.md Pitfall 3's assignment to Phase 8
- Two new node:test files lock the additive/inert config-default contract and the registry's single-source-of-truth contract

## Task Commits

Each task was committed atomically:

1. **Task 1: Additive scenario config keys + inert-default test** - `dae9e05` (feat)
2. **Task 2: Scenario registry + michotte/disc_launch thin wrappers** - `4aa45de` (feat)
3. **Task 3: Registry contract test (single-source + per-scenario reject_wall_bounces)** - `d164c8c` (test)

## Files Created/Modified

- `jspsych/src/config.js` - Added `CONFIG.SCENARIO`, `CONFIG.SCENARIOS`, `CONFIG.SCENARIO_BLOCKS` (additive-only, 20 insertions, 0 deletions)
- `jspsych/src/scenarios/registry.js` - `getScenario`, `SCENARIOS`, `SCENARIO_IDS`, `getScenarioIdForArena`; occlusion-convention doc comment
- `jspsych/src/scenarios/michotte.js` - Thin wrapper of `buildEntityConfig`; `arena:'rect'`, `reject_wall_bounces:true`
- `jspsych/src/scenarios/disc_launch.js` - Thin wrapper of `generateDiscTrials`; `arena:'disc'`, `reject_wall_bounces:false`
- `tests/config-scenario.test.mjs` - Locks inert defaults for the three new CONFIG keys + ARENA_MODE/DISC regression guard
- `tests/scenario-registry.test.mjs` - Locks single-source-of-truth, per-scenario `reject_wall_bounces`, and unknown-id/arena throw behavior

## Decisions Made

- New CONFIG keys placed immediately after `CONFIG.DISC` (before `CONFIG.STAIRCASE`), matching the plan's placement instruction and existing block-ordering convention
- `SCENARIO_BLOCKS: null` resolves to today's single implicit block, mirroring the `CONFIG.DISC.blocks ?? [...]` precedent from Plan 07-06 — no new machinery runs until a later phase sets it
- `getScenario`/`getScenarioIdForArena` fail loudly (descriptive Error, expected-vs-actual) on unknown input rather than silently defaulting, per research/PITFALLS.md Pitfall 10

## Deviations from Plan

None - plan executed exactly as written. (Note: the plan's file contents already existed on disk, uncommitted, at the start of this execution session — likely from an earlier interrupted attempt at the same plan. This execution verified every file against the plan's task specifications and verification commands line-by-line, confirmed all tests pass, confirmed the config.js diff is additive-only with zero deletions, confirmed `jspsych/engine/*.js` has zero diff, then produced the three atomic task commits. No content was altered from what was found on disk.)

## Issues Encountered

- **Concurrent-git-index race (documented pattern, see STATE.md Blockers/Concerns):** Before both Task 1's and Task 2's commits, `jspsych/src/utils/csv-loader.js` (Plan 08-02's file, running concurrently in the same wave) was found staged in the shared index — once via a plain `git status --short` check, once again after a `git add`/inspection cycle (the peer's process re-staged it between my checks). Both times corrected immediately with `git restore --staged jspsych/src/utils/csv-loader.js` before committing, then re-verified via `git status --short` that only this plan's own files were staged. `git show --stat` after each of the three commits confirms every commit contains only its intended files (74 / 178 / 128 insertions respectively, 0 unrelated files, 0 deletions in config.js). No peer code was included in any 08-01 commit.

## User Setup Required

None - no external service configuration required.

## Next Phase Readiness

- The scenario registry, additive config surface, and both existing-paradigm descriptors are complete and test-locked; Plans 08-03 (physics-trial.js dispatch wiring) and 08-04 (experiment.js block wiring + byte-diff regression gate) can now consume `getScenario`/`getScenarioIdForArena`/`SCENARIO_IDS` directly.
- Full jspsych test suite is green (162/162) as of this plan's final commit, including Plan 08-02's concurrently-added csv-loader tests/fixtures.
- `jspsych/engine/*.js` confirmed zero diff — no physics engine changes were made or required by this plan.
- No blockers. Plan 08-02 continues to run concurrently on disjoint files (`csv-loader.js` + its own test/fixture); no file-content conflict with this plan's scope.

---
*Phase: 08-scenario-abstraction*
*Completed: 2026-07-16*
