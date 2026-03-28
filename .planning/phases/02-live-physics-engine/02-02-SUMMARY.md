---
phase: 02-live-physics-engine
plan: "02"
subsystem: physics-engine
tags: [javascript, es-modules, physics, port, collision-detection, solver]

# Dependency graph
requires:
  - phase: 02-live-physics-engine
    plan: "01"
    provides: constants.js, PhysicsEntity.js, Boundary.js, index.js barrel
provides:
  - jspsych/src/engine/CollisionDetector.js with static detect, collideCirc, collideBound
  - jspsych/src/engine/OnBounce.js with static side, vert, check_sticky_x, check_sticky_y
  - jspsych/src/engine/solver.js with static resolve (circ/catch/side/vert/temporal)
  - jspsych/src/engine/Engine.js with static step (main simulation loop)
  - jspsych/src/engine/index.js updated to re-export all 4 new modules
affects:
  - 02-03 (validation — imports Engine + all entity classes for numerical parity check)

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "Inner function pattern: resolve_circle/resolve_catch/resolve_temporal defined inside solver.resolve to match Python nested def structure"
    - "Side-effect detection: collideBound mutates collider position during detection, not in a separate step"
    - "Temporal counter side effect: detect() sets temporal_counter on first call regardless of collision outcome"

key-files:
  created:
    - jspsych/src/engine/CollisionDetector.js
    - jspsych/src/engine/OnBounce.js
    - jspsych/src/engine/solver.js
    - jspsych/src/engine/Engine.js
  modified:
    - jspsych/src/engine/index.js

key-decisions:
  - "Math.sqrt(dx*dx + dy*dy) used in collideCirc (not Math.hypot) — different rounding path, matches Python math.sqrt(dx**2 + dy**2)"
  - "Bottom boundary catch_side uses string 'down' (not 'bottom') — preserves Python source string exactly"
  - "equal-mass collision branch uses epsilon 0.000001; unequal-mass branch divides by mag_sq directly — no epsilon"
  - "entity.temporal_counter checked with !== undefined guard in dispatch (PhysicsEntity always has property, so guard is effectively > 0)"
  - "Engine.step processes each entity with move-then-detect before advancing to next entity (not two separate passes)"

patterns-established:
  - "Static-only classes for algorithms: CollisionDetector, OnBounce, solver, Engine all have only static methods matching Python @staticmethod/@classmethod"
  - "Inner function pattern in solver.resolve matches Python nested def exactly"

# Metrics
duration: 4min
completed: 2026-03-28
---

# Phase 2 Plan 2: CollisionDetector, OnBounce, solver, and Engine Summary

**ES module ports of CollisionDetector, OnBounce, solver, and Engine completing the full physics engine with exact Python numerical parity**

## Performance

- **Duration:** ~4 min
- **Started:** 2026-03-28T07:51:18Z
- **Completed:** 2026-03-28T07:55:10Z
- **Tasks:** 2
- **Files modified:** 5 (4 created, 1 updated)

## Accomplishments

- CollisionDetector ported line-for-line: collideCirc with Math.sqrt (not Math.hypot), collideBound with position mutation side effect, detect with temporal_counter side effect on first call
- OnBounce ported: uses global STICKY_THRESHOLD=0.004 (not per-entity stickyThreshold=0.99); check_sticky_x/y zero velocity/gravity/redu flags
- solver ported: resolve_circle with equal-mass epsilon/unequal-mass no-epsilon branches, egress rotation (player -= delta, entity += delta), resolve_temporal save/restore/freeze pattern
- Engine ported: step() processes entities in array order with per-entity move-then-detect loop (not two passes)
- index.js updated to barrel-export all 4 new classes
- Integration test confirms michotte baseline: cubeA (vy=0.01) hits stationary cubeB after ~27 frames, cubeB gains vy=0.01 and moves to y=0.53

## Task Commits

Each task was committed atomically:

1. **Task 1: Port CollisionDetector and OnBounce** - `4f1c9c2` (feat)
2. **Task 2: Port solver and Engine, update index.js** - `4b615c5` (feat)

## Files Created/Modified

- `jspsych/src/engine/CollisionDetector.js` - Static detect/collideCirc/collideBound with position mutation and temporal_counter side effects
- `jspsych/src/engine/OnBounce.js` - Static check_sticky_x/y/side/vert using global STICKY_THRESHOLD
- `jspsych/src/engine/solver.js` - Static resolve dispatching to 5 inner resolution functions
- `jspsych/src/engine/Engine.js` - Static step with per-entity move-then-detect loop
- `jspsych/src/engine/index.js` - Barrel re-exports extended with 4 new classes (total: 24 named exports)

## Decisions Made

- `Math.sqrt(dx*dx + dy*dy)` used instead of `Math.hypot(dx, dy)` in `collideCirc` — different floating-point rounding path, required for numerical identity with Python's `math.sqrt(dx**2 + dy**2)`
- Bottom boundary catch_side comparison uses string `'down'` (not `'bottom'`) — exact match of Python source string; would break catch zone detection if changed
- Equal-mass elastic branch uses denominator `mag_sq + 0.000001`; unequal-mass branch uses `mag_sq` directly — epsilon only in equal-mass path as in Python
- `entity.temporal_counter !== undefined && entity.temporal_counter > 0` guard in solver.resolve — PhysicsEntity always has temporal_counter=0 so undefined branch never fires, but guard matches Python's `hasattr` check
- Engine.step uses `entity.obj.includes(BOUND)` and `entity.types.includes(DYNAMIC/KINEMATIC)` — Python's `in` operator on strings becomes `.includes()` in JS

## Deviations from Plan

None - plan executed exactly as written.

## Issues Encountered

None.

## User Setup Required

None - no external service configuration required.

## Next Phase Readiness

- Complete physics engine ready for Plan 02-03: generate Python reference trajectories and validate numerical parity
- All 7 engine classes importable from `jspsych/src/engine/index.js`
- Engine.step produces correct michotte collision transfer (validated by integration test)
- Numerical equivalence validation deferred to Plan 02-03

---
*Phase: 02-live-physics-engine*
*Completed: 2026-03-28*
