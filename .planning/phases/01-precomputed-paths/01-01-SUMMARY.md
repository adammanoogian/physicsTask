---
phase: 01-precomputed-paths
plan: 01
subsystem: scaffold
tags: [jspsych, npm, papaparse, http-server, coordinates, canvas, psychopy]

# Dependency graph
requires: []
provides:
  - npm project in jspsych/ with all 7 runtime + 1 dev dependency installed
  - index.html entry point loading experiment.js as ES module
  - src/config.js exporting CONFIG with all experiment constants
  - src/utils/coordinates.js with 6 PsychoPy height-unit conversion functions
  - Ball PNG assets, 7 survey JSONs, 2 CSV resource files copied from physics_v4
affects:
  - 01-02
  - 01-03
  - 01-04
  - 01-05

# Tech tracking
tech-stack:
  added:
    - jspsych@8.2.3
    - "@jspsych/plugin-survey@4.0.0"
    - "@jspsych/plugin-html-slider-response@2.1.0"
    - "@jspsych/plugin-preload@2.1.0"
    - "@jspsych/plugin-fullscreen@2.1.0"
    - "@jspsych/plugin-html-keyboard-response@2.1.0"
    - papaparse@5.5.3
    - http-server@14.1.1 (dev)
  patterns:
    - ES modules throughout (package.json type=module)
    - PsychoPy height-unit coordinate system for all spatial constants
    - CONFIG object as single source of truth for experiment constants

key-files:
  created:
    - jspsych/package.json
    - jspsych/package-lock.json
    - jspsych/index.html
    - jspsych/src/config.js
    - jspsych/src/utils/coordinates.js
    - jspsych/assets/ball_red.png
    - jspsych/assets/ball_blue.png
    - jspsych/surveys/participant_information_sheet.json
    - jspsych/surveys/consent_form.json
    - jspsych/surveys/demographics.json
    - jspsych/surveys/peters_delusion_inventory.json
    - jspsych/surveys/spq_bru.json
    - jspsych/surveys/cardiff_anomolous_perceptual_experiences.json
    - jspsych/surveys/debrief.json
    - jspsych/resources/reduced_paths.csv
    - jspsych/resources/trial_metadata.csv
  modified: []

key-decisions:
  - "type=module in package.json - ES module throughout, avoids Node.js CommonJS warnings"
  - "PapaParse loaded via plain script tag before the module to make window.Papa available globally"
  - "CONFIG.CANVAS_WIDTH/HEIGHT set to window.innerWidth/innerHeight at import time, overwritten before use in experiment.js"

patterns-established:
  - "Height-unit coordinate system: origin = screen centre, y+ up, 1 unit = screen height"
  - "normToPixel/pixelToNorm are exact mathematical inverses; round-trip error < 1e-10"
  - "All spatial constants in config.js use height units (CATCH_ZONE, CUE_SIZE_A/B)"

# Metrics
duration: 11min
completed: 2026-03-27
---

# Phase 1 Plan 1: Project Scaffold and Coordinate Utilities Summary

**jsPsych 8.2.3 npm project with PsychoPy height-unit coordinate math, all survey/asset/CSV resources, and serve script for local development**

## Performance

- **Duration:** 11 min
- **Started:** 2026-03-27T09:11:32Z
- **Completed:** 2026-03-27T09:22:45Z
- **Tasks:** 2
- **Files modified:** 17 (16 created + package.json updated)

## Accomplishments
- npm project initialised in jspsych/ with 7 runtime dependencies and http-server dev dep, serve script added
- index.html with jsPsych CSS, PapaParse script tag, and experiment.js ES module entry point
- src/config.js exporting CONFIG covering all 81-trial experiment constants (catch zone, slider, cue reminders, CSV URLs)
- src/utils/coordinates.js with 6 functions: normToPixel, pixelToNorm, normSizeToPixel, validateCoordinateRoundTrip, hitTestRect, hitTestCircle — all verified correct
- All assets copied from physics_v4: 2 ball PNGs, 7 survey JSONs (all valid), reduced_paths.csv (301 lines), trial_metadata.csv (82 lines)

## Task Commits

Each task was committed atomically:

1. **Task 1: Create project scaffold, install dependencies, copy assets** - `f495661` (feat)
2. **Task 2: Create coordinate utilities with round-trip validation** - `112de78` (feat)

**Plan metadata:** (docs commit to follow)

## Files Created/Modified
- `jspsych/package.json` - npm project with type=module, all dependencies, serve script
- `jspsych/package-lock.json` - lockfile
- `jspsych/index.html` - experiment entry point; links jspsych.css, loads papaparse then experiment.js
- `jspsych/src/config.js` - CONFIG export with all experiment constants
- `jspsych/src/utils/coordinates.js` - 6 coordinate conversion/hit-test utilities
- `jspsych/assets/ball_red.png` - 459 kB ball image
- `jspsych/assets/ball_blue.png` - 472 kB ball image
- `jspsych/surveys/*.json` - 7 SurveyJS-format questionnaire definitions
- `jspsych/resources/reduced_paths.csv` - 300 precomputed trajectories (81 trials x 4 paths each)
- `jspsych/resources/trial_metadata.csv` - 81 trial parameters (1 row per trial)

## Decisions Made
- Added `"type": "module"` to package.json so Node.js resolves .js files as ES modules cleanly — eliminates performance overhead warning during development testing
- PapaParse loaded via plain `<script>` tag before the module (makes `window.Papa` available globally, simplest integration with CSV loading code)
- `CANVAS_WIDTH`/`CANVAS_HEIGHT` in CONFIG capture `window.innerWidth`/`innerHeight` at import time; experiment.js is responsible for overwriting these before any spatial calculation

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 2 - Missing Critical] Added `"type": "module"` to package.json**
- **Found during:** Task 2 (coordinate utilities verification)
- **Issue:** Node.js emitted a performance overhead warning because package.json lacked `"type": "module"`, forcing ES module re-parse on every import
- **Fix:** Added `"type": "module"` field — no behaviour change in browser, cleaner in Node
- **Files modified:** jspsych/package.json
- **Verification:** Node.js no longer warns; `npm ls` still clean
- **Committed in:** 112de78 (Task 2 commit)

---

**Total deviations:** 1 auto-fixed (1 missing critical)
**Impact on plan:** One-line addition to package.json. No scope creep, no behaviour change.

## Issues Encountered
None.

## User Setup Required
None - no external service configuration required.

## Next Phase Readiness
- jspsych/ directory is fully scaffolded; plan 01-02 can start immediately
- `npm run serve` starts http-server on port 8080 for local browser testing
- No blockers; all asset files verified present and valid

---
*Phase: 01-precomputed-paths*
*Completed: 2026-03-27*
