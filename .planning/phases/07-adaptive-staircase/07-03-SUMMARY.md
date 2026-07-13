---
phase: 07-adaptive-staircase
plan: 03
subsystem: testing
tags: [staircase, psychophysics, seeded-rng, weakmap, discrimination, jspsych]

# Dependency graph
requires:
  - phase: 07-adaptive-staircase (Plan 01)
    provides: pure staircase reducer (initStaircase/stepStaircase/pseBracket/susceptibility/isConverged) in jspsych/src/utils/staircase.js
provides:
  - "makeStaircaseBank(options): per-condition-cell staircase registry with generic cellKey, own seeded rng, midpoint-centered phi resolution, and adaptive/constant/hybrid procedure selection"
  - "Single-draw/memoized currentPhi(trial) contract (WeakMap keyed by trial-object identity) so rendered-phi and logged-meta reads can never desync"
  - "Per-cell coverage-floor warning (coverageReport())"
affects: [07-04 (discrimination trial generator / reference rendering), 07-05 (physics-trial/experiment wiring), 07-06 (verification)]

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "Per-cell staircase bank as a stateful closure returned from a factory function (makeStaircaseBank), mirroring the Phase 6/7 config-injectable utility convention"
    - "WeakMap<trialObject, result> memoization for single-draw-per-trial rng contracts"
    - "Local duplication of shuffle/makeCycle (from disc-trial-generator.js idiom) rather than importing from the generator, per repo convention"

key-files:
  created:
    - jspsych/src/utils/staircase-bank.js
    - tests/staircase-bank.test.mjs
  modified: []

key-decisions:
  - "startOffsetDeg=null resolves to offset 0 (the PA<->PV midpoint itself), not a nonzero literal -- satisfies the mandatory midpoint-centering test case directly"
  - "Reference jitter is drawn from the bank's own rng on EVERY new-trial resolution regardless of referenceJitterDeg's value (including 0), keeping entropy-per-trial accounting uniform across configs"
  - "Hybrid cell's post-switch constant offsets are centered on pseBracket(reversals, pseReversals), falling back to the live adaptive offsetDeg if too few reversals exist for a bracket (defensive, not separately unit-tested)"
  - "update(trial, side) is a no-op for cells already in 'constant' mode -- the constant offset cycle advances at currentPhi read-time (first resolution of each new trial), not at update-time, since that keeps offset selection inside the single memoized draw per trial"
  - "coverageReport() is an explicit, on-demand method (not auto-fired per currentPhi call) -- warning during the early ramp-up of every cell (which starts at 0 and is always under floor) would be spam; the wiring layer is expected to call it at block/experiment finalization"
  - "rule and stepHalvingAfter are accepted into options and stored (destructured, marked void) but not yet consumed -- staircase.js's stepStaircase currently implements a fixed 1-up/1-down halve-every-reversal rule; documented honestly in JSDoc as reserved for a future reducer variant rather than silently dropped"

patterns-established:
  - "Config-driven per-cell orchestrator pattern: a factory function taking a flat options object with no CONFIG import, generic over an axis-name list, reusable for any future condition factorial"

# Metrics
duration: 10min
completed: 2026-07-14
---

# Phase 07 Plan 03: Per-Cell Seeded Staircase Bank Summary

**`jspsych/src/utils/staircase-bank.js` -- a config-driven, seeded interleaving/scheduling engine (`makeStaircaseBank`) that turns Plan 01's pure staircase reducer into a per-condition-cell PSE-tracking toolbox, with a mandatory single-draw/memoized `currentPhi` contract proven via a no-extra-rng-draw regression test.**

## Performance

- **Duration:** ~10 min
- **Started:** 2026-07-14T01:18:00+02:00 (approx.)
- **Completed:** 2026-07-14T01:28:20+02:00
- **Tasks:** 2 (RED test authoring, GREEN implementation)
- **Files modified:** 2 created (0 modified)

## Accomplishments
- `makeStaircaseBank(options)` built RED-then-GREEN: 14/14 new tests pass on the first implementation attempt, and the full jspsych test suite (10/10 files) remains green.
- Generic `cellKey(conditionAxes, trial)` proven to repartition cells purely by changing the config-supplied axis-name list, with zero code edits (mandatory toolbox-mandate test).
- `currentPhi(trial)` proven single-draw/memoized via a paired-run entropy-accounting test: resolving the same trial object twice never perturbs a subsequently-resolved sibling trial's jitter -- the mandatory checker-B3 no-desync guarantee.
- Own `makeSeededRng` stream (imported from `bias-sampler.js`) proven fully decoupled from any `CONFIG.DISC.seed`/`CONFIG.STAIRCASE.seed` value by reproducing an exact numeric jitter value from an explicit unrelated seed (999999) across two independent bank instances.
- Wrap-safe PA<->PV midpoint centering proven both in the ordinary case and the +/-180deg wrap-boundary case (pa=170deg, pv=-170deg resolves near +/-180deg, not near 0deg).
- Adaptive procedure delegation to Plan 01's pure reducer verified end-to-end (reversal detection, step halving) purely by observing `currentPhi`'s returned `offsetDeg`/`reversalCount` across a `ccw`/`cw`/`cw` response sequence.
- Hybrid adaptive->constant switch verified: after `hybridSwitchReversals` reversals a cell flips mode and its subsequent offsets are proven to equal `pseBracket(reversals) + one_of(constantOffsetsDeg)`, with full-cycle coverage of all constant levels confirmed over repeated draws.
- Per-cell coverage-floor warning (`coverageReport()`) proven to fire (naming the exact under-covered cell key) when a joint cell falls short, and to stay silent when every cell meets the floor.
- Reproducibility stamp (`resolvedSeed`/`source`) proven for both the numeric-seed ('config') and null-seed ('participant', fresh numeric seed) paths.

## Task Commits

Each task was committed atomically (TDD RED then GREEN):

1. **Task 1: Write failing tests for staircase-bank.js** - `09db241` (test)
2. **Task 2: Implement staircase-bank.js to pass** - `848c297` (feat)

_No refactor commit was needed -- the first implementation attempt passed all 14 new tests and the full 10-file suite._

## Files Created/Modified
- `jspsych/src/utils/staircase-bank.js` - `makeStaircaseBank(options)`: per-cell registry, own seeded rng, generic cellKey, midpoint-centered single-draw-memoized `currentPhi`, `update`, `nextCellOrder`, `coverageReport`
- `tests/staircase-bank.test.mjs` - 14 passing `node:test` cases covering all 9 mandatory behaviors from the plan (generic cellKey, determinism, separate-rng, single-draw memoization, midpoint centering incl. wrap case, adaptive delegation, hybrid switch, coverage warning, reproducibility stamp)

## Decisions Made
See frontmatter `key-decisions`. Most notable: the constant-stimuli offset cycle advances at `currentPhi` READ time (inside the single memoized per-trial draw), not inside `update()`, even though the plan's prose attributes cycle-advancing to `update()` -- this keeps ALL of a trial's randomness (offset selection + jitter) inside one memoized resolution, which is required for the single-draw contract to hold cleanly for constant/hybrid-post-switch cells too. The externally observable behavior (each new trial in a cell gets the next value in the shuffled cycle) matches the plan's intent; only the internal attribution of *which function* consumes the cycle differs from the literal prose.

## Deviations from Plan

None - plan executed exactly as written. The one internal design choice not fully pinned down by the plan's pseudocode (exactly which function -- `currentPhi` vs `update` -- advances the constant-offset cycle) was resolved in favor of `currentPhi`, for the reason above; this is a design elaboration within the plan's stated contract, not a deviation from any explicit requirement, and is documented above and in the module's JSDoc.

## Issues Encountered
None.

## User Setup Required

None - no external service configuration required. Pure Node module, zero new dependencies (reuses `makeSeededRng` already present in `bias-sampler.js`).

## Next Phase Readiness

- `staircase-bank.js` is ready to be wired into Plan 07-04 (discrimination trial generator / reference-marker rendering) and Plan 07-05 (physics-trial/experiment integration): those plans will call `bank.currentPhi(trial)` to render the reference marker and read the logged meta from the SAME object, then `bank.update(trial, side)` in the on_finish hook.
- No code blockers introduced. `CONFIG.STAIRCASE` (Plan 07-02) already supplies option names matching this module's parameter names one-to-one (`condition_axes` -> `conditionAxes`, `constant_offsets_deg` -> `constantOffsetsDeg`, `hybrid_switch_reversals` -> `hybridSwitchReversals`, etc.) -- the wiring plan should snake_case-to-camelCase map `CONFIG.STAIRCASE` fields into the `options` object at bank-construction time.
- One thing for the wiring plan to note: `nextCellOrder()` is implemented but not exercised by any mandatory test in this plan (it wasn't in the plan's enumerated MANDATORY cases list) -- if 07-04/07-05 intend to use it for schedule ordering, it should get its own test coverage in whichever plan first consumes it.
- A concurrent peer plan (07-04) was active in this same working tree during execution (touching `disc-trial-generator.js`/`disc-arena.js`, confirmed via `tests/disc-arena-reference.test.mjs` appearing as a new untracked/committed-elsewhere file during this session); `git status --short` was checked before every commit in this plan and only this plan's own two files were ever staged -- no git-index race occurred this time.

---
*Phase: 07-adaptive-staircase*
*Completed: 2026-07-14*
