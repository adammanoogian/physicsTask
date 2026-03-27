---
phase: 01-precomputed-paths
plan: 04
subsystem: ui
tags: [jspsych, surveyjs, fetch, promise-all, es-modules]

# Dependency graph
requires:
  - phase: 01-precomputed-paths/01-01
    provides: project scaffold with jspsych/ directory structure

provides:
  - initSurveyTrials() async function loading all 7 SurveyJS JSON files
  - makeSurveyTrial() factory for individual survey trial objects
  - preTaskSurveys array (6 trials: pis, consent, demographics, pdi, spq_bru, cape)
  - debriefTrial object for post-task debrief survey

affects:
  - 01-05-experiment-js (uses initSurveyTrials to assemble jsPsych timeline)

# Tech tracking
tech-stack:
  added: []
  patterns:
    - Async initialization pattern — survey trials loaded at experiment startup via fetch + Promise.all
    - jsPsychSurvey referenced as global (loaded via script tag, not imported — no-bundler constraint)

key-files:
  created:
    - jspsych/src/surveys/survey-trials.js
  modified: []

key-decisions:
  - "jsPsychSurvey referenced as bare global (script tag loaded) not imported — no-bundler constraint"
  - "Surveys fetched at runtime via fetch() not static import — JSON cannot be imported in no-bundler ES module"
  - "Promise.all used for parallel fetch of all 7 surveys — faster than sequential"
  - "Descriptive Error thrown if any survey JSON fails to load — prevents silent failure"
  - "trial_part name 'spq_bru' used (matches filename), not 'spu_bru' (PsychoPy column was typo)"

patterns-established:
  - "Survey trial factory pattern: makeSurveyTrial(json, name) -> { type, survey_json, data }"
  - "Async init pattern: initSurveyTrials() -> { preTaskSurveys, debriefTrial }"

# Metrics
duration: 3min
completed: 2026-03-27
---

# Phase 1 Plan 4: Survey Trials Summary

**async initSurveyTrials() fetches all 7 SurveyJS JSONs via Promise.all and returns 6 pre-task trials (pis, consent, demographics, pdi, spq_bru, cape) plus a debrief trial, each tagged with trial_part for analysis**

## Performance

- **Duration:** 3 min
- **Started:** 2026-03-27T09:28:15Z
- **Completed:** 2026-03-27T09:31:15Z
- **Tasks:** 1
- **Files modified:** 1

## Accomplishments

- Created `jspsych/src/surveys/survey-trials.js` ES module (78 lines)
- `initSurveyTrials()` async function fetches all 7 survey JSON files in parallel using Promise.all
- `makeSurveyTrial()` factory wraps any SurveyJS JSON as a jsPsych survey trial with `type: jsPsychSurvey` and `data.trial_part`
- Survey order matches PsychoPy experiment flow: PIS → consent → demographics → PDI → SPQ-BRU → CAPE → [physics task] → debrief
- Descriptive error thrown if any JSON fails to load (HTTP status included in message)

## Task Commits

Each task was committed atomically:

1. **Task 1: Create survey trial definitions wrapping SurveyJS JSON files** - `38d69cc` (feat)

**Plan metadata:** (docs commit below)

## Files Created/Modified

- `jspsych/src/surveys/survey-trials.js` - ES module exporting `initSurveyTrials` and `makeSurveyTrial`

## Decisions Made

- Used fetch() at runtime rather than static JSON import — this is a no-bundler project so `import x from '*.json'` is not supported
- Referenced `jsPsychSurvey` as a bare global — the plugin is loaded via `<script>` tag in index.html, not via npm import
- Used `Promise.all` for parallel fetching of all 7 surveys for performance
- Named the SPQ-BRU trial_part `'spq_bru'` (matching the filename), not `'spu_bru'` which appears to be a typo in PsychoPy column names per the research notes
- `initSurveyTrials()` returns a plain object `{ preTaskSurveys, debriefTrial }` — experiment.js (plan 05) will destructure and assemble the timeline

## Deviations from Plan

None - plan executed exactly as written.

## Issues Encountered

None.

## User Setup Required

None - no external service configuration required.

## Next Phase Readiness

- `initSurveyTrials()` is ready for use by experiment.js (plan 01-05)
- experiment.js should `await initSurveyTrials()` at startup, spread `preTaskSurveys` into the timeline before the physics block, and append `debriefTrial` after
- All 7 survey JSON files confirmed present in `jspsych/surveys/`

---
*Phase: 01-precomputed-paths*
*Completed: 2026-03-27*
