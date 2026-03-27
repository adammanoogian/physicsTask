---
phase: 01-precomputed-paths
plan: "05"
subsystem: ui
tags: [jspsych, experiment-timeline, no-bundler, es-modules, script-tags, browser-build, prolific, sona]

# Dependency graph
requires:
  - phase: 01-precomputed-paths
    plan: "01"
    provides: project scaffold, config.js, coordinates.js utilities
  - phase: 01-precomputed-paths
    plan: "02"
    provides: csv-loader.js (loadAllTrialData, loadPaths, loadMetadata)
  - phase: 01-precomputed-paths
    plan: "03"
    provides: physics-trial.js (PhysicsTrialPlugin, createConfidenceSlider)
  - phase: 01-precomputed-paths
    plan: "04"
    provides: survey-trials.js (initSurveyTrials, makeSurveyTrial)

provides:
  - jspsych/src/experiment.js — full async timeline assembly, jsPsych init, URL param capture, error handling
  - jspsych/index.html — all script tags for no-bundler setup, jsPsych browser builds, CSS links

affects:
  - Phase 2 onwards — this is the final integration plan for Phase 1; experiment is now runnable end-to-end

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "No-bundler browser build pattern: script tags load index.browser.js builds exposing globals (jsPsychPreload, jsPsychFullscreen, etc.)"
    - "jsPsych = jsPsychModule alias: inline script after jspsych browser build sets window.jsPsych = jsPsychModule so ES module plugins can access jsPsych.ParameterType"
    - "Parallel async init: loadAllTrialData and initSurveyTrials called via Promise.all for fast startup"
    - "instructionAttempts counter incremented inside loop_function (not inside timeline) — survives across iterations"

key-files:
  created:
    - jspsych/src/experiment.js
  modified:
    - jspsych/index.html

key-decisions:
  - "window.jsPsych = jsPsychModule alias required: browser build exposes jsPsychModule namespace but custom ES-module plugins use jsPsych.ParameterType — alias added as inline script between jspsych load and plugin script tags"
  - "Promise.all([loadAllTrialData, initSurveyTrials]) — both are async and independent, loading in parallel reduces startup time"
  - "Prolific completion code kept as 'COMPLETION_CODE' placeholder — must be replaced before deployment"
  - "window.innerWidth/innerHeight used at timeline build time for canvas dimensions — sufficient for no-resize desktop experiments"
  - "path_number resolved from metadata[i].path_number with fallback to trial index i — defensive against missing metadata rows"

patterns-established:
  - "Pattern: async buildTimeline() wraps all async loading; .then(jsPsych.run).catch(display error) pattern"
  - "Pattern: instructionAttempts counter declared outside instructionBlock, incremented in loop_function — persists across loop iterations"
  - "Pattern: cue reminders inserted as flat timeline nodes via CONFIG.CUE_REMINDER_TRIALS.includes(i) check in for-loop — simpler than conditional_function"

# Metrics
duration: 3min
completed: 2026-03-27
---

# Phase 1 Plan 05: Experiment Timeline Assembly Summary

**Full jsPsych experiment wired end-to-end: async timeline loads precomputed CSV paths + 7 SurveyJS surveys, runs 81 physics trials with confidence sliders and cue reminders at indices 10/30/50/73, captures Prolific/SONA URL params, downloads CSV on_finish**

## Performance

- **Duration:** 3 min
- **Started:** 2026-03-27T09:40:31Z
- **Completed:** 2026-03-27T09:43:28Z
- **Tasks:** 2 of 2 (human verification complete)
- **Files modified:** 2

## Accomplishments

- `experiment.js` (260 lines): async timeline assembly connecting all Phase 1 components; instruction loop with 3-retry limit and 'g'/' '/'r' key handling; 81-trial main block with per-trial cue reminders and confidence sliders; CSV download on_finish; Prolific redirect
- `index.html` (43 lines): updated with browser-build script tags for all 5 plugins (preload, fullscreen, html-keyboard-response, html-slider-response, survey) plus survey.css; inline `window.jsPsych = jsPsychModule` alias for ES module plugin compatibility
- URL parameter capture: PROLIFIC_PID, STUDY_ID, SESSION_ID, sona_id stored in jsPsych data properties at startup
- Error handling: `.catch()` on buildTimeline displays user-friendly error with stack trace if CSV loading or any init step fails

## Task Commits

1. **Task 1: Assemble main experiment timeline and update index.html** - `5808a56` (feat)

*Task 2 (human-verify): Approved with fixes — catch zone active during animation, continuous slider (0-1000 range), BALL_DIAMETER config. Commit: 5a2c9ed.*

## Files Created/Modified

- `jspsych/src/experiment.js` — Main experiment file: jsPsych init, URL param capture, async timeline builder, error handling. 260 lines.
- `jspsych/index.html` — Updated: all jsPsych browser-build script tags, survey CSS, inline jsPsych alias script. 43 lines.

## Decisions Made

- `window.jsPsych = jsPsychModule` alias: the jspsych browser build exposes the module namespace as `jsPsychModule` and sets `window.jsPsych` to a migration shim (without `ParameterType`). The custom ES-module `physics-trial.js` uses `jsPsych.ParameterType` in its static `info` — so the alias is required. Added as inline script immediately after jspsych core, before any plugin script tags.
- `Promise.all` for parallel loading: `loadAllTrialData` (CSV fetch) and `initSurveyTrials` (7 JSON fetches) are both async and independent — running in parallel reduces startup latency.
- `path_number` resolved from `metadata[i].path_number` with `?? i` fallback: defensive against metadata CSV rows that might be missing or keyed differently.
- Prolific completion code left as `'COMPLETION_CODE'` string placeholder in the `window.location` redirect — must be replaced with real Prolific code before deployment.

## Deviations from Plan

None — plan executed exactly as written. The `window.jsPsych = jsPsychModule` alias was an implementation detail discovered during inspection of the browser build (the plan explicitly said to inspect actual npm package contents and determine the correct approach).

## Issues Encountered

None.

## User Setup Required

None for local testing. Before Prolific deployment: replace `'COMPLETION_CODE'` in `experiment.js` `on_finish` with the actual Prolific completion code.

## Next Phase Readiness

- Experiment is assembled and committed. Run `cd jspsych && npm run serve` then open http://localhost:8080 to verify end-to-end flow.
- Human verification checkpoint (Task 2) required before Phase 1 is complete.
- After approval, Phase 2 can begin.

---
*Phase: 01-precomputed-paths*
*Completed: 2026-03-27*
