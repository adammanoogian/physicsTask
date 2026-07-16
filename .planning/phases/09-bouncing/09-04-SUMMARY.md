---
phase: 09-bouncing
plan: 04
subsystem: physics-plugin
tags: [jspsych, physics, canvas, scenario-dispatch, feedback, coordinate-conversion]

# Dependency graph
requires:
  - phase: 09-bouncing
    plan: "01"
    provides: "bounce-physics.js's stepBounceFrame(entities, theta) — called per-frame by the live loop's Bouncing branch"
  - phase: 09-bouncing
    plan: "02"
    provides: "scenario-arena.js's buildBounceEntities/renderBounceFrame/isClickInArena — the delegate consumed at every dispatch site"
  - phase: 09-bouncing
    plan: "03"
    provides: "bounce.js's registry descriptor (delegate) and trial-row contract (occlusion_onset_frame/end_frame, pv_endpoint/pa_endpoint in ENGINE space)"
provides:
  - "physics-trial.js: Bouncing dispatch nested ONE LEVEL INSIDE the rect else-branch (entity build, render, getClickedName, live-step, click-accept, launcher-click-radius) — the first live consumer of registry.js's delegate field"
  - "physics-trial.js: occlusion_onset_frame/end_frame INT plugin parameters, consumed verbatim by the Bouncing ANIMATING->OCCLUDED->PREDICTING live loop"
  - "feedback-trial.js: createScenarioFeedbackTrial(trialIndex, biasOverride, scenarioParams, jsPsychInstance) — scenario-generic free-2D-endpoint feedback builder reusing the existing rect scoring/render path"
  - "Resolved coordinate-space contract: scenario generator pv_endpoint/pa_endpoint are ENGINE [0,1]-space; createScenarioFeedbackTrial converts via the -0.5 offset"
affects: [09-05, phase-10-projectile, phase-11-pendulum]

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "Nested scenario dispatch: `if (delegate != null) { <scenario branch> } else { <existing code, unchanged> }` inserted ONE LEVEL INSIDE each existing rect else-branch, proven logically byte-for-byte via a removed/added trimmed-line-content diff (every removed line reappears verbatim among added lines except the two genuine content changes: the updated dispatch comment and a Rule-1 bug fix)"
    - "Three-phase live loop (ANIMATING -> OCCLUDED -> PREDICTING) driven by generator-supplied frame-index fields (trial.occlusion_onset_frame/end_frame), mirroring disc mode's phase machine rather than rect Michotte's single-phase stop"
    - "Scenario-generic feedback builder (createScenarioFeedbackTrial) mirrors createFeedbackTrial's eager/lazy closure shape but keys eager PV/PA off a single scenarioParams object (createDiscFeedbackTrial's discParams convention) rather than a full per-trial array"

key-files:
  created:
    - tests/bounce-feedback.test.mjs
  modified:
    - jspsych/src/plugins/physics-trial.js
    - jspsych/src/plugins/feedback-trial.js

key-decisions:
  - "Bouncing's live-step frame counter (bounceFrameCount) is a separate state variable from Michotte's liveFrameCount, so the two phase machines never interfere"
  - "trueEndpointX/Y for Bouncing are captured AT bounceFrameCount===trial.end_frame (never at occlusion onset), matching the generator's pv_endpoint by construction (both run the identical stepBounceFrame sequence)"
  - "LIVE_MAX_FRAMES (120) is kept as an outer safety cap only for Bouncing, not the authoritative window — real CONFIG.SCENARIOS.bounce max_frames is 90, so end_frame is always < 120 in practice; the cap only guards a malformed/missing end_frame"
  - "createScenarioFeedbackTrial converts scenarioParams.pv_endpoint/pa_endpoint from ENGINE [0,1] space to norm [-0.5,0.5] space via the same -0.5 offset physics-trial.js's live loop uses — resolves the open coordinate-space question flagged in 09-03-SUMMARY.md/09-04-PLAN.md's design notes (bounce.js's V.final/G.final are raw engine coords, not norm coords like every other feedback endpoint)"
  - "createScenarioFeedbackTrial's PV/PA are eager (converted) when scenarioParams supplies a numeric pv_endpoint/pa_endpoint, else PV falls back lazily to the previous physics trial's live-captured true_endpoint_x/y (already norm-space, no conversion needed) — mirrors createFeedbackTrial's eager/lazy split"
  - "catch_x/catch_y in createScenarioFeedbackTrial are ALWAYS lazy (never eager) — the click position is genuinely runtime-determined, identical to createFeedbackTrial's convention"

patterns-established:
  - "Registry delegate consumption pattern for physics-trial.js: resolve `const delegate = getScenario(trial.scenario).delegate;` once near trial setup, then gate each of the build/render/hit-test/live-step/click-accept sites on `delegate != null` — ready for Phase 10 (Projectile) to reuse verbatim if it also populates a delegate"
  - "Scenario-generic feedback builder pattern: a NEW exported function per scoring-shape family (xy vs angular), never a modification to the existing rect/disc builders — createScenarioFeedbackTrial is the second data point after createDiscFeedbackTrial confirming this additive convention"

# Metrics
duration: 22min
completed: 2026-07-16
---

# Phase 9 Plan 04: Bouncing Live-Trial + Feedback Wiring Summary

**Bouncing wired into physics-trial.js's rect else-branch via the registry delegate (three-phase ANIMATING->OCCLUDED->PREDICTING live loop, free-2D-click response) and a new createScenarioFeedbackTrial() in feedback-trial.js that converts the generator's engine-space pv_endpoint/pa_endpoint into norm space and reuses the existing rect PV+bias×(PA-PV) scoring path.**

## Performance

- **Duration:** 22 min
- **Started:** 2026-07-16T02:05:00Z (approx)
- **Completed:** 2026-07-16T02:27:00Z (approx)
- **Tasks:** 2
- **Files modified:** 3 (2 modified, 1 created)

## Accomplishments

- `physics-trial.js` resolves `const delegate = getScenario(trial.scenario).delegate;` once, then nests a Bouncing branch `if (delegate != null) { ... } else { <existing code, unchanged> }` ONE LEVEL INSIDE six sites: entity build, `render()`, `getClickedName()`, the live-step `animationLoop` branch, the click-acceptance/endTrial block, and the WAITING->ANIMATING launcher-click hit-test radius. Verified logically byte-for-byte via a trimmed-line diff comparison: every non-blank removed line reappears verbatim among added lines, except the two genuine content changes (the updated dispatch comment, and a Rule 1 bug fix — see Deviations).
- The Bouncing live loop drives ANIMATING -> OCCLUDED -> PREDICTING (mirroring disc mode's three-phase pattern, not rect Michotte's single-phase stop) purely from the generator-supplied `trial.occlusion_onset_frame`/`trial.end_frame` frame-index fields — never a live "am I occluded" flag, per the registry occlusion convention. The ball is hidden at `occlusion_onset_frame`; physics keeps stepping invisibly via `stepBounceFrame` every frame through `end_frame`; `trueEndpointX/Y` are captured AT `end_frame` (the rollout's true final position, matching the generator's `pv_endpoint` since both run the identical `stepBounceFrame` sequence) — never at occlusion onset.
- `occlusion_onset_frame`/`end_frame` added as `INT` plugin parameters (default `null`), placed adjacent to `scenario`/`scenario_theta`.
- Response is a genuine free-2D-click: `getClickedName()` and the click-acceptance block both dispatch to `delegate.isClickInArena(mNormX, mNormY)` instead of the rect `CATCH_ZONE` strip test.
- `feedback-trial.js` gains `createScenarioFeedbackTrial(trialIndex, biasOverride, scenarioParams, jsPsychInstance)` — a NEW, purely additive export reusing `FeedbackTrialPlugin`'s existing rect (xy) scoring/render path (no plugin change needed; confirmed via zero deletions in the file's diff). It resolves the bias-interpolated feedback endpoint (`PV + bias×(PA−PV)`) with the same eager/lazy closure shape as `createFeedbackTrial`, and closes the coordinate-space gap flagged by 09-03's own design notes: `bounce.js`'s `pv_endpoint`/`pa_endpoint` (`V.final`/`G.final`) are raw ENGINE `[0,1]`-space coordinates, not the norm `[-0.5, 0.5]` space every other feedback endpoint uses — this builder converts them via the same `-0.5` offset `physics-trial.js`'s live loop applies to `trueEndpointX/Y`.
- `tests/bounce-feedback.test.mjs` (14 assertions, dynamically importing the real `feedback-trial.js` with minimal `window`/`jsPsych` global stubs — mirroring `tests/disc-arena-reference.test.mjs`'s precedent): bias=0/1/0.5 interpolation with engine->norm conversion verified numerically, PA-missing collapse to PV, `reward_target` selection (replayed verbatim from the plugin's own dispatch formula, mirroring `scenario-wiring.test.mjs`'s replay-not-import approach for the parts that ARE browser-only), lazy fallback to the previous physics trial's row, and basic node shape.

## Task Commits

Each task was committed atomically:

1. **Task 1: Nest Bouncing dispatch inside physics-trial.js rect else-branch** - `387a470` (feat)
2. **Task 2: createScenarioFeedbackTrial in feedback-trial.js** - `7af9ec6` (feat)

**Plan metadata:** (this commit, pending)

## Files Created/Modified

- `jspsych/src/plugins/physics-trial.js` - Bouncing scenario dispatch nested inside the rect else-branch (build/render/hit-test/live-step/click-accept + launcher-click radius); `occlusion_onset_frame`/`end_frame` INT params added
- `jspsych/src/plugins/feedback-trial.js` - `createScenarioFeedbackTrial` export added (purely additive)
- `tests/bounce-feedback.test.mjs` - 14 assertions covering bias interpolation, coordinate conversion, PA-missing fallback, reward_target dispatch, lazy fallback, and node shape

## Decisions Made

- `bounceFrameCount` is a dedicated state variable, kept separate from Michotte's `liveFrameCount`, so the two phase machines can never cross-contaminate frame counts.
- `LIVE_MAX_FRAMES` (120, the existing rect constant) is reused as Bouncing's outer safety cap rather than introducing a new constant — real `CONFIG.SCENARIOS.bounce.max_frames` is 90, so `end_frame` is always well under 120 in practice; the cap exists only to guard a malformed/missing `end_frame`, never to fire in normal operation.
- `createScenarioFeedbackTrial` converts `scenarioParams.pv_endpoint`/`pa_endpoint` from engine space to norm space at resolution time (both eager values), while the lazy fallback path (`true_endpoint_x/y`, read from the previous physics trial's live-captured data) needs no conversion since `physics-trial.js`'s live loop already applies the `-0.5` offset before writing that column.
- `catch_x`/`catch_y` in `createScenarioFeedbackTrial` are always lazy functions (never eager), matching `createFeedbackTrial`'s existing convention — the click position is genuinely unknown until runtime.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] WAITING->ANIMATING launcher-click hit-test used the wrong radius for Bouncing**

- **Found during:** Task 1, while nesting the four explicitly-listed dispatch sites — discovered a fifth, closely-related site (the click-to-launch hit-test) that also needed a Bouncing-aware radius.
- **Issue:** The existing `launcherRadius = trial.arena_mode === 'disc' ? liveEntities[0].radius : radiusA;` ternary would use `radiusA` (`trial.cue_size_a / 2`, defaulting to `CONFIG.CUE_SIZE_A = 0.125`) for Bouncing trials too, since `trial.arena_mode` stays `'rect'`. Bouncing's ball has no relationship to `cue_size_a` — its real diameter is `entity_config.ball.diameter` (0.08 by default), so the click-to-launch hit-test would use a mismatched, oversized radius, breaking the `'click'` start mode for Bouncing.
- **Fix:** Extended the existing disc-mode radius-selection precedent: `const launcherRadius = (trial.arena_mode === 'disc' || delegate != null) ? liveEntities[0].radius : radiusA;` — Bouncing now correctly hit-tests against its own ball's live radius, mirroring how disc mode already handles the same "no `cue_size_a`" problem.
- **Files modified:** `jspsych/src/plugins/physics-trial.js` (part of Task 1's commit, no separate commit).
- **Verification:** `node --check` passes; `tests/scenario-regression.test.mjs` and `tests/scenario-wiring.test.mjs` both green (unaffected — this line is unreachable for `michotte`/`disc_launch` since `delegate` is `null` for both, and the existing `trial.arena_mode === 'disc'` branch is preserved verbatim as the first ternary condition).
- **Committed in:** `387a470` (Task 1's commit).

**2. [Rule 2 - Missing Critical] Coordinate-space conversion for scenario generator endpoints**

- **Found during:** Task 2, while resolving `createScenarioFeedbackTrial`'s PV/PA endpoint sourcing — this was explicitly flagged as an open item in `09-03-SUMMARY.md`'s "Next Phase Readiness" and `09-04-PLAN.md`'s own design notes ("not yet confirmed against `createScenarioFeedbackTrial`'s exact parameter names").
- **Issue:** `bounce.js`'s `generate()` emits `pv_endpoint`/`pa_endpoint` as `{x, y}` pairs taken directly from `simulateBounceTrial`'s `final: {x: ball.x, y: ball.y}` — these are raw ENGINE `[0,1]`-space coordinates (the same space `PhysicsEntity.x/y` live in). Every other feedback endpoint in the codebase (`catch_x/y`, `true_endpoint_x/y`, `feedback_endpoint_x/y`) is expressed in norm/height-unit `[-0.5, 0.5]` space (screen-centered). Feeding raw engine-space coordinates into `FeedbackTrialPlugin`'s existing rect render/scoring path unconverted would have placed the ghost ball and error line roughly a half-screen-width off from the participant's actual click, and silently corrupted every distance-based score.
- **Fix:** `createScenarioFeedbackTrial` applies the identical `-0.5` conversion `physics-trial.js`'s live loop already uses for every other live-mode entity position (`liveEntities[0].x - 0.5`) to `scenarioParams.pv_endpoint`/`pa_endpoint` before handing them to the plugin. The lazy fallback path (reading `true_endpoint_x/y` from the previous physics trial's data) needs no conversion, since that column is already norm-space by the time it's written.
- **Files modified:** `jspsych/src/plugins/feedback-trial.js` (part of Task 2's commit).
- **Verification:** `tests/bounce-feedback.test.mjs`'s "engine-space -> norm-space conversion" describe block asserts the exact converted values for bias=0/0.5/1 against hand-computed engine-space inputs (e.g. engine `(0.7, 0.6)` -> norm `(0.2, 0.1)`).
- **Committed in:** `7af9ec6` (Task 2's commit).

---

**Total deviations:** 2 auto-fixed (1 bug, 1 missing-critical-functionality).
**Impact on plan:** Both fixes were necessary for correctness — deviation 1 prevents a broken click-to-launch interaction for Bouncing trials under the `'click'` start mode; deviation 2 prevents silently corrupted feedback endpoints/scores. Both were explicitly anticipated as open items by prior plans (09-03-SUMMARY.md flagged the coordinate-space question directly), so neither is scope creep — they are the resolution of already-identified open items.

## Issues Encountered

None beyond the deviations above.

## User Setup Required

None - no external service configuration required.

## Next Phase Readiness

- `physics-trial.js` and `feedback-trial.js` are both ready for 09-05 (experiment.js/timeline wiring + verification) — the plugin now fully supports a live Bouncing trial end-to-end (build, animate, occlude, respond, score) once `experiment.js` constructs trial nodes with `scenario: 'bounce'`, `scenario_theta`, `entity_config`, `occlusion_onset_frame`, `end_frame` from `bounce.js`'s `generate()` output, and calls `createScenarioFeedbackTrial` with each trial's row as `scenarioParams`.
- The registry `delegate` consumption pattern in `physics-trial.js` (resolve once, gate six sites on `delegate != null`) is designed for Phase 10 (Projectile) to reuse verbatim if it also populates a non-null delegate, per 09-02-SUMMARY.md's stated design intent.
- `createScenarioFeedbackTrial`'s coordinate-space conversion is scoped to `pv_endpoint`/`pa_endpoint` inputs shaped like `bounce.js`'s output (engine `[0,1]` space) — a future scenario generator that emits ALREADY-norm-space endpoints would need this function's `hasEagerPv`/`hasEagerPa` + `toNorm` logic revisited (flagged for whoever wires the next xy-endpoint scenario, likely Phase 10).
- Full suite green 291/291 (277 baseline + 14 new); `tests/scenario-regression.test.mjs` (12/12) and `tests/scenario-wiring.test.mjs` (9/9) both green and unaffected; `jspsych/src/engine/*.js` confirmed zero diff. No blockers for 09-05.

---
*Phase: 09-bouncing*
*Completed: 2026-07-16*
