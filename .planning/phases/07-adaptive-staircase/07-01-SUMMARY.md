---
phase: 07-adaptive-staircase
plan: 01
subsystem: testing
tags: [staircase, psychophysics, tdd, jspsych, angular-math]

# Dependency graph
requires:
  - phase: 06-radial-arena-config
    provides: jspsych/src/utils/angular.js (wrapAngle/angularError/angleLerp wrap-safe circular math) and its Node-testable pure-utility convention
provides:
  - jspsych/src/utils/staircase.js (initStaircase, stepStaircase, pseBracket, susceptibility, isConverged)
  - tests/staircase.test.mjs (18 passing cases incl. non-mutation and wrap-boundary susceptibility)
affects: [07-adaptive-staircase remaining plans (discrimination trial generator/reference rendering, physics-trial/experiment wiring, verification) will import and drive this reducer]

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "Pure config-injectable reducer convention (mirrors dva.js/angular.js/disc-geometry.js): zero CONFIG import, every tuning value a function argument"
    - "Wrap-safe ratio math: susceptibility computes both numerator and denominator via the same signed wrapAngle(a-b) idiom so the ratio is correct regardless of which side of the +/-180deg boundary PA/PV/PSE fall on"

key-files:
  created:
    - jspsych/src/utils/staircase.js
    - tests/staircase.test.mjs
  modified: []

key-decisions:
  - "susceptibility() takes degrees at its API boundary (pseDeg/paDeg/pvDeg) matching the *_deg config convention, converting to radians only internally for the wrap-safe atan2 idiom"
  - "signedDeltaRad(a,b) implemented as wrapAngle(radA - radB) rather than importing a new signed-diff export from angular.js -- wrapAngle's existing atan2(sin,cos) idiom already produces the correct wrapped signed difference when fed a raw difference"

patterns-established:
  - "Reversal is recorded as the PRE-step offset (state.offsetDeg before the new step is applied), matching the prototype's respond() ordering exactly"

# Metrics
duration: ~9min
completed: 2026-07-14
---

# Phase 7 Plan 01: Pure 1-up/1-down Staircase Reducer Summary

**Ported the disc-staircase-demo.html prototype's `respond()`/`pseEstimate()` into a pure, non-mutating `jspsych/src/utils/staircase.js` (initStaircase/stepStaircase/pseBracket/isConverged/susceptibility), built RED-then-GREEN with 18 Node tests including a wrap-safe susceptibility boundary case.**

## Performance

- **Duration:** ~9 min
- **Started:** 2026-07-14T00:56:00+02:00 (approx)
- **Completed:** 2026-07-14T01:05:41+02:00
- **Tasks:** 2/2 (RED test, GREEN implementation)
- **Files modified:** 2 (both created)

## Accomplishments
- `stepStaircase` is a verified non-mutating reducer: same inputs -> same new state, original state object provably untouched (asserted via deep-equal snapshot)
- Reversal rule ported exactly from the prototype: `'ccw'` steps the offset up (+dir), `'cw'` steps it down (-dir), a direction flip halves the step (floored at `minStepDeg`) and records the **pre-step** offset as the reversal
- `pseBracket(reversals, k=6)` returns the mean of the last k reversals, null with <2 reversals -- verified against an 8-reversal sequence to confirm it truly takes the *last* 6, not the first
- `susceptibility(pseDeg, paDeg, pvDeg)` is wrap-safe: explicitly tested at pa=170deg/pv=-170deg (short way through +/-180deg) with pse=180deg landing at ~0.5, not a large naive-wrapped value; returns `NaN` when `pv === pa`
- Zero CONFIG import, zero jsPsych/browser globals -- the only import is `./angular.js` (`wrapAngle`), matching the toolbox mandate and the Phase 6 `dva.js`/`angular.js`/`disc-geometry.js` convention
- `node --test tests/staircase.test.mjs` -> 18/18 pass; `node --check jspsych/src/utils/staircase.js` passes

## Task Commits

Each task was committed atomically:

1. **Task 1: RED -- failing tests for the staircase reducer** - `cbdf2ed` (test)
2. **Task 2: GREEN -- implement staircase.js to pass** - `eaec26f` (feat)

**Plan metadata:** (this commit, docs: complete plan)

## Files Created/Modified
- `tests/staircase.test.mjs` - 18 node:test cases: initStaircase shape/non-mutation, stepStaircase direction/reversal/step-floor semantics, pseBracket window logic, isConverged, susceptibility incl. the wrap-boundary case
- `jspsych/src/utils/staircase.js` - `initStaircase`, `stepStaircase`, `pseBracket`, `isConverged`, `susceptibility` -- pure functions, only import is `angular.js`

## Decisions Made
- `susceptibility`'s degree-in/radian-internal boundary keeps the module's public API consistent with the rest of the `*_deg` config surface while still reusing `angular.js`'s radian-based wrap-safe primitives internally.
- Reused `wrapAngle` directly (rather than adding a new signed-difference export to `angular.js`) since `wrapAngle(a - b)` already computes the correct wrapped signed difference -- no change to `angular.js` was needed, keeping that module's public surface exactly as Phase 6 left it.

## Deviations from Plan

None in the module or test content -- plan executed exactly as written. One process-level git-hygiene event encountered and self-resolved by a concurrently-running peer plan (not a Rule 1-4 code deviation; no code was affected).

### Git-hygiene: concurrent-execution race briefly swept this plan's RED test into a peer plan's commit

- **Found during:** Task 1 (RED commit)
- **Issue:** A separate concurrently-running agent, executing Plan 07-02 (`CONFIG.STAIRCASE`/`CONFIG.DISC` additions) in the same shared working tree, ran a commit while `tests/staircase.test.mjs` was staged in the shared git index from my Task 1 work. Its commit (`32d9ca6`, later rewritten) briefly contained both `jspsych/src/config.js` and my `tests/staircase.test.mjs` (227 insertions across 2 files). This is the same class of race documented in `06-04-SUMMARY.md`/`06-05-SUMMARY.md` (Phase 6) and independently corrected on the 07-02 side (see `07-02-SUMMARY.md` Deviations section).
- **Fix:** No action was required on this plan's side -- the 07-02 agent self-corrected via `git reset --soft` + selective unstage, restoring `tests/staircase.test.mjs` to untracked working-tree state with content fully intact (verified via `diff` against the pre-race file -- byte-identical) before I staged and committed it as this plan's own RED commit (`cbdf2ed`).
- **Files affected:** None of this plan's file content was altered or lost; verified via diff before committing.
- **Committed in:** `cbdf2ed` (RED), `eaec26f` (GREEN) -- both contain exactly the files this plan owns.

---

**Total deviations:** 1 git-hygiene event, self-resolved by the peer plan (no Rule 1-4 code deviations)
**Impact on plan:** None on delivered content. Both commits verified via `git status --short` to contain only this plan's files before committing.

## Issues Encountered
Same concurrent-execution git race noted above under Deviations -- resolved on the peer (07-02) side before this plan's commits were made; confirmed via content diff that no code was lost or altered. Both `tests/staircase.test.mjs` and `jspsych/src/utils/staircase.js` were staged and verified individually (`git status --short`) immediately before each commit to guard against a repeat.

## User Setup Required
None - no external service configuration required.

## Next Phase Readiness
- `jspsych/src/utils/staircase.js`'s five exports (`initStaircase`, `stepStaircase`, `pseBracket`, `susceptibility`, `isConverged`) are stable and ready for Plan 03+ (discrimination trial generator, reference-marker rendering, physics-trial/experiment wiring) to drive per-condition staircases keyed by `CONFIG.STAIRCASE.condition_axes`.
- `CONFIG.STAIRCASE.step_deg`/`min_step_deg`/`pse_reversals`/`max_reversals` (landed in Plan 02, `fd76cf4`) map directly onto this reducer's function arguments -- no further glue needed between config and reducer.
- Confirmed concurrent Phase 7 plan execution is active in this repo (Plan 07-02 was mid-flight during this execution) -- future executors in this phase should expect the same shared-index git race and verify `git status --short` shows only their own files staged immediately before each commit.
- Full `tests/` suite (explicit file list, per the documented Node v22/Windows test-runner directory-arg quirk) includes this new file and is green.

---
*Phase: 07-adaptive-staircase*
*Completed: 2026-07-14*
