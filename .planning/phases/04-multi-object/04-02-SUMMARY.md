---
phase: 04-multi-object
plan: "02"
subsystem: experiment
tags: [physics-trial, distractor-rendering, multi-object, timeline, instruction-screen]

# Dependency graph
requires:
  - phase: 04-01
    provides: EntityManager, Engine passthrough pairs, DistractorGenerator, CONFIG.MULTI_OBJECT
provides:
  - Distractor rendering inside physics-trial.js showBalls block (occlusion-aware)
  - N-body live physics mode via EntityManager for multi-object trials
  - Distractor instruction screen wired into experiment timeline
  - Practice trial with distractor config
  - Per-trial distractor configs (seed, count, radius) in trial parameter objects
  - Passthrough-by-default for distractor-to-A/B and distractor-to-distractor collisions
affects: [deployment, data-collection]

# Tech tracking
tech-stack:
  added: []
  patterns:
    - drawDistractor inside showBalls block — distractors disappear during occlusion, appear on reveal
    - EntityManager for N-body live mode; manual 2-ball construction preserved for backward compatibility
    - Spread pattern ...(flag ? [...] : []) for zero-artifact conditional timeline nodes
    - Per-trial PRNG seed as default_seed + trial_index for reproducible but per-trial-varying distractor configs

key-files:
  created: []
  modified:
    - jspsych/src/plugins/physics-trial.js
    - jspsych/src/experiment.js
    - jspsych/src/engine/EntityManager.js

key-decisions:
  - "drawDistractor inside showBalls block so distractors disappear during occlusion and reappear on ball reveal"
  - "EntityManager used for multi-object live mode; manual entity construction preserved for backward-compatible 2-ball mode"
  - "Distractor-to-distractor passthrough always on; distractor-to-A/B passthrough on by default (user-requested post-checkpoint)"
  - "Per-trial seed (default_seed + trial_index) for reproducible but varying distractor configs across trials"
  - "Spread pattern ...(flag ? [...] : []) for conditional timeline nodes — avoids null/undefined artifacts in jsPsych timeline"

patterns-established:
  - "Conditional timeline nodes: ...(flag ? [node] : []) spread pattern"
  - "Distractor rendering: always inside showBalls guard so occlusion applies uniformly"

# Metrics
duration: 8min
completed: 2026-04-04
---

# Phase 4 Plan 02: Distractor Rendering and Timeline Wiring Summary

**Distractor balls rendered inside physics-trial.js occlusion block, wired into experiment timeline with instruction screen, practice trial, and per-trial seed/count/radius configs; passthrough-by-default for all distractor-ball collisions**

## Performance

- **Duration:** ~8 min
- **Started:** 2026-04-04
- **Completed:** 2026-04-04
- **Tasks:** 3 (2 auto + 1 checkpoint:human-verify)
- **Files modified:** 3

## Accomplishments

- Extended physics-trial.js to render distractor balls in both precomputed and live modes, placing draw calls inside the showBalls block so distractors obey the same occlusion gating as cubeA/cubeB
- Switched live-physics path to EntityManager-based N-body simulation when CONFIG.MULTI_OBJECT.enabled is true, preserving manual 2-ball construction for all existing trials
- Wired distractor instruction screen and practice trial into experiment.js timeline using spread conditional pattern; added per-trial distractor config fields (seed, count, radius) to trial parameter objects

## Task Commits

Each task was committed atomically:

1. **Task 1: Extend physics-trial.js with distractor rendering** - `97f0876` (feat)
2. **Task 2: Wire distractor instruction screen, practice trial, and per-trial configs** - `35d0419` (feat)
3. **Task 3: Checkpoint human-verify (approved)** - no additional commit
4. **Post-checkpoint: Distractors pass through all balls by default** - `45b1b0c` (fix)

## Files Created/Modified

- `jspsych/src/plugins/physics-trial.js` - Added distractor draw loop inside showBalls block; N-body EntityManager path for live mode
- `jspsych/src/experiment.js` - Instruction screen and practice trial wired with spread conditional; per-trial distractor configs added
- `jspsych/src/engine/EntityManager.js` - Minor adjustments to support passthrough pair construction from trial config

## Decisions Made

- **drawDistractor placement:** Placed inside the `showBalls` guard block so distractor visibility is gated identically to cubeA/cubeB occlusion — distractors vanish during occlusion window and reappear on reveal.
- **EntityManager vs manual construction:** EntityManager only activated when `CONFIG.MULTI_OBJECT.enabled` is true. The existing 2-ball manual construction path is untouched, preserving backward compatibility for all pre-existing trial types.
- **Passthrough defaults:** Distractor-to-distractor passthrough is always on. Distractor-to-A/B passthrough defaults to on (user-requested after checkpoint — matches physical intuition that distractors are "ghost" objects that don't interact with the target balls).
- **Per-trial seed:** Each trial's distractor configuration uses `default_seed + trial_index` so configurations are reproducible and vary across trials without needing explicit per-trial seed values in the data file.
- **Spread conditional pattern:** `...(flag ? [node] : [])` used for conditional timeline nodes rather than `flag ? node : null` to avoid jsPsych treating null entries as no-ops with potential side effects.

## Deviations from Plan

None - plan executed exactly as written. The passthrough default change (`45b1b0c`) was a user-requested post-checkpoint modification, not a deviation.

## Issues Encountered

None.

## User Setup Required

None - no external service configuration required.

## Next Phase Readiness

- All 4 phases complete. The multi-object distractor system is fully wired.
- Remaining pre-deployment task: replace `'COMPLETION_CODE'` placeholder in `experiment.js` `on_finish` with real Prolific completion code.
- Potential follow-up: fix feedback/reward display for prediction distance (tracked in pending todos).

---
*Phase: 04-multi-object*
*Completed: 2026-04-04*
