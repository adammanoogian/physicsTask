---
phase: 07-adaptive-staircase
plan: 06
subsystem: experiment-timeline
tags: [jspsych, disc-arena, staircase, psychophysics, dynamic-parameters, config-driven-toolbox]

# Dependency graph
requires:
  - phase: 07-adaptive-staircase (03)
    provides: makeStaircaseBank per-condition-cell seeded staircase orchestrator
  - phase: 07-adaptive-staircase (05)
    provides: discrimination response path in physics-trial.js (response_mode gate, reference_angle/staircase_meta params, discrimination endTrial schema)
provides:
  - CONFIG.DISC.blocks-driven per-block disc timeline loop (experiment.js)
  - per-discrimination-block staircase-bank wiring (single-draw dynamic reference_angle/staircase_meta + on_finish bank.update)
  - block_index join-key dimension on every disc row (physics_trial, feedback, confidence slider)
  - rim-click accept path gated off during discrimination trials (auto-fix carryover from 07-05)
affects: [07-verification/UAT, any future phase reading CONFIG.DISC.blocks or DISC_DATA_SCHEMA.md]

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "Config-driven per-block timeline builder (buildDiscBlock) replacing a single hardcoded disc-trial loop"
    - "jsPsych dynamic FUNCTION-valued trial parameters (declared FLOAT/OBJECT, not FUNCTION) resolving a runtime staircase bank inside an otherwise-eager timeline"
    - "Pre-resolving a memoized per-trial draw at block-build time to support seeded interleave ordering, while preserving the single-draw contract at actual trial start"

key-files:
  created: []
  modified:
    - jspsych/src/experiment.js
    - jspsych/src/plugins/physics-trial.js
    - jspsych/DISC_DATA_SCHEMA.md

key-decisions:
  - "CONFIG.DISC.blocks ?? [{ mode: CONFIG.DISC.response_mode, trials: CONFIG.DISC.num_trials, feedback: CONFIG.FEEDBACK.enabled }] is the null-default single-block resolution — byte-for-byte the old single continuous block"
  - "previewTrial (a dedicated, stream-independent generateDiscTrials(...)[0] call) replaces the old top-level discTrials[0] as the instruction-loop example trial's source, so the block refactor never orphans the example"
  - "buildDiscBlock's discrimination branch pre-resolves bank.currentPhi(dt) for every trial in blockTrials' seeded generation order (not lazily at jsPsych trial start) — this registers every condition cell with the bank so bank.nextCellOrder() can interleave across them, and fixes the entropy-draw order independent of later display reordering; the dynamic reference_angle/staircase_meta closures re-call the same bank.currentPhi(dt) at actual trial start, which is a pure memoized cache hit (checker B3's single-draw contract holds regardless of when the one draw happens)"
  - "Interleave order is built by grouping pre-resolved trials into per-cell FIFO queues, then popping one trial per bank.nextCellOrder() visit — a full-coverage, seeded cell-visit cycle using the bank's own machinery rather than a second ad hoc rng stream"
  - "createConfidenceSlider(trialIndex, blockIndex = 0) — default keeps the rect call site (createConfidenceSlider(i)) and any other untouched caller working unchanged; both disc call sites (example slider, per-block slider) now pass an explicit block index"
  - "block_index stamped via the existing data:{...} merge pattern (mirrors is_example) on physics_trial/feedback/slider rows, not by widening those plugins' data-construction internals"

patterns-established:
  - "Discrimination-mode timeline construction lives entirely inside buildDiscBlock's mode==='discrimination' branch — fully isolated from the estimation branch, mirroring Phase 6/7's arena_mode/response_mode gating discipline one level up (block level instead of trial level)"

# Metrics
duration: 8min
completed: 2026-07-14
---

# Phase 7 Plan 06: Config-Driven Block Loop + Staircase-Bank Wiring Summary

**Generalized experiment.js's single hardcoded disc-trial loop into a `CONFIG.DISC.blocks`-driven per-block builder, wired a seeded per-condition-cell staircase bank into discrimination blocks via single-draw jsPsych dynamic parameters + `on_finish`, and closed a correctness gap where a stray mouse click could end a discrimination trial through the estimation click path.**

## Performance

- **Duration:** ~8 min
- **Started:** 2026-07-14T01:56:12+02:00 (first task commit)
- **Completed:** 2026-07-14T02:04:04+02:00 (last task commit)
- **Tasks:** 3 planned tasks + 1 carryover auto-fix (folded into Task 3's commit)
- **Files modified:** 3 (`jspsych/src/experiment.js`, `jspsych/src/plugins/physics-trial.js`, `jspsych/DISC_DATA_SCHEMA.md`)

## Accomplishments
- `experiment.js`'s disc-arena section now builds its main timeline from `CONFIG.DISC.blocks` (an ordered list of `{mode, trials, feedback}` descriptors) via a `buildDiscBlock(blockConfig, blockIndex)` function, instead of one hardcoded `generateDiscTrials(...).forEach(...)` loop. The `null` default resolves to exactly the old single continuous estimation block (verified via a focused git diff and a standalone Node smoke check comparing node counts/trial-array content against the pre-refactor call).
- The instruction-loop example trial's source (`discTrials[0]`) is replaced by a dedicated `previewTrial` — a stream-independent `generateDiscTrials(...)[0]` call — so the block refactor doesn't orphan it; verified byte-for-byte equal to the old value in the smoke check.
- Discrimination blocks instantiate one `makeStaircaseBank` (Plan 03) closured over the block, own `CONFIG.STAIRCASE.seed` stream. `reference_angle`/`staircase_meta` are dynamic function params that both resolve via the SAME memoized `bank.currentPhi(dt)` call (single-draw contract, checker B3) — pre-resolved once per trial in seeded generation order to register condition cells for the bank's own `nextCellOrder()` interleave, then reordered into a full-coverage per-cell round-robin display order.
- `on_finish: (data) => bank.update(dt, data.response_side)` advances the just-answered trial's staircase before the next trial's dynamic `reference_angle` function runs.
- Discrimination blocks get NO feedback node (Pitfall 5); the confidence slider still runs on both block types.
- `block_index` now rides along on every disc row — physics_trial, feedback, and confidence slider — via `createConfidenceSlider(trialIndex, blockIndex = 0)`'s extended (backward-compatible) signature and the existing `data:{...}` merge pattern.
- Auto-fix carryover from 07-05: the pre-existing rim-click "accept" block in `physics-trial.js` is now gated on `trial.response_mode !== 'discrimination'`, so a stray mouse click in the response zone during a discrimination trial can no longer end the trial via the estimation click path.
- `DISC_DATA_SCHEMA.md` documents the `(block_index, task_trial)` join key required once more than one block runs, and adds `block_index` to the `post_trial` row schema.

## Task Commits

Each task was committed atomically:

1. **Task 1: Resolve CONFIG.DISC.blocks into a per-block loop; source the example trial safely** - `64b2fc7` (feat)
2. **Task 2: Wire the staircase bank into discrimination blocks (single-draw dynamic params + on_finish)** - `1e9a4a8` (feat)
3. **Task 3: Thread block_index onto the confidence slider + document the schema** (includes the carryover click-gate auto-fix) - `9cd33b6` (feat)

_No plan-metadata commit yet — pending after this SUMMARY/STATE.md update._

## Files Created/Modified
- `jspsych/src/experiment.js` - `CONFIG.DISC.blocks` resolution, `previewTrial`, `buildDiscBlock` (estimation + discrimination branches), staircase-bank instantiation/interleave/on_finish wiring, both disc `createConfidenceSlider` call sites updated to pass `blockIndex`
- `jspsych/src/plugins/physics-trial.js` - `createConfidenceSlider(trialIndex, blockIndex = 0)` signature extension; rim-click accept block gated off during discrimination
- `jspsych/DISC_DATA_SCHEMA.md` - `(block_index, task_trial)` join-key documentation; `block_index` added to the `post_trial` row schema

## Decisions Made
See `key-decisions` in frontmatter above. The single most consequential one: the discrimination branch's `bank.currentPhi(dt)` pre-resolution happens at **block-build time** (in `blockTrials`' seeded generation order), not lazily at each trial's actual jsPsych-dispatched start. This is necessary to know condition-cell membership before computing an interleaved display order (`bank.nextCellOrder()` only knows cells that have already been registered via a `currentPhi` call), and it does not violate the single-draw contract: `currentPhi` is documented as READ-ONLY/idempotent-by-trial-identity, so the dynamic `reference_angle`/`staircase_meta` closures' calls at actual trial start are guaranteed cache hits with zero additional entropy draws.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug, carryover from 07-05] Rim-click accept path not gated for discrimination mode**
- **Found during:** Task 3 (flagged explicitly as a carryover fix in this plan's own instructions, originally surfaced during 07-05's execution)
- **Issue:** The pre-existing rect-schema rim-click "accept" block in `physics-trial.js` was not `response_mode`-gated. A stray mouse click in the response zone during a discrimination trial would end the trial via the estimation click path (setting `predicted_exit_angle`, never `response_side`), producing a malformed discrimination row.
- **Fix:** Added `trial.response_mode !== 'discrimination'` to the existing rim-click acceptance condition. Discrimination trials now end exclusively via the keyboard 2AFC (`onDiscKeydown`); estimation/rect click handling is byte-for-byte unchanged (confirmed via git diff — the only change is the added boolean condition).
- **Files modified:** `jspsych/src/plugins/physics-trial.js`
- **Verification:** `node --check` passes; git diff confirms the estimation/rect click-accept logic body is untouched; full 137-test suite green.
- **Committed in:** `9cd33b6` (Task 3 commit)

---

**Total deviations:** 1 auto-fixed (1 bug/correctness gap, explicitly pre-flagged as a carryover from 07-05)
**Impact on plan:** Necessary correctness fix, scoped exactly as instructed by the carryover note. No scope creep — the fix is a single added boolean condition.

## Issues Encountered
None. All three tasks implemented cleanly on the first pass; the interleave-ordering design (pre-resolving `currentPhi` at block-build time to support `nextCellOrder()`) required some deliberation but resolved without needing to revisit the plan's structure — validated via a standalone Node smoke script exercising the exact scheduling logic (30 trials, 6 condition cells, full coverage confirmed, single-draw/no-desync/no-redraw all asserted) before wiring it into `experiment.js`.

## User Setup Required

None - no external service configuration required.

## Manual Verification Offer

Per the standing constraint, no browser automation was run. Two manual localhost checks are offered (not run):

1. **Default single-block run:** `CONFIG.DISC.blocks: null` (current default) — confirms the existing continuous estimation-block experience (instructions → example trial → main trials → feedback → confidence slider) is visually/functionally unchanged from before this plan.
2. **Two-block run (discrimination-then-estimation):** temporarily set `CONFIG.DISC.blocks = [{ mode: 'discrimination', trials: 8, feedback: false }, { mode: 'estimation', trials: 8, feedback: true }]` in `jspsych/src/config.js` and load `index.html` — confirms the reference tick renders at the go-cue, `ArrowLeft`/`ArrowRight` end discrimination trials with no feedback shown, the block transitions cleanly into the estimation block (feedback resumes), and the confidence slider runs after every trial in both blocks.

Say the word if you'd like me to make this manual check happen (I will not launch a browser unprompted).

## Next Phase Readiness

All 6 plans in Phase 7 (Adaptive Susceptibility Measurement) are now implemented: pure staircase reducer (07-01), config surface (07-02), staircase bank (07-03), reference-tick renderer + N-field generator (07-04), discrimination response path in physics-trial.js (07-05), and this plan's block-loop + staircase-bank timeline wiring (07-06). `CONFIG.DISC.blocks` stays `null` by default so nothing changes until a user opts in. Remaining work is verification/UAT-level, not implementation:
- No plan in this phase adds the participant-facing discrimination instruction screen (W8, explicitly deferred in 07-06-PLAN.md's `<deferred>` section) — needed before any real discrimination-block deployment.
- `CONFIG.DISC.occlusion_ms`/`go_cue_delay_ms` remain untuned placeholders (flagged since Phase 6).
- Phase 6's own last plan (06-06, timeline wiring + UAT) remains outstanding, concurrently with Phase 7's completion.
- A manual/browser UAT pass (offered above, not yet run) is the natural next step to close out Phase 7 end-to-end.

---
*Phase: 07-adaptive-staircase*
*Completed: 2026-07-14*
