---
phase: 07-adaptive-staircase
plan: 05
subsystem: jspsych-plugin
tags: [jspsych, canvas, disc-arena, staircase, discrimination, 2afc, keyboard-input]

# Dependency graph
requires:
  - phase: 07-adaptive-staircase (07-02)
    provides: CONFIG.STAIRCASE / CONFIG.DISC config surface (response_mode, response_keys, reference, occlusion_trigger, visible_post_collision_frames_levels)
  - phase: 07-adaptive-staircase (07-04)
    provides: generateDiscTrials' visible_post_collision_frames field + disc-arena.js's renderReferenceTick/referenceTickEndpoints
provides:
  - physics-trial.js response_mode==='discrimination' branch, gated one level inside arena_mode==='disc'
  - Frame-counted (post_collision_frames) occlusion trigger, alternative to wall-clock occlusion_ms
  - Go-cue-only reference-tick rendering (renderReferenceTick call site)
  - Scoped keyboard CW/CCW 2AFC capture (attach/detach paired with the mouse listeners)
  - Discrimination endTrial data schema (response_side, reference_angle, correct-vs-PV, full staircase meta, block_index)
  - Updated DISC_DATA_SCHEMA.md documenting the new discrimination-row columns
affects: [07-06 (verification/UAT), any future consumer wiring CONFIG.STAIRCASE's makeStaircaseBank into experiment.js]

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "Gate-one-level-deeper additive discipline: every new statement sits inside response_mode==='discrimination' (or occlusion_trigger==='post_collision_frames'), nested inside the existing arena_mode==='disc' gate — the Phase 7 analogue of Phase 6's rect-diffability discipline"
    - "Extend-not-replace data schema: discrimination columns added via Object.assign(trialData, {...}) AFTER the existing disc row object literal, so the estimation row's construction is provably untouched"

key-files:
  created: []
  modified:
    - jspsych/src/plugins/physics-trial.js
    - jspsych/DISC_DATA_SCHEMA.md

key-decisions:
  - "reference_angle/staircase_meta declared FLOAT/OBJECT (not FUNCTION) in info.parameters so jsPsych evaluates dynamic-parameter functions assigned by experiment.js at trial start, not mid-trial"
  - "N-frame occlusion fallback reads CONFIG.DISC.visible_post_collision_frames_levels[0] (never a magic literal), even though the generator always emits the field in practice"
  - "onDiscKeydown attach/detach strictly scoped to arena_mode==='disc' && response_mode==='discrimination', paired 1:1 with the existing mouse listener attach/detach sites"
  - "Existing estimation-mode rim-click accept block (~798-807) left completely untouched per plan instruction, even though it is not response_mode-gated — a mouse click in the response zone during a discrimination trial would still fire that path; out of scope for this plan"
  - "correct (vs known displayed PV exit) computed via a wrap-safe signed difference (angular.js's wrapAngle idiom) between groundTruthExitAngle and reference_angle — logged for offline meta-d' only, no runtime feedback given"

patterns-established:
  - "Response-mode gate nesting: within arena_mode==='disc', response_mode==='discrimination' is the next gate level for any Phase-7-only behavior — keeps the continuous rim-click estimation path byte-for-byte diffable"

# Metrics
duration: 8min
completed: 2026-07-14
---

# Phase 07 Plan 05: Discrimination Response Path Summary

**Added a fully response_mode-gated 2AFC discrimination path to the disc plugin (frame-counted N occlusion, go-cue reference tick, scoped keyboard capture, raw-choice/RT/correct/staircase-meta data schema) while leaving the continuous rim-click estimation path provably byte-for-byte unchanged.**

## Performance

- **Duration:** 8 min
- **Started:** 2026-07-14T01:36:00+02:00 (approx, plan load)
- **Completed:** 2026-07-14T01:43:19+02:00
- **Tasks:** 3/3
- **Files modified:** 2 (physics-trial.js, DISC_DATA_SCHEMA.md)

## Accomplishments
- `physics-trial.js` info.parameters gained `response_mode`/`reference_angle`/`staircase_meta`/`block_index`, with the FLOAT/OBJECT (not FUNCTION) declaration required for jsPsych's dynamic-parameter evaluation timing
- A `framesSinceCollision` counter drives a new `post_collision_frames` occlusion trigger (the N-condition lever), strictly gated behind `response_mode==='discrimination'`; the existing wall-clock `occlusion_ms` transition is preserved verbatim as the `else` branch
- The reference tick (`disc-arena.js`'s `renderReferenceTick`, built in Plan 04) is drawn only from the go-cue (`PREDICTING && rimGo`), never during motion, so it can't be eye-tracked
- A strictly-scoped `onDiscKeydown` handler reads `CONFIG.STAIRCASE.response_keys.cw`/`.ccw`, is attached/removed only when `arena_mode==='disc' && response_mode==='discrimination'` (paired with the existing mouse listener attach/detach sites), and ends the trial via the existing `endTrial()`/`choice_rt` path unchanged
- The discrimination `endTrial` row extends (never replaces) the disc schema with `response_side`, `reference_angle`, `reference_tick_len`, `reference_jitter`, a wrap-safe `correct` (vs the known displayed PV exit), full staircase-meta ride-along (`staircase_id`, `condition_cell`, `staircase_step`, `reversal_count`, `staircase_converged`, `staircase_method`, `staircase_seed`, `staircase_source`, `pse_bracket_deg`), `visible_post_collision_frames`, `occlusion_onset_frame`, and `block_index`
- `DISC_DATA_SCHEMA.md` documents all new discrimination-row columns

## Task Commits

Each task was committed atomically:

1. **Task 1: Declare Phase 7 plugin params + frame-counted N occlusion trigger** - `5dfa073` (feat)
2. **Task 2: Reference-tick render + keyboard CW/CCW capture (discrimination-gated)** - `ef8d702` (feat)
3. **Task 3: Discrimination endTrial schema (choice, correct-vs-PV, staircase meta, block_index)** - `e83e14e` (feat)

_No plan-metadata commit yet — STATE.md commit follows below._

## Files Created/Modified
- `jspsych/src/plugins/physics-trial.js` - Added response_mode/reference_angle/staircase_meta/block_index params; framesSinceCollision counter + post_collision_frames occlusion trigger; go-cue-only renderReferenceTick call; scoped onDiscKeydown listener; discrimination endTrial schema extension
- `jspsych/DISC_DATA_SCHEMA.md` - New "Discrimination-mode columns" subsection documenting the Phase 7 row extension

## Decisions Made
- reference_angle/staircase_meta declared FLOAT/OBJECT (not FUNCTION) so jsPsych evaluates experiment.js's dynamic-parameter functions at trial start (RESEARCH Pattern 1 caveat)
- N-fallback single-sourced from `CONFIG.DISC.visible_post_collision_frames_levels[0]`, never a magic literal
- `onDiscKeydown` attach/detach strictly paired with the existing mouse-listener sites, gated on both `arena_mode==='disc'` and `response_mode==='discrimination'`
- Left the estimation rim-click accept block completely untouched per the plan's explicit instruction (not response_mode-gated) — flagged below as a residual behavior worth confirming during Plan 06 UAT
- `correct` computed via `wrapAngle(groundTruthExitAngle - reference_angle)` (angular.js), logged for offline meta-d' only — no runtime feedback

## Deviations from Plan

None - plan executed exactly as written. All three tasks matched the plan's action/verify/done specs; no bugs, missing-critical gaps, or blockers were encountered that required Rule 1-3 auto-fixes, and no architectural questions (Rule 4) arose.

## Issues Encountered

None. `node --check` passed after every task; `git diff` review after each task confirmed every new line sat inside a `response_mode === 'discrimination'` (or `post_collision_frames`) gate, with only one pre-existing line touched (the wall-clock occlusion check, which was wrapped into an `else if` with its condition text preserved verbatim — confirmed via `git diff 64bbd06 HEAD` showing exactly one removed line, whose content is unchanged inside the new `else if`). Full 11-file/137-test suite (`node --test tests/*.test.mjs`) ran green after all three commits — no regressions in any prior-phase module.

## User Setup Required

None - no external service configuration required.

## Next Phase Readiness
- The discrimination response path (frame-counted N occlusion, go-cue reference tick, keyboard 2AFC, data schema) exists in `physics-trial.js` but is entirely inert until a trial is actually constructed with `response_mode: 'discrimination'`, `reference_angle`, and `staircase_meta` populated — no runtime consumer wires `makeStaircaseBank` (07-03) or the block-sequencing (`CONFIG.DISC.blocks`) into `experiment.js` yet. That wiring, plus the confidence-slider `block_index` threading, is Plan 06's job per the phase context, alongside the manual browser UAT deferred here.
- One residual behavior worth confirming during Plan 06 UAT: the pre-existing rim-click accept block (`~798-807`) is not `response_mode`-gated, so a mouse click inside the response zone during a discrimination trial would still end the trial via the click path (setting `predicted_exit_angle`) rather than requiring a keyboard press. The plan explicitly instructed leaving this block untouched; whether experiment.js should suppress mouse clicks (or the response-zone visual) during discrimination blocks is an open question for Plan 06 or later.
- No blockers.

---
*Phase: 07-adaptive-staircase*
*Completed: 2026-07-14*
