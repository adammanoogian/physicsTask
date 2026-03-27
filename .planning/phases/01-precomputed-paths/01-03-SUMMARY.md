---
phase: 01-precomputed-paths
plan: "03"
subsystem: ui
tags: [jspsych, canvas, animation, mouse-tracking, requestAnimationFrame, physics-trial]

# Dependency graph
requires:
  - phase: 01-precomputed-paths
    plan: "01"
    provides: coordinates.js utilities (normToPixel, pixelToNorm, normSizeToPixel, hitTestRect, hitTestCircle) and config.js (CONFIG.CATCH_ZONE, CONFIG.CONFIDENCE_SLIDER, CONFIG.CUE_SIZE_A/B)
provides:
  - jspsych/src/plugins/physics-trial.js — full custom jsPsych plugin with canvas animation, 3-phase state machine, per-frame mouse recording, and PsychoPy-compatible trial data output
  - createConfidenceSlider() helper function exported from same file
affects:
  - 01-05 (experiment.js timeline assembly — imports PhysicsTrialPlugin and createConfidenceSlider)

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "rAF-driven mouse recording: all 7 mouse arrays pushed together inside requestAnimationFrame callback, never in event handlers"
    - "leftClickedThisFrame flag: mousedown sets flag, rAF processes and clears it — ensures one transition per click"
    - "endTrial binding: function declared inside trial() then .bind(this) to preserve plugin instance reference"
    - "NaN/null guard on both coordinates before canvas drawImage, and before hit-testing"
    - "catch-zone drawn every frame on top of black background, balls drawn only if visible"

key-files:
  created:
    - jspsych/src/plugins/physics-trial.js
  modified: []

key-decisions:
  - "ES module default export (not IIFE) — consistent with rest of src/ which uses import/export"
  - "createConfidenceSlider exported from physics-trial.js (not a separate file) — closely coupled to trial flow"
  - "jsPsychHtmlSliderResponse referenced as global — loaded via script tag in index.html per project convention"
  - "Confidence slider uses CONFIG.CONFIDENCE_SLIDER.* rather than hardcoded values — single source of truth"
  - "radiusA/radiusB = cue_size / 2 for hit-testing (diameter → radius in height units)"

patterns-established:
  - "Pattern: All 7 mouseData arrays pushed in same rAF callback block to guarantee equal length across entire trial"
  - "Pattern: Phase enum frozen with Object.freeze() to prevent accidental mutation"
  - "Pattern: catch_x and catch_y recorded in normalized height units matching PsychoPy data schema"

# Metrics
duration: 4min
completed: 2026-03-27
---

# Phase 1 Plan 03: Physics Trial Plugin Summary

**Custom jsPsych canvas plugin with 3-phase state machine (WAITING/ANIMATING/PREDICTING), per-frame normalized mouse recording in rAF callback, and PsychoPy-compatible data output including PhysicsBlock.thisN, path_number, and 7 JSON-serialized mouse arrays**

## Performance

- **Duration:** 4 min
- **Started:** 2026-03-27T09:29:09Z
- **Completed:** 2026-03-27T09:33:05Z
- **Tasks:** 2
- **Files modified:** 1

## Accomplishments

- Full physics trial plugin rendering precomputed ball trajectories at correct canvas positions (y-axis inverted, height units)
- State machine transitions: WAITING (Ball A frozen at frame 0) → ANIMATING (one frame per rAF) → PREDICTING (balls hidden, catch zone clickable)
- Per-frame mouse recording guaranteed equal-length (7 arrays pushed together in single rAF block): x, y, leftButton, midButton, rightButton, time, clicked_name
- Hit testing every frame for catch_zone (hitTestRect), Ball A (hitTestCircle), Ball B (hitTestCircle) — produces clicked_name matching PsychoPy column
- createConfidenceSlider() helper with slider.response and slider.rt (converted ms→s) for PsychoPy compatibility

## Task Commits

1. **Task 1 + Task 2: Physics trial plugin with canvas animation, state machine, and confidence slider** - `641c90e` (feat)

**Plan metadata:** (pending)

## Files Created/Modified

- `jspsych/src/plugins/physics-trial.js` — Custom jsPsych plugin class (default export) + createConfidenceSlider named export. 426 lines.

## Decisions Made

- ES module default export (not IIFE global) — consistent with rest of src/ which uses ES modules throughout
- Tasks 1 and 2 committed in a single commit since both are in the same file (physics-trial.js) and Task 2 adds only the `createConfidenceSlider` export at the bottom
- `jsPsychHtmlSliderResponse` referenced as global inside `createConfidenceSlider` — matches project convention of loading jsPsych plugins via script tags, not ES module imports
- `endTrial` declared as inner function then re-bound with `.bind(this)` to avoid a `this` reference issue inside the trial closure where `this` would otherwise be undefined

## Deviations from Plan

None - plan executed exactly as written.

## Issues Encountered

None.

## User Setup Required

None - no external service configuration required.

## Next Phase Readiness

- Physics trial plugin complete and committed. Ready for experiment.js (Plan 05) to import and wire into the full timeline.
- `createConfidenceSlider(trialIndex)` is exported and ready to use alongside the plugin in timeline construction.
- No blockers. Plan 04 (csv-loader) and Plan 02 (index.html/scaffold) can also proceed independently.

---
*Phase: 01-precomputed-paths*
*Completed: 2026-03-27*
