---
phase: 09-bouncing
plan: 02
subsystem: physics-arena
tags: [jspsych, physics, canvas, registry-delegate, hit-testing]

# Dependency graph
requires:
  - phase: 08-scenario-abstraction
    provides: "registry.js's delegate field contract (unused until now), disc-arena.js's precedent export shape (buildXEntities/renderX/isClickInResponseZone), coordinates.js's scenario-agnostic hitTestRect"
provides:
  - "jspsych/src/utils/scenario-arena.js — the FIRST populated registry delegate: buildBounceEntities, renderBounceFrame, isClickInArena"
  - "Free-2D-click hit-test contract (isClickInArena) reused unchanged by Phase 10 (Projectile) per plan design"
affects: [09-03, 09-04, 09-05, phase-10-projectile]

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "Arena delegate module: CONFIG-free, Node-testable in isolation (colors/params passed via state, not imported from CONFIG) — a stricter variant of disc-arena.js's CONFIG-importing precedent"
    - "Free-2D-click hit-test: reuse hitTestRect over full arena bounds rather than reinventing rectangle math or a fixed-strip check"

key-files:
  created:
    - jspsych/src/utils/scenario-arena.js
    - tests/scenario-arena.test.mjs
  modified: []

key-decisions:
  - "scenario-arena.js imports no CONFIG (unlike disc-arena.js) — colors/params passed via state/hardcoded, keeping it Node-testable with zero jsPsych/browser globals, per the plan's explicit design note"
  - "isClickInArena's arenaBoundsNorm defaults to {cx:0,cy:0,w:1,h:1} as a one-time constant (X_BOUND=Y_BOUND=1), not a per-trial param — differs from disc mode's per-trial arena_radius"

patterns-established:
  - "First populated registry delegate — proves the registry.js delegate contract end-to-end ahead of physics-trial.js wiring (09-04)"

# Metrics
duration: 8min
completed: 2026-07-16
---

# Phase 9 Plan 2: Bouncing Arena Delegate Summary

**scenario-arena.js — Bouncing's free-2D-click rect-arena delegate (buildBounceEntities/renderBounceFrame/isClickInArena), reusing coordinates.js's hitTestRect over the full [0,1]-engine-box arena instead of a fixed bottom CATCH_ZONE strip**

## Performance

- **Duration:** ~8 min
- **Started:** 2026-07-16T00:55:00Z (approx)
- **Completed:** 2026-07-16T01:04:37Z
- **Tasks:** 2
- **Files modified:** 2 (1 created source, 1 created test)

## Accomplishments
- `jspsych/src/utils/scenario-arena.js` created as the first populated `registry.js` `delegate` — mirrors `disc-arena.js`'s export shape but stays fully CONFIG-free/Node-testable
- `buildBounceEntities` constructs `[ball, boundary]` with `types:'dynamic'` ball (gravity-live, Pitfall B) and `catch_side:null` boundary (all four walls bounce, Pitfall C)
- `isClickInArena` implements the free-2D-click contract — a click anywhere inside the `[0,1]`-engine-box-mapped-to-norm arena scores as the endpoint, proven via top/bottom/centre acceptance and an outside-box rejection, explicitly contrasted with the existing bottom-strip `CATCH_ZONE`
- `renderBounceFrame` draws black background + ball with the same NaN/occlusion guards used by `physics-trial.js`'s `drawBall` and `disc-arena.js`'s `renderDisc`

## Task Commits

Each task was committed atomically:

1. **Task 1: buildBounceEntities + renderBounceFrame** - `ab9396f` (feat)
2. **Task 2: isClickInArena free-2D-click + unit tests** - `d21f1de` (feat)

**Plan metadata:** (this commit, pending)

## Files Created/Modified
- `jspsych/src/utils/scenario-arena.js` - Bouncing's arena delegate: buildBounceEntities, renderBounceFrame, isClickInArena
- `tests/scenario-arena.test.mjs` - unit tests for entity-build contract + free-2D-click hit-test (including the non-bottom-strip differentiator and a direct hitTestRect delegation check)

## Decisions Made
- Kept `scenario-arena.js` CONFIG-free (per the plan's explicit design note) rather than importing `CONFIG` the way `disc-arena.js` does — colors/params flow through the `state` object or are hardcoded (black background), preserving pure-Node testability with zero jsPsych/browser globals
- `isClickInArena`'s `arenaBoundsNorm` default `{cx:0,cy:0,w:1,h:1}` treated as a one-time engine-constant conversion (X_BOUND=Y_BOUND=1), not a per-trial parameter, distinguishing it from disc mode's per-trial `arena_radius`

## Deviations from Plan

None - plan executed exactly as written.

## Issues Encountered

None. One environmental note (not a deviation in my own work): the full bare `node --test` suite showed 1 failure (`tests/bounce-physics.test.mjs`) at the time of my Task 2 verification — this is the sibling plan 09-01's file, mid-TDD-RED-phase (peer agent had just committed a deliberately-failing test as its own RED step, per `test(09-01): add failing reflection/theta0/Pitfall-A tests for bounce-physics`). Confirmed via `git log`/`git show --stat` that this file was never staged or touched by either of my commits — `tests/scenario-arena.test.mjs` alone is fully green (10/10), and both my task commits contain only my own files. Not a regression I introduced or need to fix; 09-01 will resolve its own RED->GREEN transition independently.

## User Setup Required

None - no external service configuration required.

## Next Phase Readiness
- The registry `delegate` contract is now proven end-to-end with a real populated example (previously `null` for both `michotte`/`disc_launch`) — unblocks 09-04's `physics-trial.js` wiring (nesting a `scenario-arena.js` call one level inside the existing rect `else` branch, per the plan's design notes and the Phase 8 dispatch-comment precedent).
- `isClickInArena`/`buildBounceEntities`/`renderBounceFrame` are designed to be reused UNCHANGED by Phase 10 (Projectile) per the plan's stated purpose — no changes anticipated there.
- No blockers. `jspsych/src/engine/*.js` confirmed zero diff (`git diff --stat jspsych/src/engine/` empty).
- Concurrent-execution note for future executors: this run's shared-git-index race was benign and self-resolving — the peer plan's (09-01) uncommitted `tests/bounce-physics.test.mjs` appeared transiently in `git status --short` between my task commits but was never staged by my process and had been committed by the peer's own process by the time I ran my Task 2 `git add`. No `git reset --soft`/selective-restore correction was needed this run, unlike several Phase 6-8 plans.

---
*Phase: 09-bouncing*
*Completed: 2026-07-16*
