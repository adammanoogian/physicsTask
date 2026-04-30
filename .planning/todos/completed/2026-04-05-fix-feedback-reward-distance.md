---
created: 2026-04-05T00:00
title: Fix feedback/reward for prediction distance
area: experiment
files:
  - jspsych/src/plugins/physics-trial.js
  - jspsych/src/experiment.js
---

## Problem

The feedback/reward system needs to be fixed for how far off the prediction was from the true endpoint. User reported this during Phase 4 checkpoint review. The existing feedback trial (Phase 3) shows ghost ball and error line, but the distance calculation or display may need correction.

## Solution

TBD - investigate current feedback trial implementation and scoring logic to identify what's broken.

---

**Resolved 2026-04-30** via Phase 5 Plan 05-02: distance label normalised to screen diagonal via `Math.hypot(aspectRatio, 1)`; see `jspsych/src/plugins/feedback-trial.js` near line 189.
