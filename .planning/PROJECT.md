# physicsTask — jsPsych Web Experiment

## What This Is

A **scenario-generic physical-prediction platform** for online behavioral research. It began as a single Michotte launching task (occluded collision → endpoint prediction) with a Python generator (`physicsTask/`) and a numerically-equivalent jsPsych web experiment (`jspsych/`). It is now generalizing into a plug-in architecture where many physical scenarios — bouncing, projectile, pendulum, containment, fluids, animacy — share one world frame, one paired ground-truth/violation rollout principle, one parameter vocabulary, one output schema, and one continuous-endpoint action space. Each scenario is a small pluggable generator; presentation and response collection stay in jsPsych, with Python used only to precompute rollouts for scenarios that can't be simulated faithfully in-browser.

## Core Value

Every scenario must expose **continuously parameterized physics and its violations, paired with a matched physics-correct counterfactual** — a violation vector θ where θ=0 reproduces the ground-truth rollout bit-for-bit, and the visible pre-occlusion history is identical between ground-truth and violation. This paired-rollout principle (currently PV vs PA) is what makes every scenario scorable and comparable; if a generator can't turn the knobs continuously with a θ=0 control, it isn't a valid stimulus source.

## Requirements

### Validated

<!-- Shipped and confirmed valuable (v1.0 milestone, Phases 1-7). -->

- [x] Python physics engine (PhysicsEntity, Boundary, CollisionDetector, solver, Engine) + configurable-condition runner + CSV/NPY output — v1.0
- [x] jsPsych 7.x web experiment replicating the PsychoPy Michotte task with precomputed-path playback — Phase 1
- [x] Live in-browser JS physics engine, numerically identical to Python (0.0 error on all validation scenarios) — Phase 2
- [x] Post-trial feedback + reward system with PV/PA bias-scalar manipulation — Phases 3, 5
- [x] Multi-object (N-ball) extension with independent physics per entity — Phase 4
- [x] Config-gated radial "disc" arena (ARENA_MODE = rect | disc) with angular exit-point response + DVA scaling — Phase 6 (5/6 plans; 06-06 timeline wiring/UAT outstanding)
- [x] Adaptive susceptibility measurement: discrete reference-discrimination + per-condition staircase/PSE — Phase 7
- [x] Surveys converted (PIS, consent, demographics, PDI, SPQ-BRU, CAPE, debrief); JATOS/Prolific hosting — Phase 1

### Active

<!-- Current scope: v2.0 Scenario-Generic Platform. Building toward these. -->

- [ ] Scenario abstraction in jsPsych — a `SCENARIO` selector + pluggable generator layer parallel to `ARENA_MODE`, with a widened θ/data schema and a regression gate (rect + disc unchanged)
- [ ] Engine hooks for single-body scenarios (wall restitution + reflection_deg, force-field-during-occlusion, analytic pivot constraint)
- [ ] Bouncing scenario (single body) — restitution_mult, reflection_deg, gravity_mult
- [ ] Projectile scenario (single body) — gravity_mult, drift_accel, exaggerated drag
- [ ] Pendulum scenario (constrained body) — period_mult, anti-damping, phase inversion
- [ ] Cross-scenario analysis layer — psychometric function (error/detection vs |θ|) comparable across scenarios

### Out of Scope

<!-- Explicit boundaries. Includes reasoning to prevent re-adding. -->

- Mobile app — web-first, responsive but not native
- Real-time multiplayer — single-participant experiment only
- Tier-2 realistic 3D (Physion/TDW) — deliberate later add, only if benchmark-alignment becomes a goal; not a dependency
- Structural (containment/cradle) + particle (fluids) scenarios — deferred to v2.1 (multi-body + Python-generate tier)
- Animate scenario + dual-reference scoring — deferred to v2.2
- Rewriting the analysis pipeline — new scenarios widen the schema additively; existing S01-S10 scripts stay valid

## Context

- The Python `physicsTask` package (v1.0.0) is the authoritative physics implementation
- The experiment studies Michotte's launching effect with physics manipulations
- Participants predict where Ball B will land after an occluded collision
- Current experiment runs via PsychoPy/Pavlovia; jsPsych migration enables broader online deployment
- Physics uses normalized height coordinates centered at (0,0), range ~[-0.5, 0.5]
- 120 frames per trial at 60fps, with occlusion midpoint between collision and catch
- Surveys: PIS, consent, demographics, PDI, SPQ-BRU, CAPE, debrief
- Data pipeline expects specific column formats (mouse.x, mouse.y arrays per frame, etc.)

## Constraints

- **Numerical equivalence**: JS engine must match Python to within ±0.001 normalized units per frame
- **Data compatibility**: Output must work with existing S01_01_extract_raw_data.py pipeline
- **Directory structure**: JS code in `jspsych/` subdirectory, Python in `physicsTask/`
- **jsPsych version**: 7.x (plugin API)
- **Browser targets**: Chrome, Firefox, Safari — must handle rAF timing differences
- **Coordinate system**: Height-normalized units, Y-up in physics, Y-down on canvas

## Current Milestone: v2.0 Scenario-Generic Platform + Single-Body Tier

**Goal:** Generalize the single Michotte task into a plug-in scenario architecture (in jsPsych), then prove the generic contract with the three single-body physical scenarios that validate it fastest.

**Codebase strategy:** jsPsych-first. If a scenario can be simulated faithfully in-browser, build it live in JS; if not (or if it would force physics concessions), generate its rollout in Python and present it through the existing precomputed-playback path, collecting the continuous-endpoint click natively.

**Target features:**
- Scenario abstraction / "Phase 0" refactor in jsPsych — SCENARIO selector + generator layer + engine hooks + widened schema (Phase 8)
- Bouncing scenario — validates the whole generic path fastest (Phase 9)
- Projectile scenario (Phase 10)
- Pendulum scenario (Phase 11)
- Cross-scenario analysis / psychometric layer (Phase 12)

**Later milestones (sketched, not locked):** v2.1 Structural & Particle Tier (containment/cradle + fluids, Python-generate where needed); v2.2 Animate Tier + hallucination-rating hook; optional Tier-2 Physion/TDW realistic 3D.

**Source spec:** `~/Downloads/physicsTask_scaling_design.md` (Design spec v2, July 2026).

## Key Decisions

| Decision | Rationale | Outcome |
|----------|-----------|---------|
| JS code in `jspsych/` subdirectory | Keep both implementations in one repo for synchronized upgrades | -- Pending |
| jsPsych 7.x | Current stable version with plugin API | -- Pending |
| Port physics, don't wrap Python | Browser-native execution, no server dependency for live mode | -- Pending |
| Precomputed mode first, then live | Derisks experiment delivery — Phase 1 works without JS engine | ✓ Good |
| v2.0 is jsPsych-first; Python only for scenarios that can't simulate faithfully in-browser | Reuses the existing precomputed-playback path as the Python→online "wrapper"; avoids a second live engine | — Pending |
| `SCENARIO` selector modeled on the existing `ARENA_MODE` gating pattern | Codebase already proved config-gated additive scenarios (rect/disc); reuse the discipline | — Pending |
| Scenario tiers split across milestones (single-body v2.0 → structural/particle v2.1 → animate v2.2) | Single-body scenarios are near-free after the abstraction; particle/structural need new subsystems | — Pending |

---
*Last updated: 2026-07-15 after milestone v2.0 initialization*
