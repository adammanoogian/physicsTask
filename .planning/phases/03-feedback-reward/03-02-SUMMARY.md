---
phase: 03-feedback-reward
plan: 02
subsystem: ui
tags: [jspsych, feedback, scoring, canvas, timeline, dual-endpoint]

# Dependency graph
requires:
  - phase: 03-feedback-reward/03-01
    provides: FeedbackTrialPlugin, createFeedbackTrial, score-tracker.js, loadFullPaths, extractTrueEndpoints, CONFIG.FEEDBACK block
  - phase: 01-precomputed-paths
    provides: csv-loader.js, config.js, experiment.js timeline structure, physics-trial.js
provides:
  - Feedback trials wired into experiment.js (example + 81 main trials)
  - Score overlay shown during main trials, hidden during instructions/surveys/summary
  - Score summary screen before experiment end
  - CONFIG.FEEDBACK.enabled=false produces artifact-free timeline identical to Phase 1/2
  - CONFIG.FEEDBACK.show_score=false hides overlay but feedback trials still appear
  - Dual-endpoint infrastructure ready (labeled PV/PA ghost balls); PA deferred until full_paths_aligned.csv
  - createFeedbackTrial supports static (precomputed) and lazy (live) endpoint modes
affects:
  - 04-deployment (score summary screen, Prolific completion, full experiment flow)

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "Conditional timeline insertion via spread: ...(flag ? [item] : []) keeps timeline clean when disabled"
    - "Zero-duration jsPsychHtmlKeyboardResponse trial (trial_duration:1, choices:[]) as hook for showScore()"
    - "Lazy stimulus function () => template literal evaluates getTotal()/getTrialCount() at trial runtime"
    - "Static vs lazy endpoint sourcing: precomputed uses direct value, live uses arrow function"

key-files:
  created: []
  modified:
    - jspsych/src/experiment.js
    - jspsych/src/plugins/feedback-trial.js

key-decisions:
  - "Feedback trial placed AFTER physics trial and BEFORE confidence slider (physics -> feedback -> slider)"
  - "Zero-duration score_show trial uses trial_duration:1 with choices:[] to avoid jsPsych.NO_KEYS version compatibility issues"
  - "Score summary uses stimulus as arrow function so getTotal()/getTrialCount() called at runtime not build time"
  - "createFeedbackTrial uses static value (not arrow function) for true_endpoint_x/y when precomputed endpoints available — simpler and avoids unnecessary data lookups"
  - "CONFIG.FEEDBACK.dual_endpoint emits console.info (not console.warn) — expected state, not an error"
  - "PV/PA labels rendered in 10px font below each ghost ball (textBaseline: top, offset ghostRadiusPx+3)"

patterns-established:
  - "Dual-endpoint: plugin renders two labeled ghost balls when pa_endpoint_x is non-null; single ball when null"
  - "Score overlay lifecycle: create hidden -> showScore() at main trial start -> hideScore() at summary/exit"

# Metrics
duration: 3min
completed: 2026-03-28
---

# Phase 3 Plan 02: Feedback Wiring Summary

**Feedback trials, score overlay lifecycle, and score summary wired into experiment.js timeline; dual-endpoint infrastructure ready with PV/PA labels pending full_paths_aligned.csv**

## Performance

- **Duration:** 3 min
- **Started:** 2026-03-28T21:00:56Z
- **Completed:** 2026-03-28T21:04:17Z
- **Tasks:** 2
- **Files modified:** 2

## Accomplishments

- Wired feedback trials after every physics trial (example + 81 main) gated by CONFIG.FEEDBACK.enabled
- Score overlay lifecycle: initScoreOverlay(false) at build time, showScore() via zero-duration trial before main loop, hideScore() at score summary and fullscreen exit
- Score summary screen shows getTotal()/getTrialCount() using lazy stimulus function evaluated at runtime
- createFeedbackTrial refactored: uses static endpoint values when trueEndpoints array is provided (precomputed mode), falls back to lazy arrow function for live mode
- Dual-endpoint: PV/PA ghost ball labels added in 10px font below each ball; CONFIG.FEEDBACK.dual_endpoint emits console.info about missing PA data
- CONFIG.FEEDBACK.enabled=false: zero network requests, zero DOM elements, zero timeline entries — clean disable

## Task Commits

Each task was committed atomically:

1. **Task 1: Wire feedback into experiment timeline with config toggles** - `1fde642` (feat)
2. **Task 2: Dual-endpoint support and createFeedbackTrial enhancement** - `ecfdc2f` (feat)

**Plan metadata:** (docs commit follows)

## Files Created/Modified

- `jspsych/src/experiment.js` - Added imports (FeedbackTrialPlugin, createFeedbackTrial, score-tracker, loadFullPaths, extractTrueEndpoints); conditional full_paths.csv loading; score overlay init; feedback in example block; score_show trial; feedback in main loop; score summary screen; hideScore on fullscreen exit
- `jspsych/src/plugins/feedback-trial.js` - createFeedbackTrial: static vs lazy endpoint sourcing, dual_endpoint console.info, DUAL-ENDPOINT NOTE comment; plugin: PV/PA labels below ghost balls

## Decisions Made

- Feedback trial order in instruction block: physics trial -> feedback -> confidence slider (not physics -> slider -> feedback)
- Zero-duration score_show uses `trial_duration: 1` with `choices: []` rather than `jsPsych.NO_KEYS` to avoid jsPsych 8.x compatibility issues
- Score summary `stimulus` uses arrow function so `getTotal()` / `getTrialCount()` are evaluated when the trial runs, not when the timeline is built
- `createFeedbackTrial` passes static values (not arrow functions) for `true_endpoint_x/y` when precomputed endpoints exist — no need for lazy evaluation when values are known at build time
- `CONFIG.FEEDBACK.dual_endpoint` uses `console.info` (not `console.warn`) — dual_endpoint=true is a valid expected state, not an error condition

## Deviations from Plan

None - plan executed exactly as written.

## Issues Encountered

None.

## User Setup Required

None - no external service configuration required.

## Next Phase Readiness

- Phase 3 (Feedback & Reward) is complete — all feedback infrastructure and wiring done
- Phase 4 (Deployment) can proceed: full experiment flow is wired, score summary shows before experiment end
- full_paths.csv must exist at jspsych/resources/full_paths.csv for precomputed true endpoints (will 404 gracefully otherwise)
- full_paths_aligned.csv integration deferred to future work: when available, update createFeedbackTrial to load and pass pa_endpoint_x/y

---
*Phase: 03-feedback-reward*
*Completed: 2026-03-28*
