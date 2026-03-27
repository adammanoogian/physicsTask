# Project State

## Project Reference

See: .planning/PROJECT.md (updated 2026-03-27)

**Core value:** JS physics engine must produce numerically identical trajectories to Python engine
**Current focus:** Phase 1 — Precomputed Paths

## Current Position

Phase: 1 of 4 (Precomputed Paths)
Plan: 2 of 5 in current phase
Status: In progress
Last activity: 2026-03-27 — Completed 01-02-PLAN.md (CSV loader with path indexing and metadata parsing)

Progress: [██░░░░░░░░] 17% (2/12 plans)

## Performance Metrics

**Velocity:**
- Total plans completed: 2
- Average duration: 7 min
- Total execution time: 0.2 hours

**By Phase:**

| Phase | Plans | Total | Avg/Plan |
|-------|-------|-------|----------|
| 01-precomputed-paths | 2/5 | 14 min | 7 min |

**Recent Trend:**
- Last 5 plans: 11 min, 3 min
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

### Pending Todos

None.

### Blockers/Concerns

None.

## Session Continuity

Last session: 2026-03-27T09:31:48Z
Stopped at: Completed 01-02-PLAN.md
Resume file: None
