# Project State

## Project Reference

See: .planning/PROJECT.md (updated 2026-03-27)

**Core value:** JS physics engine must produce numerically identical trajectories to Python engine
**Current focus:** Phase 2 — Live Physics Engine

## Current Position

Phase: 2 of 4 (Live Physics Engine)
Plan: 1 of 3 in current phase
Status: In progress
Last activity: 2026-03-27 — Completed 02-01-PLAN.md (engine constants, PhysicsEntity, Boundary)

Progress: [█████░░░░░] 50% (6/12 plans)

## Performance Metrics

**Velocity:**
- Total plans completed: 5
- Average duration: 5 min
- Total execution time: 0.5 hours

**By Phase:**

| Phase | Plans | Total | Avg/Plan |
|-------|-------|-------|----------|
| 01-precomputed-paths | 5/5 | 27 min | 5 min |
| 02-live-physics-engine | 1/3 | 3 min | 3 min |

**Recent Trend:**
- Last 6 plans: 11 min, 3 min, 3 min, 4 min, 3 min, 3 min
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
- PhysicsEntity uses instance diameter for mass/tv (not global BOX_SIZE) — diameter=0.125 gives mass=0.0271875
- gravity() uses this.stickyThreshold (0.99) for bottom-stick; global STICKY_THRESHOLD (0.004) used by OnBounce (Plan 02-02)
- ** exponentiation operator used (not Math.pow) for IEEE 754 bit-identity with Python

### Pending Todos

- Replace 'COMPLETION_CODE' placeholder in experiment.js on_finish with real Prolific completion code before deployment.

### Blockers/Concerns

None.

## Session Continuity

Last session: 2026-03-27
Stopped at: Completed 02-01-PLAN.md — engine constants, PhysicsEntity, Boundary
Resume file: None
