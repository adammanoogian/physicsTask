---
created: 2026-04-30T07:50
title: Fix two-ball launch trial type in jsPsych
area: experiment
files:
  - jspsych/src/plugins/physics-trial.js
  - jspsych/src/entities/EntityManager.js
  - jspsych/src/experiment.js
---

## Problem

The two-ball launch trial type in jsPsych is not rendering or behaving correctly. The standard michotte case (single Ball A launched into a stationary Ball B at center) works fine, but trial configurations where BOTH Ball A and Ball B have nonzero initial velocity (i.e., both balls launching toward each other or in the same direction) do not match the PsychoPy reference behavior.

Discovered while scoping Phase 5 manual UAT (2026-04-30). Deferred from Phase 5 verification — UAT will only exercise the standard one-ball-into-stationary-target case to keep the bias-manipulation verification focused.

Source of truth: `physics_v4` PsychoPy version on Pavlovia, which renders two-ball launch correctly.

## Solution

TBD — investigate after Phase 5 verification passes.

Likely suspects (in rough order of probability):
1. **physics-trial.js plugin** — initial-velocity setup may only be wiring Ball A's tv (target velocity), not Ball B's. Check the entity construction block where cubeA / cubeB are initialized.
2. **EntityManager** — Ball B may be flagged KINEMATIC by default (i.e., starts at rest, only moves after collision) vs DYNAMIC (responds to its own initial velocity). Two-ball launch requires both DYNAMIC.
3. **Live engine wrapper / experiment.js trial config** — the trial-config-to-engine-state translation may be stripping or zeroing Ball B's initial velocity for non-michotte trial types.

Investigation steps:
- Identify trial types in `trial_metadata.csv` where both A and B have nonzero initial velocity (likely `two_random` or `psychophysics` block_type per Python README).
- Run a single such trial in jsPsych precomputed mode — does the precomputed CSV trajectory render correctly? (Isolates plugin vs engine.)
- Run the same trial in live mode — does Engine.step() produce the right trajectory? (Isolates initial-velocity wiring.)
- Side-by-side compare against PsychoPy `physics_v4` showing the expected behavior.
