# Requirements: physicsTask v2.0 — Scenario-Generic Platform + Single-Body Tier

**Defined:** 2026-07-15
**Core Value:** Every scenario exposes continuously parameterized physics + violations with a matched θ=0 counterfactual (paired ground-truth/violation rollout, identical visible pre-occlusion history).
**Source spec:** ~/Downloads/physicsTask_scaling_design.md (v2). **Research:** .planning/research/SUMMARY.md.

> **Note on prior milestones:** v1.0 (Phases 1–7) shipped the jsPsych experiment, live JS engine, feedback/bias, multi-object, disc arena, and staircase/PSE. Those requirements are Validated in PROJECT.md and NOT restated here. v2.0 is strictly additive and config-gated: existing rect (Michotte) and disc trials must run byte-for-byte unchanged.

## v2.0 Requirements

Requirements for this milestone. Each maps to roadmap Phases 8–12.

### Scenario Abstraction (the one-time "Phase 0" generalization)

- [ ] **SCEN-01**: A `CONFIG.SCENARIO` selector (+ `CONFIG.SCENARIOS.*` / `CONFIG.SCENARIO_BLOCKS`) exists, additive and defaulting so existing rect + disc trials are unaffected
- [ ] **SCEN-02**: A scenario registry maps `scenario_id → {generate, arena, delegate, thetaKeys, neutralTheta}`; a scenario name is spelled as a literal string only in the registry/config/tests
- [ ] **SCEN-03**: `physics-trial.js` dispatches on `scenario` nested one level inside the existing `arena_mode` gate; the rect+Michotte `else` branch is untouched
- [ ] **SCEN-04**: Every emitted data row carries `scenario_id` + the θ violation vector; schema widening is extend-not-replace (append-only)
- [ ] **SCEN-05**: `reject_wall_bounces` is a per-scenario policy, not a single global boolean (Michotte forbids wall bounces; Bouncing requires them)
- [ ] **SCEN-06**: The CSV loader is schema-driven (entity-count/column-driven), not hardcoded to `objA`/`objB`/`<=80` — Pendulum has one entity and no natural "B"
- [ ] **SCEN-07**: An automated **byte-diff** regression gate proves the existing 81-trial rect and 24-trial disc designs produce identical output through the new generic path (this is the Phase-8 acceptance test, and subsumes v1.0's outstanding 06-06 disc timeline-wiring/UAT)
- [ ] **SCEN-08**: Existing Michotte + disc-launch scenarios are re-expressed as registry entries wrapping existing logic with **zero new physics** (`engine/*.js` unchanged)

### Bouncing Scenario (Smith & Vul 2013)

- [ ] **BNCE-01**: `scenarios/bounce.js` produces the paired ground-truth/violation rollout from one entity_config + world seed via a single parameterized function — θ=0 reproduces ground truth **bit-for-bit** (exact-equality test, not tolerance)
- [ ] **BNCE-02**: `utils/bounce-physics.js` sibling stepper calls the **unmodified** `Engine.step()` with wall restitution enabled (per-scenario `reject_wall_bounces=false`)
- [ ] **BNCE-03**: `restitution_mult` and `gravity_mult` θ knobs (reuse existing `Boundary`/`PhysicsEntity` constructor params)
- [ ] **BNCE-04**: `reflection_deg` θ knob — independent angle-of-reflection violation via an independently-derived, unit-tested wall-reflection function (`v' = v − 2(v·n̂)n̂` with a rotated normal); θ=0 reproduces existing `OnBounce` output (do NOT reuse egress line-of-centers rotation — wrong axis)
- [ ] **BNCE-05**: occluded-distance × #bounces (0/1/2) difficulty logged per trial
- [ ] **BNCE-06**: `utils/scenario-arena.js` free-2D-click response delegate (first implementation); endpoint scored via the existing 2D catch-zone click
- [ ] **BNCE-07**: `createScenarioFeedbackTrial()` renders scenario-endpoint feedback reusing the PV/PA bias-interpolation + reward machinery

### Projectile / Falling Scenario (Kaiser/McCloskey/Proffitt 1985; McCloskey & Kohl 1983)

- [ ] **PROJ-01**: `scenarios/projectile.js` paired rollout via single parameterized function; θ=0 bit-exact
- [ ] **PROJ-02**: `utils/projectile-physics.js` sibling stepper — `drift_accel` is an occlusion-gated force nudge active only at/after occlusion onset on the violation rollout, gated by a frame-index condition verified against each trial's own `cutoff_index` (never a live "am I occluded" flag)
- [ ] **PROJ-03**: `gravity_mult` and exaggerated `drag` θ knobs
- [ ] **PROJ-04**: ground-plane landing-x endpoint via `Boundary` `catch_side` semantics; reuses `scenario-arena.js` unchanged
- [ ] **PROJ-05**: occlusion window spans the release/fall segment

### Pendulum / Oscillation Scenario (Pittenger 1990)

- [ ] **PEND-01**: `scenarios/pendulum.js` analytic closed-form generator `θ(t)=θ₀·cos(√(g/L)·t)` — no `Engine.step()` involvement; reuses the dormant precomputed `path_data` replay branch of `physics-trial.js`
- [ ] **PEND-02**: `period_mult` θ knob applied to **angular frequency** (never to L or g directly); with an explicit written unit-conversion derivation (engine gravity is `/(100·fps)`-normalized) and a hand-computed sanity test (`frames_per_period ≈ fps·2π·√(L/g)`)
- [ ] **PEND-03**: continuous-endpoint response — predicted position/angle at a future reveal after mid-swing occlusion (endpoint-only DV; Pittenger naturalness-rating explicitly deferred)
- [ ] **PEND-04**: paired ground-truth/violation via single parameterized function; θ=0 bit-exact

### Cross-Scenario Analysis Layer (offline Python)

- [ ] **XSCN-01**: `physicsTask/analysis/cross_scenario.py` — offline reader of the widened jsPsych CSV export
- [ ] **XSCN-02**: per-scenario psychometric function (error/detection vs |θ|) fit via `scipy.optimize.curve_fit`, with per-scenario threshold estimates
- [ ] **XSCN-03**: shared comparison axes computed — violation magnitude |θ|, occluded-duration × #hidden dynamic events, endpoint entropy
- [ ] **XSCN-04**: representational-momentum/gravity **baseline correction** — error baseline-corrected against each condition's own θ=0 trials before being treated as violation-detection error
- [ ] **XSCN-05**: raw θ normalized per-scenario before any cross-scenario overlay (never overlay raw-θ curves across scenario boundaries)

### Cross-Cutting Response (differentiator)

- [ ] **XDV-01**: An optional plausibility/causality **rating DV** slot — config-gated, available across scenarios, reusing the `createConfidenceSlider` pattern; off by default so existing trials are unaffected (the design doc's "hallucination-proneness" hook)

## Deferred to Later Milestones

Tracked, not in the v2.0 roadmap.

### v2.1 — Structural & Particle Tier

- **CONT-01**: Containment / cradle / dominoes (multi-body, discrete-derived endpoint) — JS resolver with Python-generate fallback; evaluate pymunk backend
- **FLUID-01**: Fluids (particle tier) — Python taichi PBF/SPH generate → precomputed playback; stream-landing-x response

### v2.2 — Animate Tier

- **ANIM-01**: Weird / animate scenario (scripted trajectory + goal force, homing_gain, uncaused curve/speed change)
- **ANIM-02**: Dual-reference scoring (inertial-extrapolation vs goal-location) in analysis
- **PEND-R1**: Pittenger-faithful naturalness-rating DV for Pendulum (literature-faithful replication)

### Optional / v-future — Tier-2 Realistic 3D

- **TDW-01**: Physion/TDW realistic-3D generator satisfying the same θ/occlusion/endpoint contract (only if benchmark-alignment becomes a goal)

## Out of Scope

Explicitly excluded from v2.0. Documented to prevent scope creep.

| Feature | Reason |
|---------|--------|
| New 2D physics engine (matter.js/planck.js) | Existing hand-rolled engine covers all single-body needs; swap would break JS/Python parity |
| pymunk backend for Pendulum | Analytic closed-form is exact and simpler; pymunk scoped to v2.1 containment/cradle |
| Live in-browser interactive physics beyond disc mode | Precompute-and-playback is the correct pattern (design spec Part 2.2) |
| Rewriting Python `core/engine.py`/`runner.py`/`conditions.py` | JS-native `PHYSICS_MODE='live'` path already bypasses Python at runtime; less risk to leave it untouched |
| A new Michotte-variant / causal-perception task | The existing disc/Michotte block already IS scenario #0 in the generic pipeline (Kominsky variants are its egress/temporal/overlap/mass knobs) |
| Single averaged "physics belief" score across scenarios | Defeats the point of building three dissociable paradigms |
| Unbounded/naturalistic bounce counts | Breaks the controlled 0/1/2 difficulty axis |

## Traceability

Finalized mapping (validated by roadmapper, 2026-07-15 — see `.planning/ROADMAP.md` "Milestone v2.0" section for full phase details, dependencies, and success criteria). Each requirement maps to exactly one phase.

| Requirement | Phase | Status |
|-------------|-------|--------|
| SCEN-01 | Phase 8 — Scenario Abstraction | Pending |
| SCEN-02 | Phase 8 — Scenario Abstraction | Pending |
| SCEN-03 | Phase 8 — Scenario Abstraction | Pending |
| SCEN-04 | Phase 8 — Scenario Abstraction | Pending |
| SCEN-05 | Phase 8 — Scenario Abstraction | Pending |
| SCEN-06 | Phase 8 — Scenario Abstraction | Pending |
| SCEN-07 | Phase 8 — Scenario Abstraction | Pending |
| SCEN-08 | Phase 8 — Scenario Abstraction | Pending |
| BNCE-01 | Phase 9 — Bouncing | Pending |
| BNCE-02 | Phase 9 — Bouncing | Pending |
| BNCE-03 | Phase 9 — Bouncing | Pending |
| BNCE-04 | Phase 9 — Bouncing | Pending |
| BNCE-05 | Phase 9 — Bouncing | Pending |
| BNCE-06 | Phase 9 — Bouncing | Pending |
| BNCE-07 | Phase 9 — Bouncing | Pending |
| XDV-01 | Phase 9 — Bouncing | Pending |
| PROJ-01 | Phase 10 — Projectile / Falling | Pending |
| PROJ-02 | Phase 10 — Projectile / Falling | Pending |
| PROJ-03 | Phase 10 — Projectile / Falling | Pending |
| PROJ-04 | Phase 10 — Projectile / Falling | Pending |
| PROJ-05 | Phase 10 — Projectile / Falling | Pending |
| PEND-01 | Phase 11 — Pendulum / Oscillation | Pending |
| PEND-02 | Phase 11 — Pendulum / Oscillation | Pending |
| PEND-03 | Phase 11 — Pendulum / Oscillation | Pending |
| PEND-04 | Phase 11 — Pendulum / Oscillation | Pending |
| XSCN-01 | Phase 12 — Cross-Scenario Analysis Layer | Pending |
| XSCN-02 | Phase 12 — Cross-Scenario Analysis Layer | Pending |
| XSCN-03 | Phase 12 — Cross-Scenario Analysis Layer | Pending |
| XSCN-04 | Phase 12 — Cross-Scenario Analysis Layer | Pending |
| XSCN-05 | Phase 12 — Cross-Scenario Analysis Layer | Pending |

**Coverage:**
- v2.0 requirements: 30 total
- Mapped to phases: 30
- Unmapped: 0

---
*Requirements defined: 2026-07-15*
*Last updated: 2026-07-15 after v2.0 roadmap creation (traceability finalized, Phases 8–12 mapped and validated)*
