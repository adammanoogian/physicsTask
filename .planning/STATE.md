# Project State

## Project Reference

See: .planning/PROJECT.md (updated 2026-03-27)

**Core value:** JS physics engine must produce numerically identical trajectories to Python engine
**Current focus:** Phase 1 — Precomputed Paths

## Current Position

Phase: 1 of 4 (Precomputed Paths)
Plan: 5 of 5 in current phase (awaiting human-verify checkpoint)
Status: Checkpoint — awaiting human verification of full experiment flow
Last activity: 2026-03-27 — Task 1 of 01-05-PLAN.md complete (experiment.js + index.html assembled); checkpoint reached

Progress: [████░░░░░░] 38% (4.5/12 plans)

## Performance Metrics

**Velocity:**
- Total plans completed: 4 (plan 5 at checkpoint)
- Average duration: 5 min
- Total execution time: 0.4 hours

**By Phase:**

| Phase | Plans | Total | Avg/Plan |
|-------|-------|-------|----------|
| 01-precomputed-paths | 4.5/5 | 24 min | 5 min |

**Recent Trend:**
- Last 5 plans: 11 min, 3 min, 3 min, 4 min, 3 min
- Trend: fast execution, small focused plans

*Updated after each plan completion*

## Accumulated Context

### Decisions

Decisions are logged in PROJECT.md Key Decisions table.
Recent decisions affecting current work:

- Precomputed mode first, then live engine (derisks delivery)
- JS code in jspsych/ subdirectory alongside Python physicsTask/
- `"type": "module"` in package.json — ES modules throughout, cleaner Node.js resolution
- PapaParse loaded via `<script>` tag (not import) so `window.Papa` is available globally
- CONFIG.CANVAS_WIDTH/HEIGHT use window.innerWidth/innerHeight at import time; experiment.js overwrites before use
- Coordinate system: PsychoPy height units — origin = screen centre, y+ up, 1 unit = screen height
- csv-loader.js references Papa as global (not import); metadata indexed by path_number for O(1) lookup
- NaN/null occlusion frames preserved via dynamicTyping: true; validated with warn not throw
- jsPsychSurvey referenced as global (script tag loaded); surveys fetched at runtime via fetch() + Promise.all
- trial_part name 'spq_bru' used (matches filename), not 'spu_bru' (likely typo in PsychoPy column names)
- Physics trial plugin uses ES module default export; createConfidenceSlider exported as named export from same file
- All 7 mouse arrays pushed together in single rAF callback block to guarantee equal length throughout trial
- jsPsychHtmlSliderResponse referenced as global in createConfidenceSlider (script tag loaded, not imported)
- endTrial inner function .bind(this) to preserve plugin instance reference inside trial() closure
- window.jsPsych = jsPsychModule alias required in index.html: browser build sets migration shim, ES module plugins need full namespace for ParameterType
- Promise.all([loadAllTrialData, initSurveyTrials]) at startup: both are async/independent, parallel loading reduces startup time
- path_number resolved from metadata[i].path_number ?? i: defensive fallback in case metadata keyed differently
- Prolific completion code left as 'COMPLETION_CODE' placeholder — must be replaced before deployment

### Pending Todos

- Replace 'COMPLETION_CODE' placeholder in experiment.js on_finish with real Prolific completion code before deployment.

### Blockers/Concerns

None.

## Session Continuity

Last session: 2026-03-27T09:43:28Z
Stopped at: 01-05-PLAN.md Task 1 complete, awaiting human-verify checkpoint (Task 2)
Resume file: None
