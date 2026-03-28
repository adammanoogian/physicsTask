---
phase: 02-live-physics-engine
plan: "01"
subsystem: physics-engine
tags: [javascript, es-modules, physics, port, constants, classes]

# Dependency graph
requires:
  - phase: 01-precomputed-paths
    provides: jspsych/ project skeleton with ES module package.json
provides:
  - jspsych/src/engine/constants.js with 18 named constants (IEEE 754 bit-identical to Python)
  - jspsych/src/engine/PhysicsEntity.js default-export class with instance-computed physics
  - jspsych/src/engine/Boundary.js default-export class with world-edge position helpers
  - jspsych/src/engine/index.js barrel re-exporting all engine modules
affects:
  - 02-02 (CollisionDetector, OnBounce, solver, Engine — all depend on these classes)
  - 02-03 (Engine integration — uses PhysicsEntity + Boundary instances)

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "Config-object constructor pattern: constructor({ param = default } = {}) matching Python keyword-arg style"
    - "Instance-computed physics: each PhysicsEntity computes mass/gravity/tv from own diameter, not global constants"
    - "ES module named exports for constants, default exports for classes"
    - "Barrel index.js aggregates all engine exports for single import point"

key-files:
  created:
    - jspsych/src/engine/constants.js
    - jspsych/src/engine/PhysicsEntity.js
    - jspsych/src/engine/Boundary.js
    - jspsych/src/engine/index.js
  modified: []

key-decisions:
  - "PhysicsEntity uses its own diameter for mass/tv computation, not global BOX_SIZE — diameter=0.125 gives mass=0.0271875, not 0.0696"
  - "gravity() uses this.stickyThreshold (0.99 instance default), not global STICKY_THRESHOLD (0.004); the latter is used by OnBounce"
  - "** exponentiation operator used (not Math.pow) to match Python ** IEEE 754 behaviour"
  - "Boundary.widthLimit/heightLimit = X_BOUND/Y_BOUND = 1; getLeft/getBottom return literal 0 (not 0 * limit)"

patterns-established:
  - "Config-object pattern: all engine classes use ({ key = default } = {}) constructors for Python keyword-arg parity"
  - "Import fps and Y_BOUND only in PhysicsEntity; import BOUND/X_BOUND/Y_BOUND only in Boundary — minimal coupling"

# Metrics
duration: 3min
completed: 2026-03-27
---

# Phase 2 Plan 1: Engine Constants and Foundation Classes Summary

**ES module ports of engine.py constants and PhysicsEntity/Boundary classes with instance-specific physics computations numerically identical to Python**

## Performance

- **Duration:** ~3 min
- **Started:** 2026-03-28T07:45:26Z
- **Completed:** 2026-03-28T07:48:13Z
- **Tasks:** 2
- **Files modified:** 4 (all created)

## Accomplishments
- 18 named constants ported from engine.py lines 21-47 with IEEE 754 bit-identity (MAP_GRAVITY=0.0016333333333333334, MASS=0.06960000000000001, TV=0.0404145188432738)
- PhysicsEntity class computes instance-specific mass/tv/gravity from own diameter (diameter=0.125 → mass=0.0271875, NOT global MASS=0.0696)
- gravity() method ported line-for-line from engine.py lines 142-166, uses instance stickyThreshold=0.99
- Boundary class with correct world-edge position helpers (0,0 to 1,1) and catch_side support

## Task Commits

Each task was committed atomically:

1. **Task 1: Create constants.js and index.js barrel** - `6f8b8d5` (feat)
2. **Task 2: Port PhysicsEntity and Boundary classes** - `1099f9f` (feat)

## Files Created/Modified
- `jspsych/src/engine/constants.js` - 18 named exports: entity type strings + physics constants
- `jspsych/src/engine/index.js` - Barrel re-exporting all engine modules (constants + PhysicsEntity + Boundary)
- `jspsych/src/engine/PhysicsEntity.js` - Default export: physics entity with config-object constructor, position helpers, gravity()
- `jspsych/src/engine/Boundary.js` - Default export: world boundary with config-object constructor, position helpers

## Decisions Made
- PhysicsEntity computes its own mass as `density * diameter^2` (overwrites the `mass` constructor parameter), identical to Python line 106. This means different-sized entities have physically correct different masses.
- gravity() uses `this.stickyThreshold` (default 0.99) for the "stick at bottom" check — different from `STICKY_THRESHOLD` (0.004) which OnBounce uses for post-bounce damping.
- Used `**` exponentiation operator throughout to match Python's `**` operator bit-exactly in IEEE 754 double precision.

## Deviations from Plan

None - plan executed exactly as written.

## Issues Encountered

None.

## User Setup Required

None - no external service configuration required.

## Next Phase Readiness
- Foundation classes ready for Plan 02-02: CollisionDetector, OnBounce, solver, Engine
- All imports from './constants.js' established; import patterns consistent
- index.js barrel already structured to accept future exports (CollisionDetector, OnBounce, solver, Engine)

---
*Phase: 02-live-physics-engine*
*Completed: 2026-03-27*
