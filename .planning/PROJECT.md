# physicsTask — jsPsych Web Experiment

## What This Is

A dual-implementation physics collision prediction experiment: a Python package (`physicsTask/`) generates and simulates ball collision trajectories with configurable physics manipulations (egress, overlap, temporal delay, mass, size), and a jsPsych web experiment (`jspsych/`) presents those collisions to participants in the browser for online behavioral research. Both implementations share identical physics logic so they can be validated against each other and upgraded together.

## Core Value

The JavaScript physics engine must produce numerically identical trajectories to the Python engine — if the physics diverge, the experiment is scientifically invalid.

## Requirements

### Validated

<!-- Shipped and confirmed valuable. -->

- [x] Python physics engine with PhysicsEntity, Boundary, CollisionDetector, solver, Engine classes
- [x] Experiment runner with configurable conditions (overlap, egress, temporal, mass, size)
- [x] Multiple block types (michotte, michotte_angle, two_random, psychophysics)
- [x] CSV/NPY output for trajectories (reduced_paths, full_paths, batch_data)
- [x] Condition design system (full factorial, random, latin square, mixed)
- [x] GIF visualization and batch processing CLI tools
- [x] Coordinate utilities for collision setup (angle, type-3, michotte)

### Active

<!-- Current scope. Building toward these. -->

- [ ] jsPsych 7.x web experiment replicating current PsychoPy task
- [ ] JavaScript physics engine port (numerically identical to Python)
- [ ] Precomputed path playback from Python-generated CSVs
- [ ] Live in-browser physics simulation
- [ ] Post-trial feedback and reward visualization
- [ ] Multi-object (N-ball) extension with independent physics per entity
- [ ] Data output compatible with existing analysis pipeline (S01-S10 scripts)
- [ ] Survey conversion (PsychoPy/SurveyJS format)
- [ ] Online hosting (JATOS/Cognition.run/custom)

### Out of Scope

<!-- Explicit boundaries. Includes reasoning to prevent re-adding. -->

- Mobile app — web-first, responsive but not native
- Real-time multiplayer — single-participant experiment only
- 3D physics — existing engine is 2D, no need to extend
- Rewriting the Python engine — JS is a port, not a replacement
- Analysis pipeline changes — jsPsych output must conform to existing scripts

## Context

- The Python `physicsTask` package (v1.0.0) is the authoritative physics implementation
- The experiment studies Michotte's launching effect with physics manipulations
- Participants predict where Ball B will land after an occluded collision
- Current experiment runs via PsychoPy/Pavlovia; jsPsych migration enables broader online deployment
- Physics uses normalized height coordinates centered at (0,0), range ~[-0.5, 0.5]
- 120 frames per trial at 60fps, with occlusion midpoint between collision and catch
- Surveys: PIS, consent, demographics, PDI, SPQ-BRU, CAPE, debrief
- Data pipeline expects specific column formats (mouse.x, mouse.y arrays per frame, etc.)

## Constraints

- **Numerical equivalence**: JS engine must match Python to within ±0.001 normalized units per frame
- **Data compatibility**: Output must work with existing S01_01_extract_raw_data.py pipeline
- **Directory structure**: JS code in `jspsych/` subdirectory, Python in `physicsTask/`
- **jsPsych version**: 7.x (plugin API)
- **Browser targets**: Chrome, Firefox, Safari — must handle rAF timing differences
- **Coordinate system**: Height-normalized units, Y-up in physics, Y-down on canvas

## Current Milestone: v1.0 jsPsych Web Experiment

**Goal:** Port the physics experiment to jsPsych with a numerically equivalent JS engine, feedback layer, and multi-object support.

**Target features:**
- Working jsPsych experiment with precomputed paths (Phase 1)
- Live JS physics engine validated against Python (Phase 2)
- Post-trial feedback and reward system (Phase 3)
- N-ball multi-object extension (Phase 4)

## Key Decisions

| Decision | Rationale | Outcome |
|----------|-----------|---------|
| JS code in `jspsych/` subdirectory | Keep both implementations in one repo for synchronized upgrades | -- Pending |
| jsPsych 7.x | Current stable version with plugin API | -- Pending |
| Port physics, don't wrap Python | Browser-native execution, no server dependency for live mode | -- Pending |
| Precomputed mode first, then live | Derisks experiment delivery — Phase 1 works without JS engine | -- Pending |

---
*Last updated: 2026-03-27 after milestone v1.0 initialization*
