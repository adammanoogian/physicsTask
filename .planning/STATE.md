# Project State

## Project Reference

See: .planning/PROJECT.md (updated 2026-03-27)

**Core value:** JS physics engine must produce numerically identical trajectories to Python engine (waived for disc mode — see Phase 6 decisions)
**Current focus:** Phase 6 — Radial Arena Configuration (added 2026-07-09)
**Next Phase:** Phase 6 continues (1 plan remaining: 06, timeline wiring + UAT)

## Current Position

Phase: 6 of 6 (Radial Arena Configuration)
Plan: 5 of 6 in current phase
Status: In progress
Last activity: 2026-07-09 - Completed 06-04-PLAN.md (physics-trial disc-arena state machine)

Progress: [███████████████████░] 20/21 plans (95%)

## Performance Metrics

**Velocity:**
- Total plans completed: 20
- Average duration: 6.5 min
- Total execution time: ~2.30 hours

**By Phase:**

| Phase | Plans | Total | Avg/Plan |
|-------|-------|-------|----------|
| 01-precomputed-paths | 5/5 | 27 min | 5 min |
| 02-live-physics-engine | 3/3 | 14 min | 4.7 min |
| 03-feedback-reward | 2/2 | 6 min | 3 min |
| 04-multi-object | 2/2 | 14 min | 7 min |
| 05-feedback-bias-manipulation | 3/3 | 20 min | 6.7 min |
| 06-radial-arena-config | 5/6 | 59 min | 11.8 min |

**Recent Trend:**
- Last 6 plans: 6 min, 8 min, 7 min, 12 min, 12 min, 20 min
- Trend: fast execution, small focused plans; 06-04 ran longer due to a concurrent-execution git race requiring investigation/documentation (see Roadmap Evolution)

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
- cubeB always at entities[1] — enforced in EntityManager constructor for true-endpoint capture
- passthroughPairs defaults to null in Engine.step() — zero behavior change for existing 2-ball calls
- Boundary collisions gated out of passthrough check via !other.obj.includes(BOUND) — distractors always bounce walls
- mulberry32 PRNG chosen for seeded DistractorGenerator — 32-bit, no dependencies, identical output across JS environments
- CONFIG.MULTI_OBJECT.enabled = false — no existing trial affected until plan 04-02 wires it in
- drawDistractor inside showBalls block — distractors obey same occlusion gating as cubeA/cubeB
- EntityManager activated only when CONFIG.MULTI_OBJECT.enabled; 2-ball manual path preserved for backward compatibility
- Distractor-to-distractor and distractor-to-A/B passthrough both default to true — distractors are ghost objects
- Per-trial distractor seed = default_seed + trial_index for reproducible per-trial variation without explicit per-trial seeds
- Conditional timeline nodes use ...(flag ? [node] : []) spread pattern to avoid null artifacts in jsPsych
- PA serialization without re-simulation: cubeC/cubeD outputs already exist in run dicts since Phase 2 — Plan 05-01 just adds the CSV write
- PA columns named objA/objB (not objC/objD) so the JS loadFullPaths loader is reusable verbatim across both PV and PA CSVs
- Single full_path_counter increment site in run_from_config.py — guarantees PV/PA cannot drift index
- feedback_bias defaults to 0 in run_from_config metadata writer (Phase 3 PV-feedback behaviour preserved exactly)
- feedback_bias column appended last in trial_metadata.csv so hand-edited values survive Excel column-reorder surprises
- full_paths_aligned.csv generated standalone from physics_dev/data/task_v5/batch_data.npy (the verified source of shipped full_paths.csv) rather than regenerating PV from scratch — preserves participant-tested PV reference
- Phase 5 bias-scalar formula `feedback_endpoint = PV + bias × (PA - PV)` replaces Phase 3's three-way endpoint_mode switch — single formula, real-valued, no clamping
- endpoint_mode and custom_endpoint_offset removed cleanly from CONFIG and entire jspsych/src tree — no back-compat shim; default_bias=0 reproduces endpoint_mode='pv' exactly
- CONFIG.FEEDBACK.reward_target ('displayed' | 'pv' | 'pa') routes BOTH score and streak via single scoringDistance variable in feedback-trial.js trial() method
- Honest scoring invariant: Distance label uses scoringDistance (not displayedDistance) so the % shown matches the points awarded under any reward_target
- Error line color and points color continue to use displayedDistance — UX cue tied to the visible line, decoupled from scoring
- Distance label normalised to screen diagonal via Math.hypot(aspectRatio, 1) — bounded 0-100% for any in-canvas click; resolves 2026-04-05-fix-feedback-reward-distance todo
- Feedback finishTrial schema break: removed legacy error_distance and endpoint_mode fields; added displayed_distance, scoring_distance, reward_target, feedback_bias, and four endpoint coords. Phase 3 outputs predate this rename.
- PA-CSV-missing fallback: paX collapses to pvX when paEndpoints null/undefined — formula degrades silently to bias=0 effective, console.warn but no crash, no NaN
- createFeedbackTrial uses both eager (static numeric) and lazy (closure-wrapped) bias formula paths — eager for precomputed CSV endpoints, lazy for live-mode trials reading from jsPsych data at runtime
- CONFIG.ARENA_MODE added as new top-level key defaulting to 'rect', mirroring PHYSICS_MODE's existing top-level placement (Phase 6 Plan 01)
- DVA metadata collected via self-report survey fields (screen_diagonal_inches, viewing_distance_cm) rather than @jspsych/plugin-virtual-chinrest — avoids new npm dependency; virtual-chinrest documented as later upgrade path
- CONFIG.DISC.min_click_radius added as soft gate to avoid degenerate atan2 near arena centre on rim-click response
- CONFIG.DISC.spawn_jitter_deg defaulted to 5 (Claude's discretion) — preserves 12-position discrete factorial while breaking exact retinal-position repetition
- CONFIG.DISC.occlusion_ms and go_cue_delay_ms both placeholder 1000ms, explicitly marked "needs tuning" — Long's exact timings deferred to a later calibration task
- dva.js/angular.js are pure config-injectable functions (no CONFIG import) — mirrors coordinates.js convention, keeps disc-arena math testable in plain Node with zero jsPsych/browser globals
- angleLerp wraps the pv/pa difference via atan2(sin,cos) BEFORE interpolating, then re-wraps the result — required to avoid the +/-180deg wraparound bug a naive port of the Phase 5 `PV + bias*(PA-PV)` formula would introduce for angular endpoints
- checkDiscExit is a pure per-frame geometric test with NO built-in spawn guard (true at spawn by construction); consumers (Plan 04's OCCLUDED loop) must latch hasLeftSpawn once dist < R - 2*r before polling it — proven by a mandatory Engine.step()-driven test in disc-trial-generator.test.mjs
- Disc-mode centerBall.diameter = center_ball_base_diameter * Math.sqrt(k), NO mass override — PhysicsEntity constructor derives mass = density*diameter^2, so relative mass ratio between k levels equals k automatically (opposite of rect mode's post-construction .mass override)
- Shuffled-cycle (Fisher-Yates per block, seeded) rng assignment used for both spawn_index and mass_ratio_k in generateDiscTrials — guarantees full coverage every block while remaining seed-deterministic
- calibrateSigma solves via bisection ([1e-4, 10] bracket, 200 iterations) rather than closed-form inverse-CDF — collisionProb is monotonically decreasing in sigma
- Disc feedback branches at the very top of FeedbackTrialPlugin.trial() with an early return, before any rect-mode drawing — keeps rect Euclidean path and createFeedbackTrial byte-for-byte unchanged (verified: zero deleted lines in both 06-05 task commits)
- Disc feedback scores via angularError -> arc-length distance (arena_radius * angErr), keeping updateScore/streak thresholds in the same height-unit scale as rect mode instead of a raw radian value
- Disc feedback error-line/points color reuses CONFIG.FEEDBACK.error_line_thresholds by normalising angular error to a [0,1] ratio (error/PI) rather than adding new disc-specific threshold config
- createDiscFeedbackTrial resolves feedback_exit_angle exclusively via angleLerp(pv, pa, bias) (wrap-safe) — never a linear pv+bias*(pa-pv) port of the Phase 5 xy formula
- createDiscFeedbackTrial's PA exit angle falls back to the same lazy PV read when discParams.pa_exit_angle is not a number, so bias collapses to PV silently (parallels the rect builder's PA-missing regression shield)
- disc-arena.js's renderDisc/isClickInResponseZone are called from physics-trial.js's render()/getClickedName() reading rimGo/discParams via closure rather than widening those functions' shared call signatures — keeps the single shared call sites in animationLoop() identical for both rect and disc modes
- Disc mode auto-starts (WAITING flips to ANIMATING on the very first animationLoop() call) since Long's paradigm has no click-to-launch step, unlike rect mode's click-on-Ball-A launch
- Disc PREDICTING transition requires BOTH discExitCaptured AND go_cue_delay_ms elapsed since occlusion — if the moving ball hasn't exited yet, OCCLUDED is extended rather than firing an uninformed go-cue
- Disc endTrial() schema omits rect-only PsychoPy-compat fields (PhysicsBlock.thisN, path_number, mode, true_endpoint_x/y) in favor of a clean disc-specific column set (predicted_exit_angle, ground_truth_exit_angle, relative_angle_alpha, mass_ratio_k, spawn_index, spawn_jitter, arena_mode)

### Pending Todos

- Replace 'COMPLETION_CODE' placeholder in experiment.js on_finish with real Prolific completion code before deployment.
- Fix two-ball launch trial type in jsPsych (todo: 2026-04-30-fix-two-ball-launch-jspsych.md) — discovered during Phase 5 UAT scoping; deferred until after Phase 5 verification.
- Feedback display enhancements (todo: 2026-05-15-feedback-display-enhancements.md) — (A) multi-endpoint display showing PV/PA/chosen simultaneously, (B) horizontal-only distance between endpoints in catch zone. Discovered during Phase 5 UAT.
- ~~Fix feedback/reward for prediction distance (todo: 2026-04-05-fix-feedback-reward-distance.md)~~ — RESOLVED 2026-04-30 via Phase 5 Plan 05-02; todo migrated to .planning/todos/completed/

### Roadmap Evolution

- 2026-04-29: Phase 5 added — Feedback Bias Manipulation. Goal: load PA endpoints, add bias-scalar feedback mode (PV ↔ PA interpolation), verify feedback display and reward tally end-to-end. Driven by experimenter need to manipulate whether feedback aligns with the manipulated stimulus or the underlying physics.
- 2026-04-30: 05-03 complete — manual UAT scaffold authored at .planning/phases/05-feedback-bias-manipulation/05-VERIFICATION.md (9 human_verification scenarios, status pending, awaiting /gsd:verify-phase 5).
- 2026-04-30: 05-01 complete — Python PA generator. full_paths_aligned.csv shipped at jspsych/resources/ (300×324, parallel schema to full_paths.csv). trial_metadata.csv extended with feedback_bias=0 column. runner.save_results and run_from_config.py both emit PV+PA in lockstep via shared counter. 47/81 trials show PA endpoint_x ≠ PV endpoint_x — manipulation is alive in PA. 05-02 (JS wiring) is the only remaining wave-2 plan.
- 2026-07-09: Phase 6 added — Radial Arena Configuration. Goal: config-toggled circular disc arena (`ARENA_MODE = 'rect' | 'disc'`, default rect) with frictionless/gravity-off outward radial motion and an angular exit-point response scored by circular (von Mises) error. Inspired by Long et al. (2026) disc collision paradigm and Eicke-Kanani et al. (2026) DVA/anti-adaptation controls. Deliberate sanctioned divergence from the PsychoPy-faithful default — must be strictly additive so existing validated trial types are untouched. Biggest open decision for /gsd:plan-phase 6: whether circular-boundary + gravity-off physics must also land in the Python engine to preserve the numeric-parity invariant, or is accepted as a JS-only paradigm.
- 2026-04-30: 05-02 complete — JS bias wiring. CONFIG.FEEDBACK extended with default_bias and reward_target; endpoint_mode and custom_endpoint_offset removed cleanly from entire jspsych/src tree. createFeedbackTrial signature now (trialIndex, trueEndpoints, paEndpoints, biasOverride, jsPsychInstance); bias formula `feedback_endpoint = PV + bias × (PA - PV)` is the sole endpoint-resolution path. reward_target dispatch routes both score and streak via scoringDistance. Distance label normalised to screen diagonal — pre-Phase-5 todo migrated from pending/ to completed/. Phase 5 is feature-complete; awaiting `/gsd:verify-phase 5` for manual UAT.
- 2026-07-09: 06-01 complete — config + survey foundation. CONFIG.ARENA_MODE added (defaults 'rect'); CONFIG.DISC block (geometry, mass-ratio levels, 50%-collision target, spawn/jitter, go-cue timing placeholders, seed, visuals) and CONFIG.DVA block (viewing-distance/screen-width fallbacks, 14.5° disc target) added, purely additive. demographics.json gained screen_diagonal_inches + viewing_distance_cm self-report fields. Rect mode confirmed byte-for-byte unaffected via diff. 5 plans remain in Phase 6 (DVA/angular math utils, disc trial generator, physics-trial disc mode, feedback circular-error, timeline wiring + UAT).
- 2026-07-09: 06-02 complete — pure math utils (TDD). `jspsych/src/utils/dva.js` (degToSizeNorm/sizeNormToDeg/diagonalInchesToWidthMm) and `jspsych/src/utils/angular.js` (wrapAngle/angularError/angleLerp) built RED-then-GREEN with full node:test coverage, including the mandatory +/-180deg wrap-boundary regression case for angleLerp. Both modules are pure/config-injectable, ready for later disc-arena sizing and angular feedback-scoring plans. Environment note: `node --test tests/` (explicit dir arg) fails on this Node v22.14.0/Windows setup — use bare `node --test` or explicit file lists instead.
- 2026-07-09: 06-03 complete — disc geometry + seeded trial generator (TDD). `jspsych/src/utils/disc-geometry.js` (spawnAngle/checkDiscExit/exitAngle/criticalAlpha/gaussianCdf/collisionProb/calibrateSigma) and `jspsych/src/utils/disc-trial-generator.js` (generateDiscTrials) built RED-then-GREEN, both GREEN on first implementation attempt. Mandatory Engine.step()-driven test proves the spawn-guard pattern (raw checkDiscExit true at spawn; guarded hasLeftSpawn&&checkDiscExit false until ball leaves spawn radius, then correctly fires on later legitimate exit). Mass-ratio-SIZE trap explicitly avoided and verified via PhysicsEntity reconstruction. 3 plans remain in Phase 6 (physics-trial disc-arena state machine, feedback circular-error scoring, experiment timeline wiring + UAT).
- 2026-07-09: 06-05 complete — disc circular-error feedback (executed ahead of 06-04, which was still in progress concurrently). `feedback-trial.js` gained an `arena_mode === 'disc'` branch at the top of `trial()` (rim, ghost target, crosshair, chord-line rendering; scoring via `angularError` -> arc-length distance; degree-based error readout; disc-specific `finishTrial` schema) and an exported `createDiscFeedbackTrial` builder using wrap-safe `angleLerp` bias interpolation. Rect Euclidean path and `createFeedbackTrial` verified byte-for-byte unchanged (zero deleted lines across both task commits). Git-hygiene note: a concurrent-execution race briefly swept 06-04's staged, uncommitted `physics-trial.js` changes into a 06-05 commit; caught immediately via `git show --stat`, corrected with `git reset --soft` + selective unstage, and re-committed cleanly — no code was lost or altered, see 06-05-SUMMARY.md Deviations section. 1 plan remains fully unstarted in Phase 6 (06-06, timeline wiring + UAT); 06-04 (physics-trial disc-arena state machine) remains in progress.
- 2026-07-09: 06-04 complete — physics-trial disc-arena state machine. New `jspsych/src/plugins/disc-arena.js` sibling module (buildDiscEntities/renderDisc/clickToExitAngle/isClickInResponseZone) plus a complete `arena_mode === 'disc'` code path added to `physics-trial.js`: PHASE enum gains OCCLUDED; live-entity construction (no Boundary, no mass override — center-ball mass ratio derives from sqrt(k)-scaled diameter); animation loop auto-starts, steps Engine.step() every frame through ANIMATING/OCCLUDED, and only trusts checkDiscExit once the moving ball has left the spawn radius (hasLeftSpawn guard — verified via a standalone Node smoke test, 12/12 generated trials captured a valid exit, spawn-guard never fired on frame 1); red->green go-cue (rimGo) gates rim-click acceptance to PREDICTING only; endTrial emits the disc schema (predicted_exit_angle, ground_truth_exit_angle, relative_angle_alpha, mass_ratio_k, spawn_index, spawn_jitter, arena_mode) with NO circular_error (feedback-trial.js/06-05 is its sole owner) — confirmed field names match what createDiscFeedbackTrial (06-05) expects. Rect mode confirmed byte-for-byte unchanged at every juncture (diff-reviewed). Git-hygiene note (same concurrent-execution race as 06-05, other side of it): 06-05's commit momentarily swept up my staged Task-2a changes, then self-corrected via reset+unstage; my subsequent Task-2b commit (`f999741`) ended up containing both Task 2a and 2b's work in one commit instead of two — content verified complete and correct via `git show`, `node --check`, and `node tests/validate-engine.js` (ALL PASS). Only 06-06 (timeline wiring + UAT) remains in Phase 6.

### Blockers/Concerns

None. Phase 5 implementation is feature-complete; 05-VERIFICATION.md scenarios are now exercisable end-to-end. One acknowledged concern: feedback finishTrial data-schema break — any post-hoc analysis script keyed on the old `endpoint_mode` or `error_distance` columns will need to be updated to read `reward_target`, `displayed_distance`, `scoring_distance`. Phase 3 outputs unaffected. Phase 6 Plan 01 introduced no new blockers — config/survey foundation is additive and self-contained. Phase 6 Plan 02 introduced no new blockers; one environment quirk noted (test-runner directory-arg invocation) — see 06-02-SUMMARY.md. Phase 6 Plan 03 introduced no new blockers; the same environment quirk reconfirmed unrelated to this plan's files (see 06-03-SUMMARY.md). Phase 6 Plan 04/05 introduced no code blockers; the `predicted_exit_angle`/`ground_truth_exit_angle` field-name contract between 06-04's physics-trial `finishTrial` and 06-05's `createDiscFeedbackTrial` has been cross-checked and matches. Only remaining Phase 6 work is 06-06 (timeline wiring + UAT), which should also double-check the still-untuned `CONFIG.DISC.occlusion_ms`/`go_cue_delay_ms` placeholders (1000ms each) during manual verification.

## Session Continuity

Last session: 2026-07-09
Stopped at: Completed 06-04-PLAN.md (Phase 6 physics-trial disc-arena state machine). 06-06 (timeline wiring + UAT) is the only plan remaining in Phase 6.
Resume file: None
