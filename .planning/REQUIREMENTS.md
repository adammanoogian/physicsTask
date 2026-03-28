# Requirements: physicsTask jsPsych Web Experiment

**Defined:** 2026-03-27
**Core Value:** JS physics engine must produce numerically identical trajectories to Python engine

## v1 Requirements

Requirements for initial release. Each maps to roadmap phases.

### Scaffolding & Infrastructure

- [ ] **SCAF-01**: jsPsych 7.x project scaffold with index.html, package.json, config.js in `jspsych/`
- [ ] **SCAF-02**: Coordinate utilities (normToPixel, pixelToNorm, normSizeToPixel) with round-trip validation
- [ ] **SCAF-03**: CSV loader parses reduced_paths.csv and trial_metadata.csv into indexed arrays
- [ ] **SCAF-04**: Mouse tracker records per-frame position, button state, and hit-test results matching PsychoPy format

### Trial Plugins

- [ ] **TRIAL-01**: Physics trial plugin renders precomputed paths on canvas with rAF animation
- [ ] **TRIAL-02**: Animation triggers on objA click, ends on catch zone click, records prediction coordinates
- [ ] **TRIAL-03**: Post-trial confidence slider (0-100, require_movement)
- [ ] **TRIAL-04**: Live physics trial plugin runs Engine.step() each frame instead of reading precomputed arrays
- [ ] **TRIAL-05**: Dual-mode toggle (precomputed vs live) in experiment config
- [ ] **TRIAL-06**: Feedback trial plugin shows ghost ball, error line, distance text between trial and confidence
- [ ] **TRIAL-07**: Multi-object trial plugin renders N balls with per-object occlusion frames

### Surveys

- [ ] **SURV-01**: PIS, consent, demographics surveys converted from PsychoPy to SurveyJS/jsPsych format
- [ ] **SURV-02**: PDI, SPQ-BRU, CAPE questionnaires converted and rendering correctly
- [ ] **SURV-03**: Debrief survey displays after physics task

### Experiment Flow

- [ ] **FLOW-01**: Example/instruction loop with up to 3 repetitions (redo on 'r', continue on 'g')
- [ ] **FLOW-02**: Main timeline assembles: preload -> fullscreen -> surveys -> instructions -> examples -> 81 trials -> debrief
- [ ] **FLOW-03**: Cue reminder trials appear at trials 10, 30, 50, 73
- [ ] **FLOW-04**: Data output columns match S01_01_extract_raw_data.py expected schema

### JS Physics Engine

- [ ] **ENGN-01**: Engine constants ported from Python (GRAVITY, DRAG, TV, etc.) with identical computed values
- [ ] **ENGN-02**: PhysicsEntity class ported with gravity(), position helpers, instance-specific physics
- [ ] **ENGN-03**: Boundary class ported with catch zone support
- [ ] **ENGN-04**: CollisionDetector ported (circle-circle with overlap, boundary detection)
- [ ] **ENGN-05**: Collision resolvers ported (elastic collision, egress rotation, temporal freeze, catch stop, wall bounce)
- [ ] **ENGN-06**: Engine.step() ported — full simulation loop matching Python iteration order
- [ ] **ENGN-07**: Validation suite passes: all reference trajectories match Python within +/-0.001 normalized units

### Feedback & Reward

- [ ] **FDBK-01**: True endpoint available (from full_paths.csv or live engine computation)
- [ ] **FDBK-02**: Feedback renderer shows ghost ball at true endpoint with color-coded error
- [ ] **FDBK-03**: Reward system tracks points, streaks, cumulative score with configurable formula
- [ ] **FDBK-04**: Feedback and reward toggleable in config (disable cleanly for experiments without feedback)
- [ ] **FDBK-05**: Physics-aligned vs physics-violating dual-endpoint display option

### Multi-Object

- [ ] **MOBJ-01**: EntityManager creates N PhysicsEntity objects from config with independent physics params
- [ ] **MOBJ-02**: Engine handles N-body collisions between all entity pairs correctly
- [ ] **MOBJ-03**: Experiment design generator in JS produces valid trials matching Python skip criteria
- [ ] **MOBJ-04**: Config presets for chain reactions, simultaneous approach, and distractor scenarios

### Hosting & Deployment

- [ ] **HOST-01**: Experiment deployable to JATOS, Cognition.run, or custom Express.js endpoint
- [ ] **HOST-02**: SONA/Prolific integration via URL parameters with completion redirect

## v2 Requirements

Deferred to future milestones. Tracked but not in current roadmap.

### Adaptive Experiments

- **ADAPT-01**: Trial generation adapts difficulty based on participant performance
- **ADAPT-02**: Staircase procedure for psychophysics threshold estimation

### Advanced Analytics

- **ANAL-01**: Real-time data quality monitoring during collection
- **ANAL-02**: Automated participant exclusion based on engagement metrics

## Out of Scope

| Feature | Reason |
|---------|--------|
| Mobile native app | Web-first approach, responsive design sufficient |
| 3D physics engine | Existing paradigm is 2D, no scientific need |
| Rewriting Python engine | JS is a port, Python remains authoritative |
| Analysis pipeline changes | jsPsych output conforms to existing scripts |
| Real-time multiplayer | Single-participant experiment design |
| Video recording | Privacy concerns, not needed for collision prediction |

## Traceability

| Requirement | Phase | Status |
|-------------|-------|--------|
| SCAF-01 | Phase 1 | Complete |
| SCAF-02 | Phase 1 | Complete |
| SCAF-03 | Phase 1 | Complete |
| SCAF-04 | Phase 1 | Complete |
| TRIAL-01 | Phase 1 | Complete |
| TRIAL-02 | Phase 1 | Complete |
| TRIAL-03 | Phase 1 | Complete |
| TRIAL-04 | Phase 2 | Complete |
| TRIAL-05 | Phase 2 | Complete |
| TRIAL-06 | Phase 3 | Complete |
| TRIAL-07 | Phase 4 | Pending |
| SURV-01 | Phase 1 | Complete |
| SURV-02 | Phase 1 | Complete |
| SURV-03 | Phase 1 | Complete |
| FLOW-01 | Phase 1 | Complete |
| FLOW-02 | Phase 1 | Complete |
| FLOW-03 | Phase 1 | Complete |
| FLOW-04 | Phase 1 | Complete |
| ENGN-01 | Phase 2 | Complete |
| ENGN-02 | Phase 2 | Complete |
| ENGN-03 | Phase 2 | Complete |
| ENGN-04 | Phase 2 | Complete |
| ENGN-05 | Phase 2 | Complete |
| ENGN-06 | Phase 2 | Complete |
| ENGN-07 | Phase 2 | Complete |
| FDBK-01 | Phase 3 | Complete |
| FDBK-02 | Phase 3 | Complete |
| FDBK-03 | Phase 3 | Complete |
| FDBK-04 | Phase 3 | Complete |
| FDBK-05 | Phase 3 | Complete |
| MOBJ-01 | Phase 4 | Pending |
| MOBJ-02 | Phase 4 | Pending |
| MOBJ-03 | Phase 4 | Pending |
| MOBJ-04 | Phase 4 | Pending |
| HOST-01 | Phase 1 | Complete |
| HOST-02 | Phase 1 | Complete |

**Coverage:**
- v1 requirements: 36 total
- Mapped to phases: 36
- Unmapped: 0

---
*Requirements defined: 2026-03-27*
*Last updated: 2026-03-28 after Phase 3 completion*
