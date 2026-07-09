---
phase: 06-radial-arena-config
plan: 04
subsystem: physics-trial-plugin
tags: [jspsych, canvas-state-machine, disc-arena, radial-collision, go-cue]

# Dependency graph
requires:
  - phase: 06-radial-arena-config (plan 01)
    provides: CONFIG.ARENA_MODE / CONFIG.DISC config gate and geometry/timing knobs
  - phase: 06-radial-arena-config (plan 03)
    provides: disc-geometry.js (checkDiscExit/exitAngle/spawn-guard contract) and disc-trial-generator.js (entity_config shape)
provides:
  - "disc-arena.js sibling module: buildDiscEntities/renderDisc/clickToExitAngle/isClickInResponseZone"
  - "physics-trial.js arena_mode==='disc' code path: construction, render, click acceptance, and endTrial schema"
  - "OCCLUDED phase + red->green go-cue state machine gating rim-click acceptance"
affects: [06-radial-arena-config plan 06 (timeline wiring + UAT)]

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "Disc-mode logic isolated in a sibling module (disc-arena.js), called only from if (trial.arena_mode === 'disc') branches in physics-trial.js so rect-mode lines stay byte-for-byte unchanged in the else"
    - "Spawn-radius guard (hasLeftSpawn) required before polling checkDiscExit, since the moving ball spawns at dist === arena_radius (already true on frame 0)"

key-files:
  created:
    - jspsych/src/plugins/disc-arena.js
  modified:
    - jspsych/src/plugins/physics-trial.js

key-decisions:
  - "renderDisc/getClickedName read rimGo and discParams via closure rather than adding new render()/getClickedName() call-signature parameters — keeps the shared call sites in animationLoop() untouched for both modes"
  - "Disc mode auto-starts: phase flips WAITING->ANIMATING on the very first animationLoop call (no click-to-launch), matching Long's auto-play paradigm"
  - "PREDICTING transition requires BOTH discExitCaptured AND go_cue_delay_ms elapsed since occlusion — if the ball hasn't exited yet, OCCLUDED is extended rather than firing an uninformed go-cue"
  - "endTrial's disc branch omits PhysicsBlock.thisN/thisTrialN/path_number/mode/true_endpoint_x/y (rect-specific PsychoPy-compat fields) — the disc schema is a clean, purpose-built column set"

patterns-established:
  - "console.error with expected-vs-actual message + this.jsPsych.finishTrial({error}) + return as the defensive-guard pattern for a required-but-missing trial parameter"

# Metrics
duration: 20min
completed: 2026-07-09
---

# Phase 6 Plan 04: Physics-Trial Disc Mode Summary

**Config-gated disc-arena state machine added to physics-trial.js: inward-collide-exit motion, an OCCLUDED red/green go-cue phase, spawn-radius-guarded exit-angle capture from the moving ball, and a rim-click response — all delegated to a new disc-arena.js sibling module so rect mode stays byte-for-byte unchanged.**

## Performance

- **Duration:** ~20 min
- **Started:** 2026-07-09T20:05:00Z (approx)
- **Completed:** 2026-07-09T20:25:00Z
- **Tasks:** 3 (1, 2a, 2b)
- **Files modified:** 2 (1 created, 1 modified)

## Accomplishments

- `disc-arena.js` created: `buildDiscEntities` (movingBall + centerBall, no Boundary, no mass override), `renderDisc` (rim + center ball + moving ball, go-cue color keyed rim), `clickToExitAngle` (atan2), `isClickInResponseZone` (soft near-centre gate)
- `physics-trial.js` extended with a complete `arena_mode === 'disc'` code path: PHASE enum gains `OCCLUDED`; `arena_mode`/`disc_params` parameters added; live-entity construction, `render()`, `getClickedName()`, `animationLoop()`, click acceptance, and `endTrial()` all branch on `trial.arena_mode`
- Disc animation loop auto-starts, steps `Engine.step()` every frame through ANIMATING and OCCLUDED, and only trusts `checkDiscExit` once the moving ball has demonstrably left the spawn radius (`hasLeftSpawn` guard) — verified with a standalone smoke test across 12 generated trials (all 12 captured a valid exit; spawn-guard never fired on frame 1)
- Go-cue: rim starts red (`rim_color_wait`), turns green (`rim_color_go`) and enters PREDICTING only once the exit angle is captured AND `go_cue_delay_ms` has elapsed since occlusion began
- `endTrial()` disc branch emits `predicted_exit_angle`, `ground_truth_exit_angle`, `relative_angle_alpha`, `mass_ratio_k`, `spawn_index`, `spawn_jitter`, `arena_mode:'disc'` — no `circular_error` (feedback-trial.js, Plan 05, is its sole owner) and no `angular.js` import
- Rect mode confirmed byte-for-byte unchanged throughout (diff-reviewed at every juncture: imports, PHASE enum, parameters, construction, render, getClickedName, animationLoop, click acceptance, endTrial — every existing rect statement is additions/wraps only)

## Task Commits

1. **Task 1: Create the disc-arena sibling module** - `dfd7e06` (feat)
2. **Task 2a + Task 2b (consolidated): disc scaffolding + animationLoop/click-acceptance/endTrial** - `f999741` (feat) — see Deviations below for why 2a and 2b landed in one commit instead of two

**Plan metadata:** (this commit)

## Files Created/Modified

- `jspsych/src/plugins/disc-arena.js` - Disc-mode entity construction, rendering, and click-to-angle helpers (no rect/catch-zone concepts)
- `jspsych/src/plugins/physics-trial.js` - `arena_mode`-gated disc code path added at every state-machine juncture; rect paths preserved unchanged in the `else` branches

## Decisions Made

- `renderDisc`/`getClickedName` read `rimGo`/`discParams` via JS closure instead of widening the shared `render()`/`getClickedName()` call signatures — kept the single shared call sites in `animationLoop()` identical for both modes
- Disc mode auto-starts (WAITING flips to ANIMATING on the very first `animationLoop()` invocation) since Long's paradigm has no click-to-launch step
- PREDICTING transition requires both `discExitCaptured` AND `go_cue_delay_ms` elapsed since occlusion — protects against a go-cue firing before the true exit angle is known if `occlusion_ms` is ever tuned very short
- Disc `endTrial()` schema deliberately omits rect-only PsychoPy-compatibility fields (`PhysicsBlock.thisN`, `path_number`, `mode`, `true_endpoint_x/y`) in favor of a clean disc-specific column set

## Deviations from Plan

### Notable — concurrent-execution git race (not a code deviation)

Plan 06-05 was executing concurrently in the same working tree (as flagged in this plan's context). Between my `git add jspsych/src/plugins/physics-trial.js` (staging Task 2a) and my subsequent `git commit`, the 06-05 agent's own commit momentarily swept up my already-staged `physics-trial.js` changes together with its `feedback-trial.js` work (observed under a transient commit hash `8ae631f`, "feat(06-05): add createDiscFeedbackTrial builder..."). My own commit attempt then failed with "nothing to commit" since the content was already committed elsewhere.

- **Resolution (performed by the 06-05 agent, confirmed after the fact):** per 06-05-SUMMARY.md's own deviations section, that agent detected the same race, ran `git reset --soft` and selectively unstaged `physics-trial.js`, then re-committed `feedback-trial.js` alone as `39385b3` — meaning `8ae631f` was superseded/no longer reachable and `physics-trial.js`'s Task 2a content was never actually preserved in a commit at that point (it remained correct in the working tree throughout, since reset --soft/mixed does not touch the working tree).
- **Consequence for this plan:** by the time I proceeded to Task 2b, the working-tree file still had Task 2a's scaffolding intact (verified via `git diff`/`node --check` before starting 2b). I implemented Task 2b directly on top of it. When I ran `git commit -m "..." -- jspsych/src/plugins/physics-trial.js` for Task 2b, this was the first commit to successfully land `physics-trial.js`'s Phase 6 changes since the baseline (`4af84c4`) — so it necessarily contains **both** Task 2a's scaffolding and Task 2b's animationLoop/click-acceptance/endTrial work in a single commit (`f999741`, 212 insertions / 31 deletions), rather than two separate task commits.
- **Verified:** `git show f999741 -- jspsych/src/plugins/physics-trial.js` contains the complete expected diff for both tasks (imports, PHASE enum, `arena_mode`/`disc_params` parameters, disc construction with spawn-radius-guard state, render early-return, getClickedName branch, animationLoop state machine, click acceptance, endTrial schema) — no content was lost, altered, or duplicated. `node --check`, `node tests/validate-engine.js` (ALL PASS), and a standalone Node smoke test (12/12 generated disc trials captured a valid exit; spawn guard never fired on frame 1; angle round-trip exact) all confirm correctness.
- **Impact:** Process/commit-granularity only — Task 2a and 2b's work is correct and complete but landed as one commit instead of two, purely as a side effect of two agents editing the same file concurrently in the same working tree.

### Auto-fixed Issues

None — no Rule 1/2/3 deviations. All disc-mode logic (spawn guard, go-cue gating, ground-truth capture) was built exactly per the plan/RESEARCH contract on the first pass and verified via a standalone Node smoke test (12/12 generated trials produced a captured exit; spawn-guard never fired on the spawn frame; `clickToExitAngle` round-trips the captured exit angle to floating-point precision).

---

**Total deviations:** 0 code deviations; 1 commit-granularity note (documented above) caused by concurrent-agent git contention, with content fully verified correct.
**Impact on plan:** None on functionality or correctness — Task 2a and 2b commits merged into one (`f999741`) rather than staying as two separate commits.

## Issues Encountered

None beyond the git-race note above.

## User Setup Required

None - no external service configuration required.

## Next Phase Readiness

- `physics-trial.js` now supports a fully playable disc trial (inward-collide-exit, occlusion, go-cue, rim-click response, disc-schema `endTrial`) whenever `trial.arena_mode === 'disc'` and a valid `trial.disc_params` object is supplied
- Plan 06 (timeline wiring + UAT) can now build `disc_params` per trial from `generateDiscTrials()` output (Plan 03) plus resolved norm geometry (center, arena_radius, ball diameters — potentially DVA-derived per Plan 02's `dva.js`), pass `arena_mode: 'disc'` on the timeline node, and pair each disc physics trial with `createDiscFeedbackTrial()` (Plan 05) using the same `trial_index`
- No blockers. One thing for Plan 06 to double-check during UAT: the `occlusion_ms`/`go_cue_delay_ms` CONFIG.DISC placeholders (1000ms each) are explicitly un-tuned per RESEARCH — expect the go-cue timing to feel arbitrary until calibrated to Long's values

---
*Phase: 06-radial-arena-config*
*Completed: 2026-07-09*
