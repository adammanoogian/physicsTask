# Roadmap: physicsTask jsPsych Web Experiment

## Overview

This roadmap delivers a jsPsych 7.x web experiment that replicates the existing PsychoPy physics collision prediction task, then layers on a numerically equivalent live JS physics engine, post-trial feedback, and multi-object support. Phase 1 produces a fully deployable experiment using precomputed paths from Python. Phases 2-4 are additive capabilities that extend the working experiment without breaking it.

## Phases

**Phase Numbering:**
- Integer phases (1, 2, 3, 4): Planned milestone work
- Decimal phases (e.g., 2.1): Urgent insertions (marked with INSERTED)

- [x] **Phase 1: Precomputed Paths** - Working jsPsych experiment replaying Python-generated trajectories
- [x] **Phase 2: Live Physics Engine** - JS engine port validated against Python to +/-0.001 tolerance
- [x] **Phase 3: Feedback & Reward** - Post-trial feedback visualization and scoring system
- [x] **Phase 4: Multi-Object** - N-ball extension with independent physics per entity
- [x] **Phase 5: Feedback Bias Manipulation** - PA endpoint loading, bias-scalar feedback mode, reward verification
- [x] **Phase 6: Radial Arena Configuration** - Config-toggled circular disc arena with outward radial motion and angular exit-point response, for psychophysics (complete; 6/6 — 06-06 CLOSED via reconciliation into Phase 8's byte-diff gate, see 06-06-RECONCILIATION.md)
- [x] **Phase 7: Adaptive Susceptibility Measurement (Staircase / PSE)** - Discrete reference-discrimination response + per-condition point-of-subjective-equality as a susceptibility readout (complete; 6 plans / 4 waves, verified 2026-07-14)
- [ ] **Phase 8: Scenario Abstraction** - Wrapper-only "Phase 0" refactor (registry + dispatch + widened schema); zero new physics, byte-diff regression gate proves rect+disc unchanged (also closes out v1.0's outstanding 06-06)
- [x] **Phase 9: Bouncing** - First non-Michotte scenario end-to-end: wall restitution/reflection theta knobs, free-2D-click response, scenario feedback (complete; 5/5 — 09-05's human-verify checkpoint deferred to human, see 09-UAT-CHECKLIST.md)
- [x] **Phase 10: Projectile / Falling** - Occlusion-gated drift_accel + gravity_mult/drag theta knobs, ground-plane landing-x endpoint (complete; 2/2 — 10-02's human-verify checkpoint deferred to human, see 10-UAT-CHECKLIST.md)
- [ ] **Phase 11: Pendulum / Oscillation** - Analytic closed-form pivot generator, period_mult on angular frequency, continuous-endpoint response
- [ ] **Phase 12: Cross-Scenario Analysis Layer** - Offline Python psychometric fitting across scenarios, baseline-corrected and theta-normalized

## Phase Details

### Phase 1: Precomputed Paths
**Goal**: Participants can complete the full physics prediction experiment in a browser using precomputed trajectories from Python
**Depends on**: Nothing (first phase)
**Requirements**: SCAF-01, SCAF-02, SCAF-03, SCAF-04, TRIAL-01, TRIAL-02, TRIAL-03, SURV-01, SURV-02, SURV-03, FLOW-01, FLOW-02, FLOW-03, FLOW-04, HOST-01, HOST-02
**Success Criteria** (what must be TRUE):
  1. A participant can open the experiment URL, complete consent/demographics, view instructions with up to 3 example repetitions, run all 81 trials (clicking Ball A to start, clicking catch zone to predict), rate confidence after each trial, and reach the debrief screen
  2. Ball animations on canvas match the trajectories in reduced_paths.csv — balls move smoothly at 60fps along the precomputed positions
  3. Mouse tracking data and prediction coordinates are saved in columns matching the S01_01_extract_raw_data.py expected schema (mouse.x, mouse.y arrays per frame, prediction coords, confidence ratings)
  4. Cue reminder trials appear at the correct trial positions (10, 30, 50, 73) within the main block
  5. The experiment deploys to at least one hosting platform (JATOS, Cognition.run, or Express.js) with working SONA/Prolific URL parameter passthrough and completion redirect
**Plans**: 5 plans

Plans:
- [x] 01-01-PLAN.md -- Project scaffold, npm dependencies, coordinate utilities, asset copying
- [x] 01-02-PLAN.md -- CSV loader for reduced_paths.csv and trial_metadata.csv
- [x] 01-03-PLAN.md -- Physics trial plugin (canvas animation, mouse recording, confidence slider)
- [x] 01-04-PLAN.md -- Survey trial definitions (PIS, consent, demographics, PDI, SPQ-BRU, CAPE, debrief)
- [x] 01-05-PLAN.md -- Experiment timeline assembly, instruction loop, cue reminders, hosting

### Phase 2: Live Physics Engine
**Goal**: The experiment can run physics simulations in the browser that produce trajectories numerically identical to the Python engine
**Depends on**: Phase 1
**Requirements**: ENGN-01, ENGN-02, ENGN-03, ENGN-04, ENGN-05, ENGN-06, ENGN-07, TRIAL-04, TRIAL-05
**Success Criteria** (what must be TRUE):
  1. A validation suite runs all reference trajectories through the JS engine and every frame position matches the Python output within +/-0.001 normalized units
  2. A trial can run in "live" mode where Engine.step() computes ball positions each frame — the animation is visually indistinguishable from precomputed playback
  3. An experiment config toggle switches between precomputed and live modes, and the participant experience is identical in both modes
**Plans**: 3 plans

Plans:
- [x] 02-01-PLAN.md -- Engine constants, PhysicsEntity class, and Boundary class port to ES modules
- [x] 02-02-PLAN.md -- CollisionDetector, OnBounce, solver, and Engine.step() port
- [x] 02-03-PLAN.md -- Reference trajectory generator, validation suite, and dual-mode toggle

### Phase 3: Feedback & Reward
**Goal**: After each trial, participants see visual feedback on their prediction accuracy and accumulate a score
**Depends on**: Phase 1 (uses trial prediction data); Phase 2 optional (live engine can provide true endpoints)
**Requirements**: FDBK-01, FDBK-02, FDBK-03, FDBK-04, FDBK-05, TRIAL-06
**Success Criteria** (what must be TRUE):
  1. After a trial, a ghost ball appears at the true endpoint with a colored error line showing the distance between prediction and truth — green for close, yellow for moderate, red for far
  2. A running score is visible that updates based on prediction accuracy, with streak bonuses rewarding consecutive close predictions
  3. Feedback and reward can be toggled off in config, and the experiment runs cleanly without any feedback artifacts when disabled
  4. When enabled, a dual-endpoint mode can show both the physics-aligned and physics-violating endpoints for manipulation awareness studies
**Plans**: 2 plans

Plans:
- [x] 03-01-PLAN.md -- Config extension, score tracker, full_paths loader, feedback trial plugin, live-mode endpoint capture
- [x] 03-02-PLAN.md -- Timeline wiring, config toggles, score summary, dual-endpoint support

### Phase 4: Multi-Object
**Goal**: The experiment supports trials with configurable grey distractor balls that physically interact with the Ball A / Ball B collision scene
**Depends on**: Phase 2 (requires live JS engine for N-body simulation)
**Requirements**: MOBJ-01, MOBJ-02, MOBJ-03, MOBJ-04, TRIAL-07
**Success Criteria** (what must be TRUE):
  1. A trial can render 3+ balls on screen — Ball A and B colored, plus N grey distractors with independent physics parameters, all occluding together
  2. N-body collision detection works correctly between all entity pairs, with configurable distractor-to-A/B collision (on/off per trial)
  3. DistractorGenerator produces valid, reproducible distractor configs from a seed, with overlap validation at frame 0, and CONFIG.MULTI_OBJECT controls the feature toggle
**Plans**: 2 plans

Plans:
- [x] 04-01-PLAN.md -- EntityManager, Engine passthrough, DistractorGenerator, CONFIG.MULTI_OBJECT
- [x] 04-02-PLAN.md -- Physics-trial distractor rendering, experiment timeline wiring, instruction screen

### Phase 5: Feedback Bias Manipulation

**Goal:** Generate physics-aligned (PA) endpoints, add a bias-scalar feedback mode that interpolates between stimulus-aligned (PV) and PA endpoints, verify feedback display and reward tally end-to-end, and expose per-block / per-trial config so the experimenter can manipulate how truthful the feedback is relative to what the participant actually saw.
**Depends on:** Phase 2 (Python engine for PA generation), Phase 3 (feedback plugin and config block)
**Plans:** 3 plans

Plans:
- [x] 05-01-PLAN.md -- Python PA generator: extend runner.save_results + run_from_config to emit full_paths_aligned.csv from cubeC/cubeD; add feedback_bias column to trial_metadata.csv
- [x] 05-02-PLAN.md -- jsPsych bias-scalar wiring: replace endpoint_mode switch with PV+bias×(PA-PV) interpolation, add reward_target dispatch, fix Distance label (resolves 2026-04-05-fix-feedback-reward-distance todo)
- [x] 05-03-PLAN.md -- Manual UAT: author 05-VERIFICATION.md with human_verification block covering bias+reward sweep, regression, extreme bias, distance-todo resolution

**Details:**
3 plans across 1 wave (all parallel — Python pipeline, JS wiring, and verification doc are independent).

**Scope notes (from /gsd:add-phase context):**
1. Show feedback — verify Phase 3 wiring works end-to-end in a live browser session
2. Show & tally rewards across trials — verify score overlay, streak logic, and summary screen
3. Manipulate feedback type:
   - Stimulus-aligned (PV, current default) — endpoint matches the manipulated trajectory the participant actually saw
   - Physics-aligned (PA) — endpoint matches what the un-manipulated physics would have produced (currently non-functional: requires `full_paths_aligned.csv`)
   - Biased toward/away from PA — `endpoint = PV + bias × (PA - PV)`; bias=0 ⇒ PV, bias=1 ⇒ PA, values outside [0,1] exaggerate or invert
4. Resolve pending todo `2026-04-05-fix-feedback-reward-distance.md`

### Phase 6: Radial Arena Configuration

**Goal:** Add a config-selectable "disc" arena so the collision-prediction task can run inside a circle with motion directed outward toward the circumference and an angular exit-point response, following the psychophysics paradigm of Long et al. (2026) and the eccentricity/anti-adaptation controls of Eicke-Kanani et al. (2026). The existing rectangular gravity task remains the default and is untouched.

**Depends on:** Phase 2 (live JS engine — reused unchanged; circular boundary is an application-level per-frame check, not an engine extension), Phase 3 (feedback plugin — circular-error feedback variant)

**Plans:** 6 plans

Plans:
- [x] 06-01-PLAN.md — Config + survey foundation: ARENA_MODE, CONFIG.DISC/DVA blocks, demographics DVA self-report fields
- [x] 06-02-PLAN.md — Pure math utils (TDD): DVA conversion + wrap-safe angular (wrapAngle/angularError/angleLerp)
- [x] 06-03-PLAN.md — Disc geometry + seeded trial generator (TDD): spawns/jitter, 50%-collision α calibration, k→size (not mass)
- [x] 06-04-PLAN.md — physics-trial disc mode + disc-arena sibling: OCCLUDED go-cue phase, rim-click angle, moving-ball exit tracking
- [x] 06-05-PLAN.md — feedback-trial circular-error variant: angular scoring, wrap-safe angleLerp bias, reward_target dispatch
- [x] 06-06-PLAN.md — experiment.js disc timeline wiring + DVA sizing + end-to-end manual UAT — **CLOSED via reconciliation**: wiring/DVA-sizing scope was delivered by 06-01/06-04/07-06; the manual-UAT scope is superseded by Phase 8's automated byte-diff regression gate (`tests/scenario-regression.test.mjs`, 08-04). See `06-06-RECONCILIATION.md`.

**Details:**

This phase is a *deliberate, sanctioned divergence* from the "faithful PsychoPy port" default (see `[[feedback_match_psychopy]]` memory): it introduces a NEW experimental configuration rather than replicating existing PsychoPy behavior. To keep that memory's guarantee intact, the disc arena must be gated behind a config toggle (e.g. `CONFIG.ARENA_MODE = 'rect' | 'disc'`, default `'rect'`) so every currently-validated trial type is byte-for-byte unaffected when the toggle is off.

**Inspiration / reference paradigms**
- *Long et al. (2026), "Dynamic resource allocation orchestrates physical simulation in the human brain"* (bioRxiv, local PDF `YVALZWAD`): white ball stationary at disc center; blue ball spawns at one of 12 equidistant boundary positions (30° intervals), moves at constant speed on a **frictionless, gravity-free** plane; balls occlude ~0.87 s after onset (before collision, ~1.01 s), invisible epoch 2.5 s; participant predicts the blue ball's **exit point on the disc circumference** by clicking the edge; response converted to a **world-coordinate angle** and scored with a **circular (von Mises) error** metric. Mass ratio *k* manipulated at 3 levels (3.375, 1, 0.422) by scaling the white ball. Relative angle α sampled from a Gaussian calibrated for **50% collision probability**. Stimuli subtend 14.5° × 14.5° visual angle. A 1-minute full-trajectory preview precedes the main block.
- *Eicke-Kanani et al. (2026), "Predictive visual uncertainty around moving trajectories influences causality judgments in launching displays"* (i-Perception, the SagePub link): chin-rest viewing at a fixed distance; all geometry in **degrees of visual angle**; launch positions **jittered around an invisible circle** to prevent local retinal adaptation; disc speeds uniformly sampled from a range; endpoint reported via an **adjustment task**; exploits the oblique effect to modulate prediction uncertainty without staircases.

**What must be built (scope, to be broken into plans by /gsd:plan-phase)**
1. **Engine — circular boundary + gravity toggle.** Current `Boundary.js` models axis-aligned walls (`X_BOUND`/`Y_BOUND`, `getTop/Left/Right/Bottom`) and `DYNAMIC` entities carry gravity. Disc mode needs (a) a circular boundary whose collision/exit test is radial (`|pos - center| >= R`), and (b) a gravity-off / frictionless-plane mode so motion is ballistic and outward. Add without breaking rectangular-mode collision math.
2. **Radial stimulus generator (Python side).** Extend `initial-conditions` / `run_from_config` to emit disc trials: 12 spawn positions, Gaussian-α calibration for ~50% collisions, mass-ratio-*k* via center-ball scaling, occlusion timing tied to expected collision time, and outward exit trajectories. Emit `ground_truth_exit_angle` per trial.
3. **Response + rendering.** `physics-trial.js`: render the disc, the center ball, and the moving ball; replace the bottom rectangular catch-zone (`CONFIG.CATCH_ZONE`, `hitTestRect`) with **angular exit reporting** — click the circumference, capture the exit angle (a `hitTestCircle` util already exists to reuse). Optionally an adjustment-marker report per Eicke-Kanani.
4. **Circular feedback + scoring.** `feedback-trial.js` currently scores Euclidean/screen-diagonal distance; add a **circular-error** variant (ghost ball on the circumference, angular error arc, reward on angular distance). Must respect the Phase 5 bias-scalar / `reward_target` machinery.
5. **Psychophysics rigor layer.** DVA-scaling utilities (viewing-distance + physical screen-size config → convert height units ↔ degrees of visual angle), spawn-position jitter around the circle for anti-adaptation, speed sampling, and the 50%-collision calibration surface. Extend the data schema (`predicted_exit_angle`, `ground_truth_exit_angle`, `circular_error`, `relative_angle_alpha`, `mass_ratio_k`, `spawn_index`) and flag downstream analysis-script impact.

**Key factors / open decisions for planning**
- **Python-parity invariant.** STATE.md's core value is "JS engine produces numerically identical trajectories to Python." The Python engine is rectangular+gravity. Disc mode either (a) also lands in the Python engine so parity is preserved, or (b) is accepted as a JS-only paradigm without a Python reference. This is the single biggest decision and should be resolved in `/gsd:plan-phase 6`.
- **Config-gating discipline** — disc mode must be strictly additive; rectangular mode stays the default and passes existing validation untouched.
- **Response modality** — click-on-edge (Long) vs. adjustment-marker (Eicke-Kanani); circular error vs. exit-position Euclidean error.
- **Units** — introducing DVA means the experiment needs viewing-distance metadata it currently doesn't collect.

### Phase 7: Adaptive Susceptibility Measurement (Staircase / PSE)

**Goal:** Measure, per participant and **per condition**, where a person's predicted disc exit
sits between the physics-aligned (PA) and physics-violating (PV) angles — a susceptibility index
= the point of subjective equality (PSE) of a binary reference-discrimination judgment. Replaces
per-person post-hoc PV/PA classification with a fitted PSE against an experimenter-set reference.

**Depends on:** Phase 6 (disc arena, geometry, angular utils, PV/PA generation, bias machinery).

**Status:** Complete — 6/6 plans across 4 waves, goal verified 2026-07-14 (8/8 non-negotiables,
77/77 Phase 7 tests, 137/137 full suite; see `07-VERIFICATION.md`). Design resolved in
`07-CONTEXT.md`; all procedure/condition choices are carried as CONFIG per the toolbox mandate
(nothing hardcoded). Discrete discrimination is the primary instrument; continuous estimation is
an optional separate block (never same-trial). Runtime does only the staircase update;
PSE/DDM/meta-d′ fitting is offline. Deferred: participant-facing discrimination instruction copy
(W8) + a manual localhost UAT of a two-block run.

**Design import:** Gu et al. (2025), Neuron 113:3476–3490 (discrimination→estimation, PSE,
decision-consistent bias). Their procedure is method-of-constant-stimuli + cumulative-Gaussian
MLE, *not* a staircase; task-presentation code unpublished.

**Prototype:** `jspsych/disc-staircase-demo.html` (self-contained interactive demo of the
discrete rim-bar discrimination + 1-up/1-down staircase).

**Plans:** 6 plans

Plans:
- [x] 07-01-PLAN.md — Pure 1-up/1-down staircase reducer + PSE bracket + susceptibility (TDD, wave 1)
- [x] 07-02-PLAN.md — Additive CONFIG.STAIRCASE + CONFIG.DISC.{blocks,reference,occlusion_trigger,N-levels} surface (wave 1)
- [x] 07-03-PLAN.md — Per-cell seeded staircase bank: interleaving, constant/hybrid, midpoint-centered φ (TDD, wave 2)
- [x] 07-04-PLAN.md — Generator emits visible_post_collision_frames + disc-arena renderReferenceTick (wave 2)
- [x] 07-05-PLAN.md — physics-trial discrimination branch: N-frame occlusion, reference tick, keyboard 2AFC, data schema (wave 3)
- [x] 07-06-PLAN.md — experiment.js config-driven block loop + staircase-bank dynamic-param wiring (wave 4)

## Milestone v2.0: Scenario-Generic Platform + Single-Body Tier

**Milestone Goal:** Generalize the single Michotte task into a plug-in scenario architecture (jsPsych-first), then prove the generic contract with the three single-body physical scenarios that validate it fastest (Bouncing, Projectile, Pendulum) plus an offline cross-scenario analysis layer.

**Depends on:** v1.0 Phases 1-7 (the live JS engine, disc arena, bias/feedback machinery, and staircase/PSE surface are the substrate being generalized — Phase 8 wraps them, does not replace them).

**Phase order rationale (from research/SUMMARY.md, cross-validated by three independent research passes):** Phase 8 is a pure-wrapper "Phase 0" refactor and blocks everything after it. Phases 9-11 add the three single-body scenarios in cheapest-reuse-first order (Bouncing needs only existing engine params + one new rotation primitive; Projectile needs one new occlusion-gated force-nudge technique; Pendulum is the analytic outlier — zero engine involvement but a genuinely new closed-form primitive — and is sequenced last so it's de-risked after the live-engine plumbing has been validated twice). Phase 12 builds the cross-scenario comparison layer only once real data exists from all three prior phases.

**Research flags carried into planning:**
- Phase 9: the wall-reflection-about-rotated-normal derivation needs explicit design review before coding — no in-repo analogue exists.
- Phase 11: the unit-conversion derivation (engine gravity is `/(100*fps)`-normalized) needs to be worked out on paper before implementation starts. The endpoint-vs-rating response-format decision is **already resolved** (continuous-endpoint primary; Pittenger's naturalness-rating DV deferred to v2.2/PEND-R1) — carried here as a locked decision, not reopened during planning.
- Phase 12: the cross-scenario theta-normalization / baseline-correction methodology is a genuine open methodological question, not just an engineering task — likely needs a short domain-expert sanity check during planning.

### Phase 8: Scenario Abstraction
**Goal**: A pluggable scenario registry/dispatch/schema layer exists in jsPsych, and the existing rect (Michotte) and disc trials are provably — not just visually — unaffected by it.
**Depends on**: Nothing new architecturally (builds on the full v1.0 substrate: Phase 2 live engine, Phase 6 disc arena, Phase 5 bias/feedback). Blocks Phases 9, 10, 11, 12 — every later phase nests inside this dispatch/schema.
**Requirements**: SCEN-01, SCEN-02, SCEN-03, SCEN-04, SCEN-05, SCEN-06, SCEN-07, SCEN-08
**Success Criteria** (what must be TRUE):
  1. `CONFIG.SCENARIO` / `CONFIG.SCENARIOS.*` / `CONFIG.SCENARIO_BLOCKS` exist as additive config; with `SCENARIO` unset/defaulted, existing rect and disc trials run through the new dispatch path unaffected.
  2. An automated **byte-diff** (not tolerance-compare) regression test proves the existing 81-trial rect (Michotte) and 24-trial disc designs produce identical output through the new generic scenario path, compared against a pre-refactor snapshot — this is the phase's acceptance gate, and it explicitly **subsumes v1.0's outstanding 06-06 disc timeline-wiring/UAT** (Phase 8's superset exit test replaces the deferred manual UAT; 06-06 should be closed out as part of this phase, not executed separately).
  3. `reject_wall_bounces` is a per-scenario policy (not a single global boolean) — a test confirms Michotte still rejects wall bounces while a stub scenario can independently enable them.
  4. The CSV/NPY loader is schema-driven (entity-count/column-driven, not hardcoded to `objA`/`objB`/`<=80`) — a test loads a synthetic single-entity design (no "objB") successfully.
  5. Every emitted data row (rect and disc) carries `scenario_id` plus the theta violation vector; schema widening is verified append-only (zero existing columns removed or reordered).
**Plans**: 4 plans (finalized by `/gsd:plan-phase 8`; 3/4 complete)

### Phase 9: Bouncing
**Goal**: A researcher can run a Bouncing scenario end-to-end (registry → sibling-stepper physics → free-2D-click response → widened schema → bias-interpolated feedback) with both new theta knobs scientifically verified, not just visually plausible.
**Depends on**: Phase 8 (registry/dispatch/schema must exist). Establishes `utils/scenario-arena.js`, reused unchanged by Phase 10.
**Requirements**: BNCE-01, BNCE-02, BNCE-03, BNCE-04, BNCE-05, BNCE-06, BNCE-07, XDV-01
**Success Criteria** (what must be TRUE):
  1. `scenarios/bounce.js` produces the paired ground-truth/violation rollout from one parameterized function; a test asserts theta=0 reproduces ground truth **bit-for-bit** (exact-equality, not tolerance).
  2. `utils/bounce-physics.js` is a sibling stepper calling the **unmodified** `Engine.step()` with wall restitution enabled (`reject_wall_bounces=false` for Bouncing only); trials log occluded-distance × #bounces (0/1/2) difficulty.
  3. `restitution_mult` and `gravity_mult` theta knobs alter trajectory via existing `Boundary`/`PhysicsEntity` constructor params — zero `engine/*.js` diff.
  4. `reflection_deg` is implemented via an **independently-derived, unit-tested wall-reflection function** (`v' = v − 2(v·n̂)n̂` with a rotated normal, NOT the egress line-of-centers rotation) — dedicated unit tests cover multiple incoming angles/axes, and theta=0 reproduces the existing `OnBounce` output exactly.
  5. A Bouncing trial can be completed end-to-end: the free-2D-click response (`scenario-arena.js`) scores the endpoint, `createScenarioFeedbackTrial()` renders feedback reusing the PV/PA bias-interpolation + reward machinery, and — when the optional XDV-01 rating slot is enabled in config — a plausibility rating step appears after feedback (off by default; existing trials unaffected when disabled).
**Plans**: 5 plans (finalized by `/gsd:plan-phase 9`; 5/5 complete)

Plans:
- [x] 09-01-PLAN.md — Wall-reflection physics + sibling stepper (TDD): reflect/rotate/applyReflectionDeg, stepBounceFrame on unmodified Engine.step, simulateBounceTrial, types:'dynamic' gravity smoke test
- [x] 09-02-PLAN.md — scenario-arena.js free-2D-click delegate (buildBounceEntities/renderBounceFrame/isClickInArena)
- [x] 09-03-PLAN.md — bounce.js paired-rollout generator + registry + CONFIG.SCENARIOS.bounce/CONFIG.XDV (TDD θ=0 bit-for-bit; occluded-distance × #bounces)
- [x] 09-04-PLAN.md — physics-trial.js scenario dispatch (build/step/render/free-2D-click) + createScenarioFeedbackTrial
- [x] 09-05-PLAN.md — experiment.js Bouncing block wiring + config-gated XDV-01 plausibility rating + end-to-end verify (automated tasks + verification complete; human-verify checkpoint deferred to human per no-browser-automation-by-default policy — see 09-UAT-CHECKLIST.md)

### Phase 10: Projectile / Falling
**Goal**: A researcher can run a Projectile scenario whose occlusion-gated drift manipulation is provably tied to each trial's own occlusion window, never a live physics flag.
**Depends on**: Phase 8 (dispatch/schema), Phase 9 (reuses `scenario-arena.js`/registry/response plumbing verbatim).
**Requirements**: PROJ-01, PROJ-02, PROJ-03, PROJ-04, PROJ-05
**Success Criteria** (what must be TRUE):
  1. `scenarios/projectile.js` produces the paired rollout via one parameterized function; theta=0 reproduces ground truth bit-for-bit (exact-equality test).
  2. `drift_accel` (in `utils/projectile-physics.js`) is applied only when a **frame-index condition is true against that trial's own `cutoff_index`** — a test varies `cutoff_index` and confirms drift onset moves with it; the stepper never reads a live "am I occluded" flag.
  3. `gravity_mult` and exaggerated `drag` theta knobs each independently and verifiably alter the fall trajectory relative to baseline.
  4. A Projectile trial can be completed end-to-end: the occlusion window spans the release/fall segment, the ground-plane landing-x endpoint is scored via `Boundary`'s existing `catch_side` semantics, and `scenario-arena.js` is reused unchanged from Phase 9.
**Plans**: 2 plans (finalized by `/gsd:plan-phase 10`)

Plans:
- [x] 10-01-PLAN.md — Projectile physics stepper (occlusion-gated drift) + paired-rollout generator + registry + config (TDD)
- [x] 10-02-PLAN.md — physics-trial registry stepFrame dispatch + experiment.js projectile timeline branch + XDV + UAT addendum

### Phase 11: Pendulum / Oscillation
**Goal**: A researcher can run a Pendulum scenario whose period math is dimensionally correct — derived and sanity-tested before coding, not discovered wrong at runtime — with a continuous occlusion-based endpoint response.
**Depends on**: Phase 8 (registry/schema) only — architecturally independent of Phase 9/10's engine work (analytic-only, zero `engine/*.js` involvement), but deliberately sequenced after them so the registry/schema/response plumbing is twice-validated against the live-engine path before isolating this outlier.
**Requirements**: PEND-01, PEND-02, PEND-03, PEND-04
**Success Criteria** (what must be TRUE):
  1. A written unit-conversion derivation (engine gravity is `/(100·fps)`-normalized → real-world g) is documented **before** the generator is implemented, plus a hand-computed sanity test asserting `frames_per_period ≈ fps·2π·√(L/g)` within a stated tolerance.
  2. `scenarios/pendulum.js` is a closed-form generator `θ(t)=θ₀·cos(√(g/L)·t)` with **no** `Engine.step()` involvement (verified by inspection/test that the module has zero Engine import); it reuses the dormant precomputed `path_data` replay branch of `physics-trial.js`.
  3. `period_mult` is applied to **angular frequency only**, never to `L` or `g` directly — a test confirms `period_mult=2` halves the period while amplitude is unchanged.
  4. The paired ground-truth/violation rollout comes from one parameterized function; theta=0 reproduces ground truth bit-for-bit (exact-equality test).
  5. A Pendulum trial can be completed end-to-end: mid-swing occlusion followed by a continuous-endpoint prediction of position/angle at a future reveal (the ratified primary DV — Pittenger's naturalness-rating DV is explicitly deferred to v2.2/PEND-R1, not built here).
**Plans**: 2 plans

Plans:
- [ ] 11-01-PLAN.md — Unit-conversion derivation + closed-form pendulum generator (splice, period_mult, θ=0 bit-exact) + renderPendulumFrame + registry + config (TDD)
- [ ] 11-02-PLAN.md — physics-trial null-deref fixes (delegate+precomputed) + experiment.js pendulum precomputed timeline branch + XDV + UAT addendum

### Phase 12: Cross-Scenario Analysis Layer
**Goal**: A researcher can load the widened jsPsych CSV export and get per-scenario psychometric fits and cross-scenario comparison axes that are methodologically sound — baseline-corrected and theta-normalized, not raw-overlaid.
**Depends on**: Phases 9, 10, 11 (needs real emitted data/schema contributions from all three scenarios; building this earlier risks rework every time a new scenario's schema lands).
**Requirements**: XSCN-01, XSCN-02, XSCN-03, XSCN-04, XSCN-05
**Success Criteria** (what must be TRUE):
  1. `physicsTask/analysis/cross_scenario.py` loads the widened, schema-driven jsPsych CSV export (Bouncing, Projectile, Pendulum rows) without hardcoded per-scenario column assumptions.
  2. A per-scenario psychometric function (error/detection vs |θ|) is fit via `scipy.optimize.curve_fit`, producing an independent threshold estimate for each of the three scenarios.
  3. Error is **baseline-corrected against each condition's own θ=0 trials** before being treated as violation-detection error (representational-momentum/gravity baseline correction) — verified by an example/test showing a nonzero baseline is subtracted, not ignored.
  4. Raw θ is **normalized per-scenario** before any cross-scenario overlay — no plotting/comparison function accepts raw, unnormalized θ values spanning scenario boundaries.
  5. Shared comparison axes (violation magnitude |θ|, occluded-duration × #hidden dynamic events, endpoint entropy) are computed and available as output columns/objects for all three scenarios.
**Plans**: 2 plans (estimate — finalized by `/gsd:plan-phase 12`)

## Progress

**Execution Order:**
Phases execute in numeric order: 1 -> 2 -> 3 -> 4 -> 5 -> 6 -> 7 -> 8 -> 9 -> 10 -> 11 -> 12

| Phase | Plans Complete | Status | Completed |
|-------|----------------|--------|-----------|
| 1. Precomputed Paths | 5/5 | Complete | 2026-03-27 |
| 2. Live Physics Engine | 3/3 | Complete | 2026-03-28 |
| 3. Feedback & Reward | 2/2 | Complete | 2026-03-28 |
| 4. Multi-Object | 2/2 | Complete | 2026-04-05 |
| 5. Feedback Bias Manipulation | 3/3 | Complete | 2026-04-30 |
| 6. Radial Arena Configuration | 6/6 | Complete | 2026-07-16 (06-06 closed via reconciliation, see 06-06-RECONCILIATION.md) |
| 7. Adaptive Susceptibility (Staircase / PSE) | 6/6 | Complete | 2026-07-14 |
| 8. Scenario Abstraction | 4/4 | Complete | 2026-07-16 |
| 9. Bouncing | 5/5 | Complete | 2026-07-16 (09-05 human-verify checkpoint deferred to human, see 09-UAT-CHECKLIST.md) |
| 10. Projectile / Falling | 2/2 | Complete | 2026-07-16 (10-02 human-verify checkpoint deferred to human, see 10-UAT-CHECKLIST.md) |
| 11. Pendulum / Oscillation | 0/TBD | Not started | - |
| 12. Cross-Scenario Analysis Layer | 0/TBD | Not started | - |
