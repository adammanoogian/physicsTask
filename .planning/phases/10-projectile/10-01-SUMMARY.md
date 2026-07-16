---
phase: 10-projectile
plan: 01
subsystem: physics-scenario-generator
tags: [jspsych, physics, tdd, scenario-generator, occlusion-gated-drift, paired-rollout, ground-catch]

# Dependency graph
requires:
  - phase: 09-bouncing
    plan: "01"
    provides: "bounce-physics.js's sibling-stepper shape (stepBounceFrame/simulateBounceTrial) — the pattern projectile-physics.js's stepProjectileFrame/simulateProjectileTrial mirrors"
  - phase: 09-bouncing
    plan: "02"
    provides: "scenario-arena.js's buildBounceEntities/renderBounceFrame/isClickInArena — reused UNCHANGED (by reference) as projectile's delegate"
  - phase: 09-bouncing
    plan: "03"
    provides: "bounce.js's SIMULATE-THEN-CLASSIFY/DERIVE pattern (classifyBounceWindow) — the template for projectile.js's SIMULATE-THEN-DERIVE end_frame algorithm"
  - phase: 08-scenario-abstraction
    provides: "scenarios/registry.js's SCENARIOS/SCENARIO_IDS single-source-of-truth contract and the frame-index occlusion convention (never a live occlusion flag) this plan's drift_accel gate follows"
provides:
  - "jspsych/src/utils/projectile-physics.js: stepProjectileFrame (occlusion-gated drift_accel + unmodified Engine.step) and simulateProjectileTrial (headless paired-rollout with construction-time gravity_mult/drag_mult baking and ground-plane catch via catch_side='down')"
  - "jspsych/src/scenarios/projectile.js: generate(numTrials, seed, projectileConfig) — the paired-rollout (G/V) generator with kinematics-derived end_frame from G's own ground-catch landing frame"
  - "projectile registered in scenarios/registry.js (SCENARIOS + SCENARIO_IDS.PROJECTILE)"
  - "CONFIG.SCENARIOS.projectile + CONFIG.XDV.prompt_templates.projectile (additive, config.js)"
  - "the trial-row contract Plan 10-02 consumes verbatim: occlusion_onset_frame/end_frame/cutoff_index/entity_config/pv_endpoint/pa_endpoint"
affects: [10-02, phase-11-pendulum]

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "occlusion-gated drift via a pure frame-index comparison (frameIndex >= cutoffIndex), applied unconditionally before Engine.step — never a live 'am I occluded' flag (Pitfall 3 discipline), the SAME single execution path for both G (drift_accel=0, a genuine no-op) and V (drift_accel!=0)"
    - "SIMULATE-THEN-DERIVE end_frame: end_frame is G's own ground-catch landingFrame, not a fixed/config window — mirrors bounce.js's SIMULATE-THEN-CLASSIFY pattern but for a REQUIRED catch instead of a bounce-count target"
    - "ground-plane catch via Boundary.catch_side='down' passed through verbatim (never forced null, unlike Bouncing which forces catch_side=null so every wall bounces)"

key-files:
  created:
    - jspsych/src/utils/projectile-physics.js
    - jspsych/src/scenarios/projectile.js
    - tests/projectile-physics.test.mjs
    - tests/projectile-scenario.test.mjs
  modified:
    - jspsych/src/scenarios/registry.js
    - jspsych/src/config.js
    - tests/config-scenario.test.mjs

key-decisions:
  - "stepProjectileFrame's activeDrift gate (frameIndex >= cutoffIndex ? theta.drift_accel : 0) is evaluated and applied to ball.vx UNCONDITIONALLY every frame, before Engine.step — never an if(theta===0) branch and never a live occlusion flag; the no-op-at-drift_accel=0 property comes from the math (+0), never a skipped statement"
  - "gravity_mult/drag_mult are baked into fresh PhysicsEntity construction at simulateProjectileTrial's call time (realGravity=base*mult, drag=base_drag*mult) — stepProjectileFrame never applies these multipliers itself"
  - "boundary.catch_side is passed through from entityConfigBase verbatim (expected 'down') — the OPPOSITE of simulateBounceTrial, which unconditionally forces catch_side=null"
  - "projectile.generate()'s end_frame is G's own ground-catch landingFrame (SIMULATE-THEN-DERIVE), computed per-trial inside the loop (mirroring bounce.js's per-trial G computation) even though entity_config/ball_start don't vary per trial in this plan's design — keeps the architecture consistent/extensible with bounce.js and avoids a bespoke shortcut"
  - "generate() throws loudly (expected-vs-actual) if G never reaches the ground catch within max_frames — the INVERSE of bounce.js's no-catch guard: projectile REQUIRES a catch, bounce forbids one"
  - "cutoff_index === occlusion_onset_frame (PROJ-05): drift onset coincides exactly with occlusion onset, so the violation manifests entirely behind the occluder"
  - "projectile's registry descriptor reuses Bouncing's scenario-arena.js delegate (buildBounceEntities/renderBounceFrame/isClickInArena) by REFERENCE, not by re-implementation — proven via a dedicated identity-equality test"

patterns-established:
  - "SIMULATE-THEN-DERIVE (required-event variant): where bounce.js's SIMULATE-THEN-CLASSIFY rejects-and-resamples toward a discrete bounce_count target, projectile.js's SIMULATE-THEN-DERIVE has no discrete target — it derives end_frame directly from the ONE deterministic event (ground catch) G's own kinematics produces, and fails loudly rather than resampling when that event doesn't occur within budget"

# Metrics
duration: 20min
completed: 2026-07-16
---

# Phase 10 Plan 01: Projectile Physics Substrate (projectile-physics.js + projectile.js) Summary

**Occlusion-gated `drift_accel` implemented as a pure `frameIndex >= cutoffIndex` comparison applied unconditionally before the unmodified `Engine.step`, proven to make the first-divergence frame track an arbitrary `cutoffIndex` exactly; `simulateProjectileTrial`'s paired G/V rollout is theta=0 bit-exact and lands via `Boundary.catch_side='down'`; `projectile.js`'s generator derives `end_frame` from G's own ground-catch frame (SIMULATE-THEN-DERIVE) and reuses Bouncing's arena delegate unchanged.**

## Performance

- **Duration:** 20 min
- **Started:** 2026-07-16T05:24:00Z (approx)
- **Completed:** 2026-07-16T05:38:00Z (approx)
- **Tasks:** 3 (2 TDD, 1 additive config)
- **Files modified:** 7 (4 created, 3 modified)

## Accomplishments

- `stepProjectileFrame(entities, theta, frameIndex, cutoffIndex)`: the occlusion-gated `drift_accel` nudge, gated purely by a frame-index comparison against the trial's own `cutoffIndex` — never a live "am I occluded" flag. Applied to `ball.vx` BEFORE the completely UNMODIFIED `Engine.step`, so the same frame's position integration reflects it.
- `simulateProjectileTrial(entityConfigBase, theta, opts)`: headless paired-rollout simulator baking `gravity_mult`/`drag_mult` into fresh `types:'dynamic'` `PhysicsEntity` construction (never applied by the stepper itself); `boundary.catch_side` passed through verbatim (never forced null, unlike Bouncing) so the ball is CAUGHT at the ground plane.
- PROJ-01 headline proven at two levels: the stepper level (Task 1, `simulateProjectileTrial` vs an independently-stepped unmodified rollout) and the generator level (Task 3, `projectile.generate()` with only-neutral levels produces `pv_endpoint === pa_endpoint` exactly for every trial) — both `deepStrictEqual` (positions AND velocities), never a tolerance, each with a teeth-check (1e-9 perturbation) proving real detection power.
- PROJ-02 headline: a dedicated test varies `cutoffIndex` (C1=8, C2=15) and confirms the first frame V diverges from G lands exactly on that trial's own `cutoffIndex` — proving the gate is frame-index-driven, not a live flag. A companion test proves the stepper's output depends ONLY on `(frameIndex, cutoffIndex)`, never any other live state.
- PROJ-02 (violation-only): with `drift_accel=0`, V never diverges from a no-drift rollout for ANY `cutoffIndex` (0, mid, 1000) — the gate is irrelevant when the neutral value makes the nudge a genuine no-op.
- PROJ-03: `gravity_mult` and `drag_mult` each get a dedicated test proving they independently and measurably alter the fall trajectory (`y` differs beyond `1e-6` on some frame) — guards against either multiplier being silently inert (the `tv` terminal-velocity recomputation in `PhysicsEntity`'s constructor depends on both).
- PROJ-04 (partial): ground-plane landing-x via `Boundary.catch_side='down'` — `sawCatch`, a finite `landingFrame`, and `final.x` equal to the position at that catch frame, all proven directly and via `projectile.generate()`'s trial rows.
- PROJ-05 (partial): `cutoff_index === occlusion_onset_frame` on every trial row, and a dedicated test proves `G[:cutoff_index] === V[:cutoff_index]` exactly (pre-occlusion history identical) while `V.final.x !== G.final.x` when `drift_accel != 0` — the violation manifests entirely behind the occluder.
- `projectile.js`'s `generate()` calls the SAME `simulateProjectileTrial` twice per trial (`neutralTheta` -> G, `actualTheta` -> V), against `entity_config` carrying BASE (unmultiplied) `realGravity`/`drag` — theta mults applied in exactly one place, never baked into `entity_config` (double-application hazard avoided).
- `end_frame` is kinematics-derived from G's own `landingFrame` (SIMULATE-THEN-DERIVE, mirrors `bounce.js`'s `classifyBounceWindow`) — `generate()` throws loudly (expected-vs-actual message) if G never reaches the ground catch within `max_frames`, the structural inverse of `bounce.js`'s no-catch guard.
- `projectile` registry descriptor reuses `scenario-arena.js`'s `buildBounceEntities`/`renderBounceFrame`/`isClickInArena` delegate by REFERENCE (proven via `assert.equal`, not just shape-equality) — zero new render/click-hit-test code for Phase 10.
- `CONFIG.SCENARIOS.projectile` + `CONFIG.XDV.prompt_templates.projectile` landed additively via post-object-literal property assignment — `git diff jspsych/src/config.js` verified insertions-only (0 deletion lines).
- `registry.js` is the ONLY place the `'projectile'` string literal appears in `jspsych/src` — verified by a dedicated test scanning `projectile.js`'s source for quoted string literals (identifier usage like `export const projectile` is correctly excluded from the check) and by a repo-wide grep.

## Task Commits

Each task was committed atomically (TDD RED -> GREEN for Tasks 1 and 3; Task 2 is a single additive config commit):

1. **Task 1 (TDD RED): failing projectile-physics stepper tests** - `90f404f` (test)
2. **Task 1 (TDD GREEN): implement projectile-physics.js** - `69db687` (feat)
3. **Task 2: additive CONFIG.SCENARIOS.projectile + XDV prompt** - `8adef71` (feat)
4. **Task 3 (TDD RED): failing projectile generator + registry tests** - `b8af33d` (test)
5. **Task 3 (TDD GREEN): implement projectile.js + registry.js** - `14a151c` (feat)

_Note: RED-phase confirmation for Task 3 required temporarily relocating the already-authored `projectile.js` implementation out of the working tree (verified `node --test tests/projectile-scenario.test.mjs` failed with `ERR_MODULE_NOT_FOUND`), then restoring it before the GREEN commit — the test file itself was written before the implementation in both TDD tasks; this is a verification-ordering note, not a deviation._

## Files Created/Modified

- `jspsych/src/utils/projectile-physics.js` - `stepProjectileFrame`, `simulateProjectileTrial`; window-free (no CONFIG import), importable from bare Node
- `jspsych/src/scenarios/projectile.js` - `generate()` paired-rollout generator, `occludedPathLength` helper, module-private `makeRng`/`shuffle` (mulberry32, duplicated verbatim from disc-trial-generator.js), the `projectile` registry descriptor
- `jspsych/src/scenarios/registry.js` - `projectile` added to `SCENARIOS` and `SCENARIO_IDS.PROJECTILE`
- `jspsych/src/config.js` - `CONFIG.SCENARIOS.projectile` + `CONFIG.XDV.prompt_templates.projectile` (additive, post-object-literal assignment)
- `tests/projectile-physics.test.mjs` - 13 assertions: theta=0 identity + teeth-check, drift-onset-tracks-cutoffIndex headline (two cutoff values + a state-independence check), violation-only guard, gravity_mult/drag_mult independent-effect tests, ground-plane landing-x, unmodified-engine source guard
- `tests/projectile-scenario.test.mjs` - 21 assertions: PROJ-01 headline (stepper-level + generator-level, both with teeth-checks), determinism/seed-sensitivity, descriptor shape + registry wiring (delegate reused by reference), occlusion frame-index contract, landing-x endpoints + ground-catch-required guard, drift-behind-occluder, no-bare-literal check
- `tests/config-scenario.test.mjs` - extended the additive-default SCENARIOS-shape assertion to include `projectile`; added an `XDV.prompt_templates.projectile` non-empty-string assertion

## Decisions Made

See `key-decisions` in frontmatter above. The most consequential: `generate()` throws (rather than reject-and-resamples) when G never reaches the ground catch, because — unlike Bouncing's `bounce_count_target` (a discrete level drawn per trial, requiring resampling to hit exactly) — Projectile's single required event (a ground catch) is expected to occur reliably for any sane `ball_start`/`base_gravity` config; a throw with an expected-vs-actual message surfaces a misconfigured fixture immediately rather than silently masking it behind a resample loop.

## Deviations from Plan

None - plan executed exactly as written. All three tasks' `<done>` criteria were met on the first implementation attempt for each (13/13 then 21/21 tests passing with no debugging cycles needed), and the design_notes' exact `activeDrift`/construction-time-baking/catch_side='down' contract was followed literally.

## Issues Encountered

None.

## User Setup Required

None - no external service configuration required.

## Next Phase Readiness

- `simulateProjectileTrial(entityConfigBase, theta, opts)` returns `{frames, path_positions, final, landingFrame, sawCatch}`; `stepProjectileFrame(entities, theta, frameIndex, cutoffIndex)` is ready for live-mode per-frame stepping — `frameIndex` is 1-INDEXED (the frame number about to be produced), so `frames[f-1]` is the state AFTER producing frame `f`. Plan 10-02's live loop must pass a consistent 1-indexed value (e.g. `bounceFrameCount + 1`, mirroring Bouncing's 09-04 precedent).
- `projectile.generate(numTrials, seed, projectileConfig)` and the `projectile` registry descriptor are ready for consumption by Plan 10-02 (`physics-trial.js`/`experiment.js` live-trial wiring — the consumer of this plan's trial rows and the reused `scenario-arena.js` delegate).
- The trial-row contract Plan 10-02 must honor verbatim: `occlusion_onset_frame`/`end_frame`/`cutoff_index` (integers, `cutoff_index === occlusion_onset_frame`, `0 < onset < end`), `entity_config` (BASE unmultiplied `ball`/`boundary` params, `types:'dynamic'`, `catch_side:'down'`), `pv_endpoint`/`pa_endpoint` (`{x,y}` landing coordinates — same shape as Bouncing's `pv_endpoint`/`pa_endpoint`, already confirmed compatible with `createScenarioFeedbackTrial`'s engine-space-to-norm-space conversion from Phase 9).
- `theta` fields on every trial row: `gravity_mult`, `drag_mult`, `drift_accel` — matching `projectile.thetaKeys`/`neutralTheta` exactly.
- Full suite green at 336/336 (301 baseline + 35 new: 13 projectile-physics + 21 projectile-scenario + 1 net new config-scenario assertion beyond the modified one); `tests/scenario-regression.test.mjs` (Phase 8's byte-diff gate, 12/12) unaffected; `jspsych/src/engine/*.js` confirmed zero diff; `git diff jspsych/src/config.js` confirmed insertions-only. No blockers for Plan 10-02.

---
*Phase: 10-projectile*
*Completed: 2026-07-16*
