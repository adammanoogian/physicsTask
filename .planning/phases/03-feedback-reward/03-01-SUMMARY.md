---
phase: 03-feedback-reward
plan: 01
subsystem: ui
tags: [canvas, jspsych, feedback, scoring, csv, physics-trial]

# Dependency graph
requires:
  - phase: 01-precomputed-paths
    provides: csv-loader.js, config.js, coordinate utilities, physics-trial.js
  - phase: 02-live-physics-engine
    provides: live mode endpoint in physics-trial.js, engine integration
provides:
  - CONFIG.FEEDBACK block with all visual/scoring keys
  - CONFIG.FULL_PATHS_CSV_URL pointing to full_paths.csv
  - loadFullPaths() and extractTrueEndpoints() in csv-loader.js
  - score-tracker.js with persistent score overlay on document.body
  - FeedbackTrialPlugin and createFeedbackTrial() in feedback-trial.js
  - true_endpoint_x/y in physics-trial.js trialData for both precomputed and live modes
affects:
  - 03-02 (wires these modules into experiment.js timeline)
  - plan-04 (end-of-experiment summary can use getTotal/getTrialCount)

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "position:fixed overlay on document.body for UI elements that survive jsPsych cleanup"
    - "Lazy function parameters in jsPsych trial definitions for reading previous trial data"
    - "Endpoint capture pattern: last non-NaN scan of bx/by arrays for precomputed mode"

key-files:
  created:
    - jspsych/src/utils/score-tracker.js
    - jspsych/src/plugins/feedback-trial.js
  modified:
    - jspsych/src/config.js
    - jspsych/src/utils/csv-loader.js
    - jspsych/src/plugins/physics-trial.js

key-decisions:
  - "Score overlay uses document.body.appendChild (not display_element) so it survives jsPsych cleanup between trials"
  - "loadFullPaths does NOT validate row count against CONFIG.NUM_FRAMES (full_paths has ~120 rows, not 300)"
  - "Ghost ball is outlined circle only (arc + stroke, no fill) — visually distinct from solid ball"
  - "Dashed error line (setLineDash [8,6]) connects click position to true endpoint"
  - "true_endpoint_x/y captured at PREDICTING transition in both live and precomputed modes"
  - "createFeedbackTrial uses arrow function parameters (lazy evaluation) for catch_x/y and true endpoints"
  - "Dual-endpoint mode changes PV ball color to pv_endpoint_color; PA ball drawn separately with pa_endpoint_color"

patterns-established:
  - "Feedback infrastructure (modules) built in Plan 01; wired into timeline in Plan 02 — separation of concerns"
  - "Score overlay initScoreOverlay() called by experiment.js after config check, not at module load"

# Metrics
duration: 3min
completed: 2026-03-28
---

# Phase 3 Plan 01: Feedback Infrastructure Summary

**Canvas-based feedback plugin with dashed error line, ghost ball, score overlay on document.body, and true endpoint capture in physics-trial.js for both precomputed and live modes**

## Performance

- **Duration:** 3 min
- **Started:** 2026-03-28T20:53:55Z
- **Completed:** 2026-03-28T20:57:22Z
- **Tasks:** 2
- **Files modified:** 5

## Accomplishments

- Built score-tracker.js with position:fixed overlay that survives jsPsych cleanup, using CONFIG.FEEDBACK.score_max_per_trial and score_scale formula
- Created FeedbackTrialPlugin rendering ghost ball (outlined arc), dashed error line, click crosshair, and "press any key" prompt on canvas
- Extended csv-loader.js with loadFullPaths (no row-count validation) and extractTrueEndpoints (last non-NaN scan)
- Modified physics-trial.js to capture Ball B's true endpoint at PREDICTING transition in both modes

## Task Commits

Each task was committed atomically:

1. **Task 1: Config extension, score tracker, and full_paths loader** - `8537d81` (feat)
2. **Task 2: Feedback trial plugin and live-mode endpoint capture** - `fca3ac4` (feat)

**Plan metadata:** (docs commit follows)

## Files Created/Modified

- `jspsych/src/config.js` - Added CONFIG.FEEDBACK block (11 keys) and CONFIG.FULL_PATHS_CSV_URL
- `jspsych/src/utils/csv-loader.js` - Added loadFullPaths() and extractTrueEndpoints()
- `jspsych/src/utils/score-tracker.js` - New: persistent score overlay, 6 exported functions
- `jspsych/src/plugins/feedback-trial.js` - New: FeedbackTrialPlugin + createFeedbackTrial helper
- `jspsych/src/plugins/physics-trial.js` - Added trueEndpointX/Y capture and trialData fields

## Decisions Made

- Score overlay appended to `document.body` (not `display_element`) so it persists across jsPsych trial boundaries — display_element.innerHTML is cleared between trials
- `loadFullPaths` deliberately does NOT validate row count against CONFIG.NUM_FRAMES because full_paths.csv has ~120 rows (unoccluded paths), not 300
- Ghost ball uses `arc + stroke` with no `fill` call — visually distinct from the solid ball images used during the physics trial
- Dashed line style `setLineDash([8, 6])` chosen for the error line to make it clearly a reference line, not a solid object
- In dual-endpoint mode, PV ball color switches from `ghost_ball_color` to `pv_endpoint_color` so both endpoints have distinct colors
- `createFeedbackTrial` uses arrow functions for all dynamic parameters so the timeline can be built upfront before any trials run
- True endpoint captured at the PREDICTING transition (not at animation end) to get the last visible Ball B position

## Deviations from Plan

None - plan executed exactly as written.

## Issues Encountered

None.

## User Setup Required

None - no external service configuration required.

## Next Phase Readiness

- All four feedback modules are ready to import in experiment.js
- Plan 03-02 wires: initScoreOverlay(), loadFullPaths(), createFeedbackTrial() into the trial timeline
- full_paths.csv must exist at jspsych/resources/full_paths.csv before plan 03-02 runs (check if already copied from physics_v4)

---
*Phase: 03-feedback-reward*
*Completed: 2026-03-28*
