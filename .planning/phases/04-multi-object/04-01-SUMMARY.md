---
phase: 04-multi-object
plan: 01
subsystem: engine
tags: [physics-engine, entity-manager, distractor, seeded-rng, n-body, passthrough-pairs]

# Dependency graph
requires:
  - phase: 02-live-physics-engine
    provides: Engine.step(), PhysicsEntity, Boundary — the N-body infrastructure this extends
provides:
  - EntityManager class builds [cubeA, cubeB, ...distractors, boundary] from normalized config
  - Engine.step() optional passthroughPairs parameter for non-colliding distractor condition
  - generateDistractors() seeded PRNG for reproducible distractor config generation
  - CONFIG.MULTI_OBJECT master toggle and defaults for phase 4
affects:
  - 04-02 trial-plugin — wires EntityManager + generateDistractors into physics-trial.js

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "EntityManager pattern: builds and owns entities array from normalized config dict"
    - "mulberry32 seeded PRNG for deterministic distractor placement across sessions"
    - "passthroughPairs Set keyed by 'nameA:nameB' strings for O(1) collision-skip lookup"
    - "Boundary collision gate: passthroughPairs never skips boundary, only circle-circle"

key-files:
  created:
    - jspsych/src/engine/EntityManager.js
    - jspsych/src/utils/distractor-generator.js
  modified:
    - jspsych/src/engine/Engine.js
    - jspsych/src/engine/index.js
    - jspsych/src/config.js

key-decisions:
  - "cubeB always at entities[1] for true-endpoint capture — enforced in EntityManager constructor"
  - "passthroughPairs defaults to null so all existing Engine.step() calls are backward compatible"
  - "Boundary collisions gated out of passthrough check via !other.obj.includes(BOUND) — distractors always bounce walls"
  - "mulberry32 PRNG chosen: 32-bit, fast, no dependencies, identical output across JS environments"
  - "Overlap check at 1.5x combined radii gives visual clearance at frame 0"
  - "200 rejection-sampling attempts per distractor; uses last position on failure to avoid infinite loop"
  - "CONFIG.MULTI_OBJECT.enabled defaults to false — zero impact on existing trial behavior until opted in"

patterns-established:
  - "EntityManager: always construct via EntityManager(config) in multi-object trials; standard 2-ball trials can also use it with empty distractors array"
  - "Pass em.passthroughPairs as third arg to Engine.step() — null for 2-ball compat, Set for distractor trials"
  - "generateDistractors(n, seed, ballA, ballB) — always pass ballA/ballB so overlap check excludes them"

# Metrics
duration: 6min
completed: 2026-03-29
---

# Phase 4 Plan 01: Multi-Object Infrastructure Summary

**EntityManager class + mulberry32 seeded DistractorGenerator + Engine.step() passthrough pairs — N-body distractor infrastructure with zero impact on existing 2-ball trials**

## Performance

- **Duration:** ~6 min
- **Started:** 2026-03-29T16:43:00Z
- **Completed:** 2026-03-29T16:49:00Z
- **Tasks:** 2
- **Files modified:** 5

## Accomplishments

- EntityManager constructs `[cubeA, cubeB, ...distractors, boundary]` from a single config object; cubeB is always at index 1 for true-endpoint capture
- Engine.step() accepts optional `passthroughPairs` Set (defaults null); boundary collisions are never skipped; all 13 validation scenarios continue at 0.0000e+0 error
- generateDistractors uses mulberry32 PRNG — same seed produces identical configs across calls; rejection sampling with 1.5x radius overlap check ensures no overlaps at frame 0
- CONFIG.MULTI_OBJECT block added with enabled:false master toggle, default_seed:42, and default visual/physical params

## Task Commits

Each task was committed atomically:

1. **Task 1: EntityManager, Engine passthrough, and barrel export** - `53712b1` (feat)
2. **Task 2: DistractorGenerator and CONFIG.MULTI_OBJECT** - `6f338d7` (feat)

**Plan metadata:** (docs commit — see below)

## Files Created/Modified

- `jspsych/src/engine/EntityManager.js` - New class: builds entities array + passthroughPairs from config
- `jspsych/src/utils/distractor-generator.js` - New module: seeded random distractor config generation
- `jspsych/src/engine/Engine.js` - Extended: step() accepts optional passthroughPairs=null parameter
- `jspsych/src/engine/index.js` - Extended: added EntityManager barrel re-export
- `jspsych/src/config.js` - Extended: added CONFIG.MULTI_OBJECT block

## Decisions Made

- cubeB at entities[1] — EntityManager enforces this so the plugin's existing `entities[1]` true-endpoint read works without changes
- passthroughPairs defaults to null — zero behavior change for all existing 2-ball `Engine.step(entities, elapsed)` calls
- `!other.obj.includes(BOUND)` gate in Engine.step — ensures distractors always collide with walls even when passthrough is active
- mulberry32 chosen over Math.random() — deterministic, seed-reproducible, no npm package needed
- 200 retry limit on placement — avoids infinite loop in pathological configs; uses last attempted position as fallback
- CONFIG.MULTI_OBJECT.enabled = false — no existing trial is affected until plan 02 wires it in

## Deviations from Plan

None - plan executed exactly as written.

## Issues Encountered

None.

## User Setup Required

None - no external service configuration required.

## Next Phase Readiness

- EntityManager, Engine passthrough, and DistractorGenerator are ready to be consumed by plan 04-02
- Plan 04-02 will extend physics-trial.js with `distractor_configs` and `distractor_collision_enabled` parameters, wire EntityManager into `liveEntities`, and render distractors on the canvas
- No blockers

---
*Phase: 04-multi-object*
*Completed: 2026-03-29*
