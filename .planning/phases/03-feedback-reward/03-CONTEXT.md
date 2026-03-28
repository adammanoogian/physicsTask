# Phase 3: Feedback & Reward - Context

**Gathered:** 2026-03-28
**Status:** Ready for planning

<domain>
## Phase Boundary

Add post-trial feedback visualization and a scoring system to the existing jsPsych experiment. After each catch zone click (before the confidence slider), show the true endpoint and error line. Display a persistent running score. All feedback features toggleable via config. Dual-endpoint mode available for debrief/training only.

</domain>

<decisions>
## Implementation Decisions

### Feedback Visuals
- **Ghost ball:** Outlined circle (no fill) at the true landing position — visually distinct from the solid ball
- **Error line:** Single color line from participant's click to true endpoint — no color-coded judgment (green/yellow/red)
- **No error text:** Visual only — the line and ghost ball communicate accuracy without numbers
- **Display duration:** Stays visible until participant presses a key — they control the pacing

### Reward/Scoring Mechanics
- **Formula:** Distance-based continuous scoring — points = max(0, 100 - error_scaled). Closer predictions earn more.
- **No streaks:** Each trial scored independently — no streak multipliers
- **Score display:** Persistent in corner of screen (small, non-distracting) — visible throughout trials
- **End-of-experiment summary:** Show total points (Claude's discretion on exact format)

### Feedback Timing
- **Appears after catch zone click, before confidence slider** — participant sees accuracy feedback, THEN rates confidence. Note: this means feedback could influence confidence ratings (this is intentional — the user chose this order)
- **Shows during example AND main trials** — participants learn the feedback mechanic during examples

### Dual-Endpoint Display
- **Only in separate debrief/training mode** — never during main experiment. Prevents contaminating main experiment data.
- **Visual distinction:** Different colors — PV endpoint (blue outline), PA endpoint (white/grey outline)
- **Configurable:** Experiment designer enables dual-endpoint per block via config

### Config Toggles
- Feedback enabled/disabled (master toggle)
- Score display enabled/disabled
- Dual-endpoint mode enabled/disabled (off by default, only for debrief/training)
- All should work cleanly when disabled — no artifacts, no errors

### Claude's Discretion
- Exact error line color and width
- Ghost ball outline style (line width, opacity)
- Score corner position and font size
- Points formula scaling (how error maps to 0-100 points)
- End-of-experiment summary layout
- Feedback canvas rendering approach (separate plugin or overlay on trial canvas)
- How true endpoint is sourced (from full_paths.csv in precomputed mode, from engine in live mode)

</decisions>

<specifics>
## Specific Ideas

- The feedback should feel informative, not judgmental — a simple line showing "here's where it actually went" rather than "you were wrong"
- Score in corner should be small enough to not distract from the main task
- The coding plan (CODING_PLAN.md) has detailed specs for feedback renderer and reward system
- True endpoint in precomputed mode needs full_paths.csv (unoccluded trajectories) — check if this is already copied to jspsych/resources/

</specifics>

<deferred>
## Deferred Ideas

None — discussion stayed within phase scope

</deferred>

---

*Phase: 03-feedback-reward*
*Context gathered: 2026-03-28*
