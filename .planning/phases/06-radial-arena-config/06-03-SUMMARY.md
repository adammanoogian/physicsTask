---
phase: 06-radial-arena-config
plan: 03
subsystem: utils
tags: [disc-arena, mulberry32, seeded-generation, gaussian-calibration, circular-geometry, jsPsych]

# Dependency graph
requires: []
provides:
  - "jspsych/src/utils/disc-geometry.js — spawnAngle/checkDiscExit/exitAngle/criticalAlpha/gaussianCdf/collisionProb/calibrateSigma (pure disc-arena geometry + analytic 50%-collision calibration)"
  - "jspsych/src/utils/disc-trial-generator.js — generateDiscTrials(numTrials, seed, discConfig) (seeded runtime disc-trial generation, config-driven, no CSV/Python dependency)"
affects: [06-04-disc-arena-plugin, 06-06-experiment-wiring]

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "Pure config-injectable geometry/generator functions (discConfig passed as a parameter, no CONFIG import) — consistent with coordinates.js/dva.js/angular.js convention"
    - "mulberry32 makeRng duplicated verbatim per-module (distractor-generator.js's copy is module-private) rather than exported/refactored — keeps Phase-4 file at zero diff"
    - "Analytic impact-parameter + Gaussian-CDF-inversion calibration (bisection on sigma) instead of Monte Carlo search for config-driven target collision rates"
    - "Shuffled-cycle rng assignment (Fisher-Yates per block) for spawn_index and mass_ratio_k — guarantees full coverage every N trials while remaining seed-deterministic"
    - "Size-not-mass scaling: entity diameter scaled by sqrt(k), no post-construction .mass override — inverse of rect mode's explicit mass-decoupling pattern"

key-files:
  created:
    - jspsych/src/utils/disc-geometry.js
    - jspsych/src/utils/disc-trial-generator.js
    - tests/disc-geometry.test.mjs
    - tests/disc-trial-generator.test.mjs
  modified: []

key-decisions:
  - "checkDiscExit is a pure per-frame geometric test with NO built-in spawn guard (dist(pos,center) >= R-r is true at spawn frame by construction) — the consumer (Plan 04's OCCLUDED loop) must latch a hasLeftSpawn flag once dist < R - 2*r before polling it, proven by a mandatory Engine.step()-driven test"
  - "alphaThreshold for the Gaussian-sigma calibration uses the BASE center-ball diameter (not per-k), documented as an MVP simplification per the plan"
  - "centerBall.diameter = center_ball_base_diameter * Math.sqrt(k), and NO mass field is emitted — PhysicsEntity's constructor derives mass = density*diameter^2, so relative mass ratio between k levels equals k automatically without decoupling mass from visual size (opposite of rect mode's post-construction .mass override)"
  - "gaussianCdf uses the Abramowitz-Stegun 7.1.26 erf approximation (~1e-7 precision) — comfortably inside the plan's ~1e-4 tolerance"
  - "calibrateSigma solves via bisection (200 iterations, [1e-4, 10] bracket) rather than a closed-form inverse-CDF — collisionProb is monotonically decreasing in sigma, making bisection simple and robust"

patterns-established:
  - "Disc geometry and disc trial generation are split into two modules: disc-geometry.js (pure math, zero state) and disc-trial-generator.js (stateful seeded generation consuming disc-geometry's exports) — mirrors the existing utils/ separation of concerns (coordinates.js vs distractor-generator.js)"

# Metrics
duration: ~12min
completed: 2026-07-09
---

# Phase 6 Plan 03: Disc Geometry + Seeded Trial Generator Summary

**Pure disc-arena geometry primitives (spawn angle, circle-exit test, exit angle, analytic 50%-collision alpha calibration) plus a seeded runtime trial generator producing 12-jittered-spawn, config-driven mass-ratio, size-not-mass-scaled disc trials — with an explicit Engine.step()-driven test proving the spawn-guard pattern needed to avoid a premature exit trigger.**

## Performance

- **Duration:** ~12 min
- **Completed:** 2026-07-09
- **Tasks:** 2 features (TDD RED/GREEN cycles)
- **Files modified:** 4 (all new)

## Accomplishments

- `jspsych/src/utils/disc-geometry.js`: `spawnAngle` (12 base positions 30deg apart plus caller-supplied jitter), `checkDiscExit` (inclusive `dist >= R-r` boundary test via `Math.sqrt`, matching repo convention), `exitAngle` (atan2-based world-coordinate angle), `criticalAlpha` (`asin((rMoving+rCenter)/Rspawn)` impact-parameter threshold), `gaussianCdf` (Abramowitz-Stegun erf approximation), `collisionProb` and `calibrateSigma` (bisection-based analytic calibration of the alpha-Gaussian sigma to hit any config-driven target collision rate — round-trips to within 1e-3 for 0.3/0.5/0.7 targets).
- `jspsych/src/utils/disc-trial-generator.js`: `generateDiscTrials(numTrials, seed, discConfig)` — deterministic from seed, duplicates mulberry32 `makeRng` verbatim (Phase-4's copy is module-private), draws spawn jitter uniformly, `relative_angle_alpha` via Box-Muller Gaussian sampling scaled by the calibrated sigma, and `mass_ratio_k`/`spawn_index` via shuffled-cycle rng assignment (guarantees full coverage every block). Emits `entity_config` in ENGINE `[0,1]` space (arena centre = engine `(0.5,0.5)` = norm `(0,0)`), shape-matching `initial-conditions.js`'s output.
- **Mass-ratio-SIZE trap avoided:** `centerBall.diameter = center_ball_base_diameter * Math.sqrt(k)` with no `.mass` override — verified both directly (diameter ratio == `sqrt(k)`) and via reconstructing `PhysicsEntity` instances (mass ratio between two k levels == k, since the constructor derives `mass = density*diameter^2`).
- **Spawn-guard correctness gap proven, not just documented:** a mandatory test builds `movingBall`/`centerBall` as real `PhysicsEntity` instances, steps `Engine.step()` 150 frames, and asserts raw `checkDiscExit` is `true` at frame 0 (spawn) while the guarded predicate (`hasLeftSpawn && checkDiscExit`, latched once `dist < R - 2*r`) stays `false` until the ball has moved inward — then correctly fires again on a later legitimate rim exit, proving the guard doesn't permanently suppress real exits.
- 25 tests across both new files pass (12 suites); full `tests/` directory (bare `node --test`, no path arg — see Issues Encountered) runs 45/45 tests, 18 suites, 0 failures, including the two files added by the concurrently-executing Plan 06-01/06-02.

## Task Commits

Each TDD feature was committed RED then GREEN:

1. **RED: disc geometry tests** - `c216e59` (test) — spawnAngle 30deg-spacing/jitter cases, checkDiscExit boundary-inclusive cases, exitAngle axis cases, criticalAlpha monotonicity + closed-form match, gaussianCdf sanity, calibrateSigma round-trip for 0.3/0.5/0.7 targets; confirmed failing on missing module.
2. **GREEN: disc geometry implementation** - `4e8226e` (feat) — all 7 exports; 17/17 tests pass on first implementation (no debugging iteration needed).
3. **RED: seeded disc-trial generator tests** - `8ba07b1` (test) — determinism, seed-divergence, 12-spawn-index coverage, mass_ratio_k membership, mass-ratio-SIZE trap (diameter ratio + no-mass-field + PhysicsEntity reconstruction), rim spawn position, and the mandatory Engine.step()-driven spawn-guard test; confirmed failing on missing module.
4. **GREEN: seeded disc-trial generator implementation** - `04f420f` (feat) — `generateDiscTrials`; 8/8 tests pass on first implementation (no debugging iteration needed).

No REFACTOR commits were needed for either feature — GREEN implementations were already minimal and clean.

## Files Created/Modified

- `jspsych/src/utils/disc-geometry.js` - Pure disc-arena geometry (spawn angle, circle-exit test, exit angle, impact-parameter threshold, Gaussian CDF, analytic sigma calibration)
- `jspsych/src/utils/disc-trial-generator.js` - Seeded runtime disc-trial generation (`generateDiscTrials`), consuming disc-geometry.js
- `tests/disc-geometry.test.mjs` - node:test suite (17 tests, 6 suites)
- `tests/disc-trial-generator.test.mjs` - node:test suite (8 tests, 6 suites), including the mandatory spawn-guard regression case

## Decisions Made

- Bisection (not closed-form inverse-CDF) for `calibrateSigma` — `collisionProb` is monotonically decreasing in sigma, so bisection over `[1e-4, 10]` converges to `1e-4` tolerance in well under 200 iterations and avoids needing an explicit Gaussian-quantile-function implementation.
- Shuffled-cycle (Fisher-Yates per block, seeded) rather than pure independent-random draws for both `spawn_index` and `mass_ratio_k` — guarantees deterministic full coverage every `numSpawnPositions`/`mass_ratio_levels.length` trials respectively, while remaining rng-driven and reproducible from the seed. This satisfies the plan's "cycled/shuffled via rng" wording and makes the coverage tests non-flaky by construction rather than by probability.
- `alphaThreshold` computed from the BASE center-ball diameter (not per-k) for the sigma calibration — explicitly noted in the plan as an MVP-acceptable simplification; a per-k threshold is a documented possible future refinement, not implemented here.
- Spawn-guard logic is deliberately NOT baked into `checkDiscExit` itself — it stays a pure geometric test per the plan's explicit instruction; the guard pattern (`hasLeftSpawn && checkDiscExit`) is demonstrated inline in the test and is the pattern Plan 04's OCCLUDED-phase loop must replicate.

## Deviations from Plan

None — plan executed exactly as written. Both features followed the plan's specified formulas and coordinate conventions verbatim; no bugs, missing functionality, or blockers were encountered. Both GREEN implementations passed all tests on the first attempt (no debugging iteration required).

## Issues Encountered

**Environment quirk (not a plan issue, previously observed by the concurrently-executing Plan 06-02):** on this Node v22.14.0/Windows environment, invoking the test runner with an explicit directory argument (`node --test tests/`, `node --test tests`, or `node --test ./tests/`) fails with `MODULE_NOT_FOUND` — Node treats the bare directory argument as a CommonJS module specifier to `require()` rather than a test-discovery root. Confirmed this is unrelated to this plan's files: removing both new test files and re-running `node --test tests/` reproduces the identical failure against the pre-existing `tests/` contents alone. Two working alternatives were used to verify the plan's tests instead: (1) `node --test tests/disc-geometry.test.mjs tests/disc-trial-generator.test.mjs` — 25/25 tests, 12 suites, 0 failures; (2) bare `node --test` (no path argument) — correctly auto-discovers and runs all files under `tests/`, confirmed at 45/45 tests, 18 suites, 0 failures across the full directory (including files from the concurrently-executing Plan 06-01/06-02). The plan's literal verification command (`node --test tests/`) does not execute as written on this environment; `node --test` (bare) or an explicit file list does.

**Concurrent execution observed:** git history shows Plan 06-01 (`e939dda`, `9cee21f`) and Plan 06-02 (`0c94418`, `e2873d2`, `0078879`, `700c6af`) commits interleaved with this plan's commits — all `wave: 1`, `depends_on: []`, executing in parallel per the phase's wave scheduling. No file conflicts occurred: this plan's files (`disc-geometry.js`, `disc-trial-generator.js` and their tests) are disjoint from 06-01's (`config.js`, `demographics.json`) and 06-02's (`dva.js`, `angular.js` and their tests).

## User Setup Required

None - no external service configuration required.

## Next Phase Readiness

- `disc-geometry.js` and `disc-trial-generator.js` are ready to be consumed by Plan 04 (the `physics-trial.js` disc-arena OCCLUDED-phase state machine): `generateDiscTrials` supplies deterministic per-trial `entity_config` + response ground-truth (`spawn_index`, `spawn_jitter`, `relative_angle_alpha`, `mass_ratio_k`); `checkDiscExit`/`exitAngle` are ready for the per-frame animation-loop exit check (WITH the spawn-guard pattern this plan's mandatory test demonstrated — Plan 04 must replicate the `hasLeftSpawn` latch, not poll `checkDiscExit` raw from frame 0).
- No blockers. One minor environment note carried forward (also flagged by Plan 06-02): the phase's stated verification command (`node --test tests/`) does not execute as written on this Windows/Node v22.14.0 setup — recommend `node --test` (bare) or an explicit file list for CI/local verification going forward.

---
*Phase: 06-radial-arena-config*
*Completed: 2026-07-09*
