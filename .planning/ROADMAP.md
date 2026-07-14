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
- [ ] **Phase 6: Radial Arena Configuration** - Config-toggled circular disc arena with outward radial motion and angular exit-point response, for psychophysics
- [x] **Phase 7: Adaptive Susceptibility Measurement (Staircase / PSE)** - Discrete reference-discrimination response + per-condition point-of-subjective-equality as a susceptibility readout (complete; 6 plans / 4 waves, verified 2026-07-14)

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
- [ ] 06-04-PLAN.md — physics-trial disc mode + disc-arena sibling: OCCLUDED go-cue phase, rim-click angle, moving-ball exit tracking
- [ ] 06-05-PLAN.md — feedback-trial circular-error variant: angular scoring, wrap-safe angleLerp bias, reward_target dispatch
- [ ] 06-06-PLAN.md — experiment.js disc timeline wiring + DVA sizing + end-to-end manual UAT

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

## Progress

**Execution Order:**
Phases execute in numeric order: 1 -> 2 -> 3 -> 4 -> 5 -> 6 -> 7

| Phase | Plans Complete | Status | Completed |
|-------|----------------|--------|-----------|
| 1. Precomputed Paths | 5/5 | Complete | 2026-03-27 |
| 2. Live Physics Engine | 3/3 | Complete | 2026-03-28 |
| 3. Feedback & Reward | 2/2 | Complete | 2026-03-28 |
| 4. Multi-Object | 2/2 | Complete | 2026-04-05 |
| 5. Feedback Bias Manipulation | 3/3 | Complete | 2026-04-30 |
| 6. Radial Arena Configuration | 3/6 | In progress | — |
| 7. Adaptive Susceptibility (Staircase / PSE) | 6/6 | Complete | 2026-07-14 |
