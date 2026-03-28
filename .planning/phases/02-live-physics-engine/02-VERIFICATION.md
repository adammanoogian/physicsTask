---
phase: 02-live-physics-engine
verified: 2026-03-28T08:13:05Z
status: gaps_found
score: 2/3 must-haves verified
gaps:
  - truth: "An experiment config toggle switches between precomputed and live modes, and the participant experience is identical in both modes"
    status: failed
    reason: "CONFIG.PHYSICS_MODE toggle exists in config.js but experiment.js never reads it. All 81 physics trials in buildTimeline() are constructed without a mode parameter and without entity_config, so they always run in precomputed mode regardless of the toggle value."
    artifacts:
      - path: "jspsych/src/config.js"
        issue: "PHYSICS_MODE declared at line 66 but never consumed by experiment.js"
      - path: "jspsych/src/experiment.js"
        issue: "Physics trial objects at lines 218-230 omit mode and entity_config parameters entirely. No code reads CONFIG.PHYSICS_MODE."
    missing:
      - "experiment.js must read CONFIG.PHYSICS_MODE and pass mode: live when the value is live"
      - "experiment.js must supply entity_config to each trial when mode is live"
      - "The wiring from config toggle to actual trial mode is absent -- changing PHYSICS_MODE to live currently has zero effect"
---

# Phase 2: Live Physics Engine Verification Report

**Phase Goal:** The experiment can run physics simulations in the browser that produce trajectories numerically identical to the Python engine
**Verified:** 2026-03-28T08:13:05Z
**Status:** gaps_found
**Re-verification:** No -- initial verification

## Goal Achievement

### Observable Truths

| # | Truth | Status | Evidence |
|---|-------|--------|---------|
| 1 | Validation suite runs all reference trajectories through JS engine and every frame position matches Python output within +/-0.001 normalized units | VERIFIED | node tests/validate-engine.js ran live: all 13 scenarios pass at 0.0000e+0 position error |
| 2 | A trial can run in live mode where Engine.step() computes ball positions each frame | VERIFIED | physics-trial.js lines 335-369: complete live-mode branch with Engine.step() per rAF frame, coordinate transform entity.x - 0.5, transition to PREDICTING on collision_flag===catch or LIVE_MAX_FRAMES |
| 3 | An experiment config toggle switches between precomputed and live modes, and the participant experience is identical in both modes | FAILED | CONFIG.PHYSICS_MODE exists in config.js (line 66) but experiment.js constructs all 81 physics trials without mode or entity_config. Changing the toggle has zero effect. |

**Score:** 2/3 truths verified

### Required Artifacts

| Artifact | Expected | Status | Details |
|----------|----------|--------|---------|
| jspsych/src/engine/constants.js | Engine constants (fps, gravity, bounds) | VERIFIED | 30 lines, all constants exported |
| jspsych/src/engine/PhysicsEntity.js | Gravity, drag, position/velocity state | VERIFIED | 129 lines, full gravity() method, mass = density * diameter squared |
| jspsych/src/engine/Boundary.js | World boundary with catch_side support | VERIFIED | 45 lines, getTop/Left/Right/Bottom, catch_side parameter |
| jspsych/src/engine/CollisionDetector.js | Circle-circle and circle-boundary detection | VERIFIED | 65 lines, uses Math.sqrt not Math.hypot for float parity |
| jspsych/src/engine/OnBounce.js | Side and vertical bounce resolution | VERIFIED | 54 lines, STICKY_THRESHOLD 0.004 (global constant, not per-entity) |
| jspsych/src/engine/solver.js | Full collision resolution dispatch | VERIFIED | 150 lines, all 4 collision types, temporal and egress handled |
| jspsych/src/engine/Engine.js | Main step() loop | VERIFIED | 50 lines, iteration order matches Python exactly |
| jspsych/src/engine/index.js | Barrel exports | VERIFIED | Re-exports all 6 modules plus all constants |
| tests/validate-engine.js | Node.js validation runner | VERIFIED | 171 lines, reconstructs entities from JSON initial_cfg, steps Engine, compares per-frame |
| tests/fixtures/reference_trajectories.json | 13 scenarios x 120 frames ground truth | VERIFIED | 30,192 lines, 13 scenarios, tolerance: 0.001 |
| tests/package.json | ES module config for Node | VERIFIED | type: module -- required for import syntax |
| physicsTask/scripts/generate_refs.py | Python CLI generating reference data | VERIFIED | 432 lines, 13 scenarios covering all code paths |
| jspsych/src/plugins/physics-trial.js | Dual-mode plugin | VERIFIED (live branch present) | mode + entity_config params declared; live branch at lines 154-159 and 335-396 |
| jspsych/src/config.js | PHYSICS_MODE toggle | PARTIAL | Toggle declared at line 66 but nothing in experiment.js reads it |

### Key Link Verification

| From | To | Via | Status | Details |
|------|----|-----|--------|---------|
| validate-engine.js | jspsych/src/engine/index.js | ES import line 18 | WIRED | import { Engine, PhysicsEntity, Boundary } |
| validate-engine.js | tests/fixtures/reference_trajectories.json | readFileSync line 25 | WIRED | Loads, parses, iterates all 13 scenarios |
| Engine.step() | CollisionDetector.detect() | import + call line 41 | WIRED | Called per entity pair each step |
| Engine.step() | solver.resolve() | import + call line 44 | WIRED | Called on each detected collision |
| solver.resolve() | OnBounce.side/vert() | import + dispatch lines 145-148 | WIRED | All 4 collision types dispatched |
| physics-trial.js live branch | Engine.step() | import line 25 call line 346 | WIRED | Called each rAF frame in ANIMATING phase |
| physics-trial.js live branch | PhysicsEntity constructor | import line 25 call lines 156-157 | WIRED | Entities built from entity_config at trial start |
| CONFIG.PHYSICS_MODE | experiment.js trial construction | -- | NOT_WIRED | experiment.js never reads CONFIG.PHYSICS_MODE |
| experiment.js trials | live mode code path | -- | NOT_WIRED | All PhysicsTrialPlugin nodes in buildTimeline() lack mode and entity_config |

### Anti-Patterns Found

| File | Line | Pattern | Severity | Impact |
|------|------|---------|----------|--------|
| jspsych/src/plugins/physics-trial.js | 257 | return null | Info | Legitimate -- getClickedName returns null for no hit, not a stub |
| jspsych/src/config.js | 11 | placeholder values comment | Info | CANVAS_WIDTH/HEIGHT overwritten at runtime -- not a stub |

No blocker anti-patterns in implemented files.

### Human Verification Required

None required for the gap identified. The missing wiring is programmatically confirmed absent.

Visual fidelity of live-mode animation (Truth 2 sub-criterion: visually indistinguishable from precomputed playback) would require a human tester, but is blocked by the unresolved wiring gap in Truth 3.

### Gaps Summary

The phase delivers a structurally complete live physics engine and a fully passing validation suite. The engine achieves bit-for-bit parity with Python across all 13 reference scenarios (0.0000e+0 error confirmed by live run of node tests/validate-engine.js). The physics-trial plugin contains a correct live-mode branch implementing Engine.step() per frame, coordinate transform, entity construction from config, and state machine transitions.

The single blocking gap is the absent wiring between CONFIG.PHYSICS_MODE and experiment.js. The toggle was added to config.js (line 66) but the experiment timeline builder does not read it. All 81 physics trial nodes in buildTimeline() are constructed without a mode parameter and without entity_config, causing them to default to precomputed mode unconditionally. As a result:

- Setting CONFIG.PHYSICS_MODE = live has zero effect on any trial
- The live-mode engine code path in physics-trial.js is never reached through the normal experiment flow
- Success criterion 3 (config toggle controls participant experience) cannot be satisfied in the current state

The required fix in experiment.js: read CONFIG.PHYSICS_MODE and, when it equals live, pass mode: live plus entity_config (derived from trial metadata or a config-level default entity template) on each PhysicsTrialPlugin trial node.

---

_Verified: 2026-03-28T08:13:05Z_
_Verifier: Claude (gsd-verifier)_
