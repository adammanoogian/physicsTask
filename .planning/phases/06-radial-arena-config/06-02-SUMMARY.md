---
phase: 06-radial-arena-config
plan: 02
subsystem: utils
tags: [dva, visual-angle, circular-statistics, angular-error, wrap-safe-interpolation, jsPsych]

# Dependency graph
requires: []
provides:
  - "jspsych/src/utils/dva.js — degToSizeNorm/sizeNormToDeg/diagonalInchesToWidthMm (DVA <-> height-unit conversions)"
  - "jspsych/src/utils/angular.js — wrapAngle/angularError/angleLerp (wrap-safe circular angle math)"
affects: [06-04-disc-arena-plugin, 06-05-feedback-angular-scoring, 06-06-experiment-wiring]

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "Pure config-injectable utility functions (no CONFIG import; all physical/screen params passed explicitly), matching the existing coordinates.js convention"
    - "atan2(sin(d), cos(d)) idiom for angle wrapping/circular difference — avoids modulo-based wrap bugs at +/-PI"

key-files:
  created:
    - jspsych/src/utils/dva.js
    - jspsych/src/utils/angular.js
    - tests/dva.test.mjs
    - tests/angular.test.mjs
  modified: []

key-decisions:
  - "degToSizeNorm/sizeNormToDeg are pure functions taking viewingDistanceMm/screenWidthMm/canvasWidthPx/canvasHeightPx as explicit params — no CONFIG coupling, consistent with coordinates.js"
  - "diagonalInchesToWidthMm added to dva.js (not a separate module) since it directly feeds DVA sizing from the Plan 06 survey field"
  - "angleLerp computes the wrapped shortest signed difference (atan2(sin(pa-pv), cos(pa-pv))) BEFORE interpolating, then re-wraps — required to avoid the +/-180deg wraparound bug that a naive port of the Phase 5 PV+bias*(PA-PV) formula would introduce"

patterns-established:
  - "Wrap-safe circular math lives in angular.js as three composable primitives (wrapAngle, angularError, angleLerp) rather than one monolithic function — angularError and angleLerp both build on the same atan2(sin,cos) wrapping idiom"

# Metrics
duration: ~7min
completed: 2026-07-09
---

# Phase 6 Plan 02: Pure Math Utilities (DVA + Wrap-Safe Angular) Summary

**Two dependency-free utility modules — degToSizeNorm/sizeNormToDeg/diagonalInchesToWidthMm for DVA sizing, and wrapAngle/angularError/angleLerp for wrap-safe circular math — both fully covered by Node `node:test` suites including the mandatory +/-180deg wraparound regression case.**

## Performance

- **Duration:** ~7 min
- **Completed:** 2026-07-09
- **Tasks:** 2 features (TDD RED/GREEN cycles)
- **Files modified:** 4 (all new)

## Accomplishments

- `jspsych/src/utils/dva.js`: `degToSizeNorm`/`sizeNormToDeg` implement the exact formula chain (sizeMm -> pxPerMm -> sizePx -> sizeNorm) verified to round-trip for dva in {1, 5, 14.5}; `diagonalInchesToWidthMm` splits a self-reported diagonal into physical width using the canvas aspect ratio, feeding Plan 06's survey-driven DVA sizing.
- `jspsych/src/utils/angular.js`: `wrapAngle` (atan2(sin,cos) idiom), `angularError` (von-Mises-style circular error magnitude in [0, PI]), and `angleLerp` (wrap-safe twin of the Phase 5 `PV + bias*(PA-PV)` bias formula) — all three verified against an explicit wrap-boundary test case (170deg vs -170deg) proving the short-way (20deg) result rather than the naive unwrapped (340deg) one.
- Both test files run green together and alongside the rest of `tests/` (confirmed via `node --test tests/dva.test.mjs tests/angular.test.mjs`: 6 suites, 20 tests, 0 failures).

## Task Commits

Each TDD feature was committed RED then GREEN:

1. **RED: DVA conversion tests** - `0c94418` (test) — round-trip, formula-chain, viewing-distance-monotonicity, and diagonal-to-width cases; confirmed failing on missing module.
2. **GREEN: DVA conversion implementation** - `e2873d2` (feat) — `degToSizeNorm`, `sizeNormToDeg`, `diagonalInchesToWidthMm`; all 7 tests pass.
3. **RED: wrap-safe angular math tests** - `0078879` (test) — wrapAngle boundary cases, angularError including the mandatory 170/-170deg wrap case, angleLerp bias=0/1 endpoints + wrap-boundary short-way case + idempotence; confirmed failing on missing module.
4. **GREEN: wrap-safe angular math implementation** - `700c6af` (feat) — `wrapAngle`, `angularError`, `angleLerp`; all 13 tests pass.

No REFACTOR commits were needed for either feature — GREEN implementations were already minimal and clean.

## Files Created/Modified

- `jspsych/src/utils/dva.js` - DVA <-> height-unit conversions (`degToSizeNorm`, `sizeNormToDeg`, `diagonalInchesToWidthMm`)
- `jspsych/src/utils/angular.js` - Wrap-safe circular angle math (`wrapAngle`, `angularError`, `angleLerp`)
- `tests/dva.test.mjs` - node:test suite for DVA conversion (7 tests, 3 suites)
- `tests/angular.test.mjs` - node:test suite for wrap-safe angular math (13 tests, 3 suites), including the mandatory wrap-boundary regression case

## Decisions Made

- Kept `diagonalInchesToWidthMm` in `dva.js` rather than a separate module — it is conceptually part of the DVA-sizing pipeline (screen self-report -> physical width -> DVA size), not a general-purpose geometry helper.
- Used the `atan2(sin(d), cos(d))` idiom (not modulo arithmetic) for all wrapping/difference operations in `angular.js`, per the research doc's explicit recommendation — this is the standard circular-statistics-robust idiom and avoids sign bugs exactly at +/-PI.
- `angleLerp`'s wrap-boundary test asserts the result is close to +/-PI AND explicitly asserts it is NOT close to 0deg — guards against the specific bug shape (naive `pv + bias*(pa-pv)` linear interpolation) the research flagged as the most likely copy-paste error from the Phase 5 xy formula.

## Deviations from Plan

None — plan executed exactly as written. Both features followed the plan's specified formulas verbatim; no bugs, missing functionality, or blockers were encountered.

## Issues Encountered

**Environment quirk (not a plan issue):** on this Node v22.14.0/Windows environment, invoking the test runner with an explicit directory argument (`node --test tests/`, `node --test tests`, or `node --test ./tests/`) fails with `MODULE_NOT_FOUND` — Node appears to treat the bare directory argument as a CommonJS module specifier to `require()` rather than a test-discovery root in this setup. Plain `node --test` (no path argument) correctly auto-discovers and runs all files under `tests/` matching the default test-file patterns (confirmed: 12 suites / 37 tests across all 4 current test files in `tests/`, including this plan's `dva.test.mjs`/`angular.test.mjs` and two files from a concurrently-executing Plan 06-03). Explicitly running `node --test tests/dva.test.mjs tests/angular.test.mjs` (this plan's two files by name) passes cleanly: 6 suites, 20 tests, 0 failures. This is worth flagging to the phase orchestrator/CI setup — the plan's literal verification command (`node --test tests/`) does not work as written on this environment; `node --test` (no args) or explicit file lists do.

**Concurrent execution observed:** git history shows Plan 06-01 and Plan 06-03 commits interleaved with this plan's commits (both are `wave: 1`, `depends_on: []`, executing in parallel per the phase's wave scheduling). No file conflicts occurred — 06-02's files (`dva.js`, `angular.js`, `dva.test.mjs`, `angular.test.mjs`) are disjoint from 06-01's (`config.js`, `demographics.json`) and 06-03's (`disc-geometry.js`, `disc-trial-generator.js` and their tests). `.planning/STATE.md` and `.planning/ROADMAP.md` were being concurrently modified by the other plan's execution at the time this summary was written; this plan's STATE.md update was applied as a small targeted edit re-reading the file immediately beforehand to minimize race conditions, rather than a full rewrite.

## User Setup Required

None - no external service configuration required.

## Next Phase Readiness

- `dva.js` and `angular.js` are ready to be consumed by later disc-arena plans: `degToSizeNorm` for sizing the disc/moving-ball/center-ball in true visual angle (Plan 06's DVA metadata + arena sizing), and `angularError`/`angleLerp` for the disc-mode feedback scoring and bias-interpolation work (adapting the Phase 5 `PV + bias*(PA-PV)` formula to angular endpoints).
- No blockers. One minor environment note carried forward: the phase's stated verification command (`node --test tests/`) does not execute as written on this Windows/Node v22.14.0 setup — recommend `node --test` (bare) or an explicit file list for CI/local verification going forward.

---
*Phase: 06-radial-arena-config*
*Completed: 2026-07-09*
