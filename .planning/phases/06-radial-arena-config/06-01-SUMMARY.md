---
phase: 06-radial-arena-config
plan: 01
subsystem: config
tags: [config, jspsych, surveyjs, dva, disc-arena]

# Dependency graph
requires:
  - phase: 05-feedback-bias-manipulation
    provides: CONFIG.FEEDBACK block pattern (reward_target dispatch, bias formula) that this plan's DISC/DVA blocks follow stylistically
provides:
  - "CONFIG.ARENA_MODE toggle ('rect' default, 'disc' opt-in)"
  - "CONFIG.DISC block: geometry, mass-ratio levels, 50%-collision target, spawn/jitter, go-cue timing placeholders, seed, num_trials, rim/ball visuals"
  - "CONFIG.DVA block: viewing-distance/screen-width fallbacks, disc_dva target, use_dva_sizing toggle"
  - "demographics.json screen_diagonal_inches + viewing_distance_cm self-report fields"
affects: [06-02-dva-angular-utils, 06-03-disc-trial-generator, 06-04-physics-trial-disc-mode, 06-05-feedback-circular-error, 06-06-disc-timeline-wiring]

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "Arena-mode gating: single CONFIG.ARENA_MODE toggle read once in experiment.js (Plan 06 pattern, not yet wired) rather than scattered checks"
    - "Config blocks documented inline with PLACEHOLDER comments for values needing later tuning (occlusion_ms, go_cue_delay_ms)"

key-files:
  created: []
  modified:
    - jspsych/src/config.js
    - jspsych/surveys/demographics.json

key-decisions:
  - "ARENA_MODE added as a new top-level CONFIG key (not nested) to mirror PHYSICS_MODE's existing top-level placement"
  - "DISC.min_click_radius included per RESEARCH's soft-gate recommendation (avoids degenerate atan2 near arena centre) — Claude's discretion per CONTEXT"
  - "DVA self-report chosen over @jspsych/plugin-virtual-chinrest (RESEARCH decision 6A) — zero new npm dependency, matches CONTEXT's 'config-driven, retunable' ethos; virtual-chinrest remains a documented upgrade path"
  - "spawn_jitter_deg defaulted to 5 (Claude's discretion per CONTEXT) — small enough to preserve the 12-position discrete factorial while breaking exact retinal-position repetition"

patterns-established:
  - "New Phase 6 CONFIG blocks (DISC, DVA) follow the FEEDBACK/MULTI_OBJECT block style: object literal with inline comments describing units and purpose"

# Metrics
duration: 8 min
completed: 2026-07-09
---

# Phase 6 Plan 01: Config + Survey Foundation Summary

**Additive CONFIG.ARENA_MODE/DISC/DVA blocks plus two new demographics self-report fields establish the shared config contract for the disc arena, with rect mode byte-for-byte unaffected.**

## Performance

- **Duration:** 8 min
- **Started:** 2026-07-09T19:40:00Z
- **Completed:** 2026-07-09T19:48:15Z
- **Tasks:** 2
- **Files modified:** 2

## Accomplishments
- `CONFIG.ARENA_MODE` added defaulting to `'rect'`, the single gate for all downstream disc-mode plans
- `CONFIG.DISC` block covers geometry (center, arena_radius, ball diameters), mass-ratio levels, 50%-collision calibration target, 12 spawn positions + jitter, go-cue timing placeholders, seed, trial count, and rim/ball visual styling
- `CONFIG.DVA` block provides viewing-distance/screen-width fallbacks, Long's 14.5° disc target, and a `use_dva_sizing` toggle
- `demographics.json` now collects `screen_diagonal_inches` and `viewing_distance_cm` — the MVP self-report path feeding DVA sizing in Plan 06

## Task Commits

Each task was committed atomically:

1. **Task 1: Add ARENA_MODE, CONFIG.DISC, and CONFIG.DVA blocks to config.js** - `e939dda` (feat)
2. **Task 2: Add self-report DVA metadata fields to demographics.json** - `adb7060` (feat)

**Plan metadata:** (this commit, see below)

## Files Created/Modified
- `jspsych/src/config.js` - Appended ARENA_MODE toggle, DISC block (18 keys), DVA block (4 keys); zero existing keys touched
- `jspsych/surveys/demographics.json` - Appended `screen_diagonal_inches` and `viewing_distance_cm` text/number fields after `education`; six original fields unchanged

## Decisions Made
- Self-report survey fields chosen over `@jspsych/plugin-virtual-chinrest` for DVA metadata collection (RESEARCH decision 6A) — no new dependency, matches project's config-driven ethos; documented as an upgrade path for later
- `min_click_radius` added to `CONFIG.DISC` per RESEARCH's soft-gate recommendation to avoid degenerate `atan2` near the arena centre
- `spawn_jitter_deg: 5` chosen at Claude's discretion (per CONTEXT) as a magnitude small enough to preserve Long's 12-position discrete factorial while still breaking exact retinal repetition
- `occlusion_ms` and `go_cue_delay_ms` both set to placeholder `1000` with explicit "needs tuning" comments, per CONTEXT's deferred-timing-tuning decision

## Deviations from Plan

None - plan executed exactly as written.

## Issues Encountered

None. Note: the plan's Task 1 verify command (`node -e "import('./jspsych/src/config.js')..."`) needs a `global.window` stub to run standalone in Node, since `config.js` reads `window.innerWidth/innerHeight` at module load time (pre-existing behavior, unrelated to this plan's changes — confirmed via `git diff` showing only additive lines). Verified with the stub; all assertions passed.

## User Setup Required

None - no external service configuration required.

## Next Phase Readiness
- `CONFIG.ARENA_MODE`, `CONFIG.DISC`, and `CONFIG.DVA` are in place and ready to be read by Plan 06-02 (DVA/angular math utils), 06-03 (disc trial generator), 06-04 (physics-trial disc mode), 06-05 (feedback circular-error), and 06-06 (timeline wiring)
- `demographics.json` self-report fields are ready for Plan 06-06 to read (with `CONFIG.DVA` fallbacks when survey data absent) — note surveys are currently commented out in `experiment.js` for testing, per existing project state
- No blockers. Rect mode confirmed unaffected (diff shows purely additive config changes)

---
*Phase: 06-radial-arena-config*
*Completed: 2026-07-09*
