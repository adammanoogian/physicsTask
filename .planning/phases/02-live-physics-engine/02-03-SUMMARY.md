---
phase: 02-live-physics-engine
plan: "03"
subsystem: testing
tags: [physics, validation, node, python, json, engine, dual-mode]

# Dependency graph
requires:
  - phase: 02-live-physics-engine/02-02
    provides: CollisionDetector, OnBounce, solver, Engine JS port
  - phase: 01-precomputed-paths
    provides: physics-trial plugin, coordinate system, canvas rendering

provides:
  - Python CLI (physicstask-generate-refs) generating 13 ground-truth scenarios
  - tests/fixtures/reference_trajectories.json with 120 frames per scenario
  - Node.js validation suite (tests/validate-engine.js) — all 13 pass at 0.0000e+0 error
  - physics-trial plugin dual-mode: precomputed (existing) + live (Engine.step per frame)
  - CONFIG.PHYSICS_MODE toggle ('precomputed' | 'live')

affects:
  - 03-experiment-integration
  - 04-data-export

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "Scenario-driven regression testing: Python generates JSON ground truth, Node.js consumes it"
    - "Bit-for-bit parity: JS engine matches Python at floating-point level (0.0000e+0 error)"
    - "Dual-mode plugin pattern: mode parameter defaults preserve existing behavior"

key-files:
  created:
    - physicsTask/scripts/generate_refs.py
    - tests/fixtures/reference_trajectories.json
    - tests/validate-engine.js
    - tests/package.json
  modified:
    - pyproject.toml
    - jspsych/src/config.js
    - jspsych/src/plugins/physics-trial.js

key-decisions:
  - "Reference generator uses entity_config dict as JSON initial block so JS validator can reconstruct entities directly"
  - "Coordinate transform in live mode: entity.x - 0.5 maps engine [0,1] space to PsychoPy [-0.5,0.5] height units"
  - "Live mode catches transition: ANIMATING→PREDICTING on collision_flag==='catch' OR liveFrameCount>=LIVE_MAX_FRAMES"
  - "mode defaults to 'precomputed' so existing experiment.js is unchanged — zero regressions"
  - "All 13 scenarios achieve 0.0000e+0 error — JS engine is bit-for-bit identical to Python"

patterns-established:
  - "Validation-by-reference: generate JSON from authoritative Python, replay in JS, compare per-frame"
  - "Entity reconstruction from initial config dict: startX/startY/startVx/startVy + types/diameter/overlap/egress/temporal/restitution/density/drag"

# Metrics
duration: 7min
completed: 2026-03-27
---

# Phase 2 Plan 3: Reference Validation and Dual-Mode Plugin Summary

**13-scenario Python→JS validation passing at 0.0000e+0 error; physics-trial plugin extended with live Engine.step() mode behind mode/entity_config parameters**

## Performance

- **Duration:** 7 min
- **Started:** 2026-03-27T08:59:06Z
- **Completed:** 2026-03-27T09:06:01Z
- **Tasks:** 2
- **Files modified:** 7

## Accomplishments

- Python reference generator covers all 8 code paths: baseline, egress (+/-/on-A), overlap (tight/loose), temporal freeze, unequal mass (heavy/light), wall bounce (side/vert), dynamic gravity, combined manipulation
- All 13 JS scenarios match Python with 0.0000e+0 position and velocity error (bit-for-bit identical floating point)
- physics-trial plugin supports live mode via `mode='live'` + `entity_config` parameters; precomputed behavior completely unchanged
- `CONFIG.PHYSICS_MODE: 'precomputed'` toggle added as config-level switch

## Task Commits

Each task was committed atomically:

1. **Task 1: Python reference trajectory generator and validation suite** - `e2da4f6` (feat)
2. **Task 2: Dual-mode toggle in physics-trial plugin** - `b3a57ca` (feat)

**Plan metadata:** (final commit below)

## Files Created/Modified

- `physicsTask/scripts/generate_refs.py` - CLI generating 13 scenarios through Python Engine, writing JSON
- `pyproject.toml` - Added `physicstask-generate-refs` entry point
- `tests/fixtures/reference_trajectories.json` - 13 ground-truth scenarios, 120 frames each (1560 total frames)
- `tests/validate-engine.js` - Node.js validator: reconstructs entities, steps Engine, compares per-frame within tolerance
- `tests/package.json` - `{"type": "module"}` for ES module resolution
- `jspsych/src/config.js` - Added `PHYSICS_MODE: 'precomputed'` to CONFIG object
- `jspsych/src/plugins/physics-trial.js` - Added engine import, mode/entity_config params, live animation branch, mode in trial data

## Decisions Made

- Entity `initial_cfg` in JSON mirrors PhysicsEntity constructor kwargs exactly (startX/startY etc.) so JS validator can call `new PhysicsEntity(cfg.cubeA)` directly — no field mapping needed.
- Coordinate transform applies as `entity.x - 0.5` (not `entity.x / scale - offset`) to match Python runner.py transform.
- Live mode transition to PREDICTING on first ANIMATING frame that detects `collision_flag === 'catch'` OR when `liveFrameCount >= LIVE_MAX_FRAMES` — same condition checked in same frame so no off-by-one.
- `mode` defaults to `'precomputed'` in plugin parameters, not read from `CONFIG.PHYSICS_MODE` at parameter-declaration time, to allow per-trial override.

## Deviations from Plan

None - plan executed exactly as written. All 13 scenarios passed on first validation run.

## Issues Encountered

None — the JS engine from Plan 02-02 was already bit-for-bit correct. The `physicstask-generate-refs` CLI was run as `python -m physicsTask.scripts.generate_refs` because the Scripts directory was not on PATH in the bash shell (Windows User install); the entry point is correctly registered in pyproject.toml.

## User Setup Required

None - no external service configuration required.

## Next Phase Readiness

- Phase 2 complete: JS physics engine validated against Python ground truth at floating-point parity
- Live mode available in physics-trial plugin — experiment.js can pass `mode: 'live', entity_config: {...}` to use
- `CONFIG.PHYSICS_MODE` toggle ready for Phase 3 experiment integration
- No blockers for Phase 3

---
*Phase: 02-live-physics-engine*
*Completed: 2026-03-27*
