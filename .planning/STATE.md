# Project State

## Project Reference

See: .planning/PROJECT.md (updated 2026-03-27)

**Core value:** JS physics engine must produce numerically identical trajectories to Python engine
**Current focus:** Phase 4 — Deployment

## Current Position

Phase: 3 of 4 (Feedback & Reward) — COMPLETE
Plan: 2 of 2 in phase 3 — complete
Status: Phase 3 complete — ready for Phase 4
Last activity: 2026-03-28 — Completed 03-02-PLAN.md (feedback wiring into experiment timeline, score lifecycle, dual-endpoint)

Progress: [██████████] 83% (10/12 plans)

## Performance Metrics

**Velocity:**
- Total plans completed: 10
- Average duration: 5 min
- Total execution time: ~0.58 hours

**By Phase:**

| Phase | Plans | Total | Avg/Plan |
|-------|-------|-------|----------|
| 01-precomputed-paths | 5/5 | 27 min | 5 min |
| 02-live-physics-engine | 3/3 | 14 min | 4.7 min |
| 03-feedback-reward | 2/2 | 6 min | 3 min |

**Recent Trend:**
- Last 6 plans: 3 min, 3 min, 4 min, 7 min, 3 min, 3 min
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
- Math.sqrt(dx*dx+dy*dy) in collideCirc (not Math.hypot) — different rounding path, required for Python parity
- Bottom boundary catch_side uses string 'down' (not 'bottom') — exact Python source string
- Equal-mass elastic uses epsilon 0.000001 in denominator; unequal-mass uses mag_sq directly (no epsilon)
- Engine.step uses entity.obj.includes(BOUND) and entity.types.includes(DYNAMIC/KINEMATIC) — Python's `in` on strings
- Reference generator uses entity_config dict as JSON initial block so JS validator reconstructs entities directly (no field mapping)
- Coordinate transform in live mode: entity.x - 0.5 maps engine [0,1] space to PsychoPy [-0.5,0.5] height units
- mode defaults to 'precomputed' in plugin parameters, not read from CONFIG.PHYSICS_MODE at declaration time (allows per-trial override)
- All 13 validation scenarios achieve 0.0000e+0 error — JS engine is bit-for-bit identical to Python
- Score overlay uses document.body.appendChild (not display_element) so it persists across jsPsych trial boundaries
- loadFullPaths does NOT validate row count against CONFIG.NUM_FRAMES (full_paths has ~120 rows, not 300)
- Ghost ball in feedback is outlined circle only (arc + stroke, no fill)
- createFeedbackTrial uses arrow function parameters (lazy evaluation) for catch_x/y and true endpoints
- true_endpoint_x/y captured at PREDICTING transition in physics-trial.js for both live and precomputed modes
- createFeedbackTrial uses static value (not arrow function) for true_endpoint_x/y when precomputed endpoints available — simpler, avoids unnecessary data lookups
- Zero-duration score_show trial uses trial_duration:1 with choices:[] (not jsPsych.NO_KEYS) for cross-version compatibility
- Score summary stimulus is arrow function so getTotal()/getTrialCount() are evaluated at trial runtime not build time
- CONFIG.FEEDBACK.dual_endpoint emits console.info (not warn) — dual_endpoint=true is expected state, not error

### Pending Todos

- Replace 'COMPLETION_CODE' placeholder in experiment.js on_finish with real Prolific completion code before deployment.

### Blockers/Concerns

None.

## Session Continuity

Last session: 2026-03-28
Stopped at: Completed 03-02-PLAN.md — feedback wired into experiment timeline, score lifecycle, dual-endpoint labels
Resume file: None
