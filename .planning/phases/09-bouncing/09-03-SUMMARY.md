---
phase: 09-bouncing
plan: 03
subsystem: physics-scenario-generator
tags: [jspsych, physics, tdd, scenario-generator, paired-rollout, bounce-count-difficulty]

# Dependency graph
requires:
  - phase: 09-bouncing
    plan: "01"
    provides: "bounce-physics.js's simulateBounceTrial(entityConfigBase, theta, opts) — the single parameterized paired-rollout function this generator calls twice per trial"
  - phase: 09-bouncing
    plan: "02"
    provides: "scenario-arena.js's buildBounceEntities/renderBounceFrame/isClickInArena — the delegate this plan's registry descriptor assembles"
  - phase: 08-scenario-abstraction
    provides: "scenarios/registry.js's SCENARIOS/SCENARIO_IDS single-source-of-truth contract and the theta_<key> widening convention this descriptor participates in"
provides:
  - "jspsych/src/scenarios/bounce.js: generate(numTrials, seed, bounceConfig) — the Bouncing paired-rollout (G/V) generator with a controlled bounce-count (0/1/2) difficulty level and BNCE-05 occlusion columns"
  - "bounce registered in scenarios/registry.js (SCENARIOS + SCENARIO_IDS.BOUNCE)"
  - "CONFIG.SCENARIOS.bounce + CONFIG.XDV config surfaces (additive, config.js)"
  - "classifyBounceWindow: kinematics-derived end_frame algorithm for hitting an exact bounce-count target under constant gravity"
affects: [09-04, 09-05, phase-10-projectile]

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "SIMULATE-THEN-CLASSIFY with a kinematics-derived end_frame (not a fixed window): end_frame is placed just past the bounce_count_target-th post-onset bounce (or past onset itself for target 0), computed from the SAME rollout being classified — avoids the structural impossibility of hitting an exact bounce count inside a fixed-length window under constant gravity"
    - "Paired-rollout generator: ONE parameterized simulateBounceTrial() call site invoked twice (neutralTheta -> G, actualTheta -> V) against the SAME entityConfigBase, so the visible pre-occlusion history is identical by construction"

key-files:
  created:
    - jspsych/src/scenarios/bounce.js
    - tests/bounce-scenario.test.mjs
  modified:
    - jspsych/src/scenarios/registry.js
    - jspsych/src/config.js
    - tests/config-scenario.test.mjs

key-decisions:
  - "end_frame is derived per-trial from G's own kinematics (classifyBounceWindow), not a fixed config window — a fixed [occlusion_onset_frame, max_frames] window can almost never land on EXACTLY 0 bounces under constant gravity, since the ball eventually falls to the floor regardless of window length"
  - "OCCLUSION_TAIL_FRAMES (15) is a module-private constant, not a CONFIG.SCENARIOS.bounce knob — it's a kinematics buffer (how much visible motion follows the target-th bounce before cutoff), not a design-level manipulation level"
  - "drawBallStart's first resample attempt (guard===0) uses the config's ball_start verbatim; only subsequent attempts jitter the launch angle via the trial's own rng — keeps the common case (no resample needed) fully config-driven while still giving reject-and-resample real entropy to work with"
  - "CONFIG.SCENARIOS.bounce/CONFIG.XDV are populated via property assignment AFTER the CONFIG object literal (CONFIG.SCENARIOS.bounce = {...}; CONFIG.XDV = {...};) rather than editing the SCENARIOS:{} line in place — guarantees config.js's git diff is insertions-only, satisfying the plan's own additive-only verification"
  - "G is re-simulated a second time at the trial's final derived end_frame (after classifyBounceWindow determines it from a longer maxFrames-budget run) so G.final reflects the ball's position AT end_frame — matching V's semantics — rather than the position at the end of the full search budget"

patterns-established:
  - "Kinematics-derived (not fixed) occlusion window length: end_frame is a function of the trial's own simulated events, computed once and emitted as a plain integer field, never a live per-frame flag (registry occlusion convention)"

# Metrics
duration: 27min
completed: 2026-07-16
---

# Phase 9 Plan 03: Bouncing Paired-Rollout Generator (bounce.js) Summary

**bounce.js generates paired ground-truth/violation rollouts from one parameterized simulateBounceTrial() call site, with bounce count (0/1/2) held to an exact controlled difficulty level via a kinematics-derived end_frame — not a fixed-window resample, which cannot reliably hit a target of 0 bounces under constant gravity.**

## Performance

- **Duration:** 27 min
- **Started:** 2026-07-16T01:20:00Z (approx)
- **Completed:** 2026-07-16T01:46:44Z
- **Tasks:** 3 (1 config task, 1 TDD generator/registry task, 1 headline-test task)
- **Files modified:** 5 (2 created, 3 modified)

## Accomplishments

- `CONFIG.SCENARIOS.bounce` (own seed, theta-level arrays, `bounce_count_levels: [0,1,2]`, base unmultiplied physics params, ball/arena constants, frame-index occlusion config) and `CONFIG.XDV` (global-disabled plausibility-rating surface) landed additively — `git diff` on `config.js` shows insertions only, verified against the pre-plan baseline.
- `jspsych/src/scenarios/bounce.js`: `generate(numTrials, seed, bounceConfig)` calls the SAME `simulateBounceTrial` (09-01) twice per trial — `neutralTheta` for the ground-truth (G) rollout, `actualTheta` for the displayed, physics-violating (V) rollout — against one shared `entityConfigBase` carrying BASE (unmultiplied) `restitution`/`realGravity`. Theta mults are applied in exactly one place (`simulateBounceTrial` itself), never baked into `entity_config`.
- Bounce count (0/1/2) is a genuinely controlled difficulty level: `classifyBounceWindow` derives this trial's `end_frame` directly from G's own kinematics (just past the `bounce_count_target`-th post-onset bounce, or just past the onset frame itself for a target of 0) instead of testing a fixed window — this was necessary because a fixed window almost never lands on exactly 0 bounces under constant gravity (see Deviations). Reject-and-resample (jittered launch angle, guard < 1000, disc `collision_only` precedent) covers cases where the search budget can't satisfy the target.
- BNCE-05 columns: `num_bounces` (G's count, matches `bounce_count_target` exactly in all 24 real-config trials and all 12 test-config trials observed), `occluded_distance` (path-length integral, not chord, over `[occlusion_onset_frame, end_frame]`), `v_num_bounces` (V's count, secondary/may differ). Every trial row carries integer `occlusion_onset_frame`/`end_frame` with `0 < onset < end` — the generator<->plugin occlusion contract 09-04/09-05 will consume verbatim.
- `pv_endpoint`/`pa_endpoint` (V.final/G.final — displayed vs ground-truth, mirroring disc's pv/pa semantics) on every trial row.
- No trial ever produces a `'catch'` collision_flag — `boundary.catch_side` stays `null` structurally (both in `entity_config` and re-forced by `simulateBounceTrial`), and `generate()` throws loudly (expected-vs-actual) if it ever did.
- `bounce` registry descriptor: `arena:'rect'`, `delegate` assembled from 09-02's `scenario-arena.js` exports (`buildBounceEntities`/`renderBounceFrame`/`isClickInArena`), `reject_wall_bounces:false`, `thetaKeys:['restitution_mult','reflection_deg','gravity_mult']`, `neutralTheta:{restitution_mult:1,reflection_deg:0,gravity_mult:1}`. Wired into `registry.js`'s `SCENARIOS`/`SCENARIO_IDS.BOUNCE`.
- BNCE-01 headline: `simulateBounceTrial(entityConfigBase, neutralTheta)` proven `deepStrictEqual` (positions AND velocities, every frame) against an independently-stepped `Engine.step` + `applyReflectionDeg(ball, 0)` rollout — no shared code path with the generator under test. `G === V` exactly when `actualTheta === neutralTheta` (the paired rollout collapses at theta=0). A teeth-check (sub-visual 1e-9 perturbation) proves the `deepStrictEqual` comparison has real detection power.

## Task Commits

Each task was committed atomically (TDD RED -> GREEN for Task 2; Task 3's headline tests were authored together with Task 2's RED commit — see Deviations):

1. **Task 1: CONFIG.SCENARIOS.bounce + CONFIG.XDV blocks (additive)** - `d5580aa` (feat) — also includes a fix to Phase 8's `config-scenario.test.mjs` inert-default assertion (Rule 1, see Deviations)
2. **Task 2 (TDD RED): failing tests for bounce.js generator + registry wiring** - `ae0e8f7` (test) — includes both Task 2's and Task 3's assertions in one file (see Deviations)
3. **Task 2 (TDD GREEN): implement bounce.js + registry.js** - `2efeb76` (feat)

_Note: Task 3's `<verify>` (θ=0 headline + teeth-check, `node --test tests/bounce-scenario.test.mjs` green including those assertions) is satisfied by commit `2efeb76` — the headline tests were written in the same RED commit (`ae0e8f7`) as Task 2's tests and turned green by the same GREEN implementation. No separate Task 3 commit was needed; see Deviations for the rationale._

## Files Created/Modified

- `jspsych/src/scenarios/bounce.js` - `generate()` paired-rollout generator, `classifyBounceWindow`/`countBouncesInWindow`/`occludedPathLength`/`drawBallStart` helpers, module-private `makeRng`/`shuffle` (mulberry32, duplicated verbatim from `disc-trial-generator.js`), the `bounce` registry descriptor
- `jspsych/src/scenarios/registry.js` - `bounce` added to `SCENARIOS` and `SCENARIO_IDS.BOUNCE`
- `jspsych/src/config.js` - `CONFIG.SCENARIOS.bounce` + `CONFIG.XDV` (additive, post-object-literal assignment)
- `tests/bounce-scenario.test.mjs` - 20 assertions: determinism/seed-sensitivity, descriptor shape, registry wiring, BNCE-05 controlled bounce-count/occluded_distance/occlusion-frame contract, no-catch guard, pv/pa endpoints, BNCE-01 theta=0 exact-equality + G===V-at-neutral + teeth-check
- `tests/config-scenario.test.mjs` - updated one assertion to reflect that `CONFIG.SCENARIOS` is no longer permanently empty (Rule 1 fix, see Deviations)

## Decisions Made

- `end_frame` is a per-trial value derived from G's own simulated kinematics (`classifyBounceWindow`), not a fixed `[occlusion_onset_frame, max_frames]` window read straight from config — see Deviations for why the originally-planned fixed-window approach failed empirically.
- `OCCLUSION_TAIL_FRAMES` (15 frames of visible motion after the target-th bounce, or after onset for target 0) is a module-private constant inside `bounce.js`, not exposed via `CONFIG.SCENARIOS.bounce` — it is a kinematics buffer, not a design-level manipulation lever, keeping the config surface to what Task 1 specified.
- `drawBallStart`'s first attempt always uses the config's `ball_start` verbatim (deterministic base case); only resample attempts (guard > 0) jitter the launch angle via the trial's own rng stream, keeping the common (no-resample) path fully explained by config alone.
- `CONFIG.SCENARIOS.bounce`/`CONFIG.XDV` are populated via `CONFIG.SCENARIOS.bounce = {...}`/`CONFIG.XDV = {...}` statements appended AFTER the `export const CONFIG = {...}` object literal, rather than editing the `SCENARIOS: {}` line inside the literal — this was the only way to guarantee `git diff jspsych/src/config.js` shows insertions only (the plan's own literal verification command), since populating a previously-empty nested object in place necessarily rewrites that line.
- G is re-simulated once more at the trial's final `end_frame` (after `classifyBounceWindow` determines it from a separate, longer `maxFrames`-budget run) purely so `G.final` reflects the ball's position AT `end_frame` — this is a deterministic exact-prefix re-run of the same entities/theta, not a re-roll, so it doesn't affect `num_bounces`/`occluded_distance`, which are computed from the classified window either way.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] Fixed-window bounce-count resampling could not converge on a target of 0**

- **Found during:** Task 2 (GREEN implementation) — first `node --test tests/bounce-scenario.test.mjs` run after implementing `bounce.js`'s originally-planned approach (fixed `[occlusion_onset_frame, max_frames]` window, resample by redrawing `entityConfigBase`/ball start until `num_bounces === bounce_count_target`).
- **Issue:** Under the constant downward gravity used by every trial (BASE, unmultiplied — `gravity_mult` is applied only inside `simulateBounceTrial`, and G always uses `neutralTheta`'s `gravity_mult:1`), a ball launched mid-arena reliably reaches a wall (typically the floor) well within any reasonable fixed window length, regardless of the launch angle jitter tried across up to 1000 resample attempts. A diagnostic script (11/12 test trials, 1000-attempt guard) showed every attempt at `bounce_count_target:0` converging to `num_bounces:1` instead — the fixed-window design was structurally unable to satisfy the target-0 case, not merely unlucky.
- **Fix:** Replaced the fixed-window classification with `classifyBounceWindow`, which derives `end_frame` from G's OWN simulated kinematics: for a nonzero target, `end_frame` is placed `OCCLUSION_TAIL_FRAMES` (15) frames past the target-th post-onset bounce; for a target of 0, `end_frame` is placed `OCCLUSION_TAIL_FRAMES` frames past the onset frame itself (i.e., the window closes before any bounce can occur). The classification is then verified post-hoc (re-counting bounces inside the derived window) and the whole attempt is rejected/resampled if an extra bounce landed inside the tail buffer. `occlusion_onset_frame` remains fixed and config-driven (`occlusion_onset_frames`); only `end_frame` varies per trial.
- **Files modified:** `jspsych/src/scenarios/bounce.js` (this was the file being newly authored in this task — no separate "original" version was ever committed; the fix was applied before the GREEN commit, so no additional commit was needed beyond `2efeb76`).
- **Verification:** Re-ran the same diagnostic against both the test file's `BOUNCE_CONFIG` (12 trials, all three targets) and the real `CONFIG.SCENARIOS.bounce` values via `getScenario('bounce')` (24 trials) — every trial's `num_bounces` matched its `bounce_count_target` exactly (0/0/1/1/2/2 all represented, `0 < occlusion_onset_frame < end_frame` held throughout, `max_frames:90` budget was never exhausted). Full `tests/bounce-scenario.test.mjs` green (20/20).
- **Committed in:** `2efeb76` (Task 2's GREEN commit; the fix was integrated before that commit, not as a later correction).

**2. [Rule 1 - Bug] Phase 8's `config-scenario.test.mjs` asserted `CONFIG.SCENARIOS` stays permanently empty**

- **Found during:** Task 1 verification (`node --test tests/config-scenario.test.mjs`) — immediately after adding `CONFIG.SCENARIOS.bounce`.
- **Issue:** Phase 8's test locked `assert.deepEqual(CONFIG.SCENARIOS, {})` as an inert-default guarantee. That assertion encoded a Phase-8-era invariant this plan's own design intentionally supersedes (Task 1 explicitly instructs populating `CONFIG.SCENARIOS.bounce`) — the test was asserting something now factually false by design, not catching a real regression.
- **Fix:** Updated the assertion to lock the new, still-additive/inert shape: `CONFIG.SCENARIOS`'s only key is `'bounce'`, and no other scenario id is present (still nothing else reads it yet).
- **Files modified:** `tests/config-scenario.test.mjs` (1 assertion changed, 8 lines).
- **Verification:** `node --test tests/config-scenario.test.mjs` green (5/5); full suite unaffected.
- **Committed in:** `d5580aa` (Task 1's commit).

---

**Total deviations:** 2 auto-fixed (both Rule 1 — bugs discovered during implementation/verification, not scope changes).
**Impact on plan:** No scope creep. Deviation 1 is a necessary correctness fix to the plan's own bounce-count-difficulty requirement (the plan's `<design_notes>` specified reject-and-resample against a window but did not fully specify how the window itself should be determined; the fixed-window interpretation turned out to be physically unsatisfiable for one of three required target values, so a kinematics-derived window was substituted). Deviation 2 is a one-line test-assertion update reconciling two phases' designs, not a functional change.

## Issues Encountered

Task 3's headline tests (θ=0 exact-equality, G===V-at-neutral, teeth-check) were authored together with Task 2's test set in a single test file, committed as one RED commit (`ae0e8f7`) before `bounce.js` existed. This was a deliberate authoring choice (writing the full, cohesive test file once rather than splitting the same file across two commits with an artificial pause between them) rather than an oversight, but it means Task 3 has no distinct commit of its own — its `<verify>` criteria are satisfied by the same GREEN commit (`2efeb76`) that satisfies Task 2's. All of Task 3's specific assertions (independently-stepped-rollout exact-equality, G===V collapse at neutral theta, teeth-check) are present and passing; nothing from Task 3's scope was skipped.

## User Setup Required

None - no external service configuration required.

## Next Phase Readiness

- `bounce.js`'s `generate(numTrials, seed, bounceConfig)` and the `bounce` registry descriptor are ready for consumption by 09-04 (`physics-trial.js` dispatch wiring — the consumer of both this plan's trial rows and 09-02's arena delegate) and 09-05 (verification / trial-node payload wiring).
- The `occlusion_onset_frame`/`end_frame` integer fields on every trial row are the exact contract 09-04's live loop must honor: hide the ball at `occlusion_onset_frame`, keep stepping invisibly through `end_frame`, matching the BNCE-05 columns computed over that same window here.
- `entity_config` on every trial row carries BASE (unmultiplied) `ball`/`boundary` params exactly as 09-04's `buildBounceEntities` (09-02) expects — `types:'dynamic'`, `catch_side:null` — with theta mults intentionally NOT baked in (09-04 will need `simulateBounceTrial`'s or an equivalent live-stepping contract to apply `restitution_mult`/`gravity_mult` at construction time, mirroring how `simulateBounceTrial` itself does it).
- `pv_endpoint`/`pa_endpoint` are ready for 09-04/09-05's feedback-trial wiring — same x/y-endpoint shape as rect Michotte's `true_endpoint_x/y`, not yet confirmed against `createScenarioFeedbackTrial`'s exact parameter names (flagged in the plan's own design notes as needing confirmation in 09-04).
- Full suite green at 277/277 (257 baseline + 20 new); `tests/scenario-regression.test.mjs` (Phase 8's byte-diff gate) unaffected; `jspsych/src/engine/*.js` confirmed zero diff. No blockers for 09-04/09-05.

---
*Phase: 09-bouncing*
*Completed: 2026-07-16*
