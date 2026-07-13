---
phase: 07-adaptive-staircase
plan: 04
subsystem: disc-arena-rendering
tags: [jspsych, disc-arena, canvas, rng, seeded-generator, coordinates]

# Dependency graph
requires:
  - phase: 06-radial-arena-config
    provides: disc-trial-generator.js (generateDiscTrials shuffled-cycle idiom), disc-arena.js (renderDisc/normToPixel convention)
  - phase: 07-adaptive-staircase (07-02)
    provides: CONFIG.DISC.reference (tick_len/color/jitter_deg) and CONFIG.DISC.visible_post_collision_frames_levels default surface
provides:
  - "visible_post_collision_frames per-trial field emitted by generateDiscTrials via the standard shuffled-cycle idiom, appended after all existing rng draws (single-element default is rng-neutral)"
  - "renderReferenceTick + referenceTickEndpoints exports in disc-arena.js: short inward radial reference-tick renderer built in norm space then normToPixel'd"
affects: [07-adaptive-staircase (05-discrimination-plugin-wiring), 07-adaptive-staircase (06-verification)]

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "makeCycle shuffled-cycle idiom applied to a new *_levels knob (visible_post_collision_frames_levels), appended strictly after all pre-existing rng-consuming cycles/draws to preserve rng-neutral single-element defaults"
    - "Pure endpoint-math helper (referenceTickEndpoints) factored out of a canvas-drawing function (renderReferenceTick) specifically so geometry is Node-testable without a DOM/canvas"

key-files:
  created:
    - tests/disc-arena-reference.test.mjs
  modified:
    - jspsych/src/utils/disc-trial-generator.js
    - jspsych/src/plugins/disc-arena.js
    - tests/disc-trial-generator.test.mjs

key-decisions:
  - "nextVisibleFrames cycle constructed and drawn last (after paSim) in the per-trial loop, guaranteeing the new rng consumption point can never precede/shift any existing draw"
  - "referenceTickEndpoints built as a separate exported pure function (not inlined in renderReferenceTick) purely to make the geometry testable in plain Node without a canvas/DOM shim"
  - "Test file shims globalThis.window before dynamically importing disc-arena.js (mirrors the existing tests/config-staircase.test.mjs pattern), since disc-arena.js transitively imports config.js which reads window.innerWidth/innerHeight at import time"
  - "Collinearity assertion in the reference-tick test uses a cross/dot-product check rather than atan2 angle-equality, because atan2's branch-cut discontinuity at phi=PI makes a raw angle-difference comparison flaky at that exact boundary (float sign flip on a ~1e-16 y-component) — not a bug in referenceTickEndpoints itself"

patterns-established:
  - "N (visible_post_collision_frames) is now a fourth Phase-7-added shuffled-cycle knob living entirely in the generator; Plan 05 must NOT write it into occlusion_ms (Pitfall 1 boundary preserved)"

# Metrics
duration: 14min
completed: 2026-07-14
---

# Phase 07 Plan 04: Generator N-field + Reference-Tick Renderer Summary

**Added `visible_post_collision_frames` as a fourth shuffled-cycle condition in `generateDiscTrials` (rng-neutral at its single-element default) and a new `renderReferenceTick`/`referenceTickEndpoints` export pair in `disc-arena.js` that draws a short inward radial tick built in norm space then `normToPixel`'d — with a mandatory φ=0 cross-check proving its angle matches the codebase's existing exit-angle convention.**

## Performance

- **Duration:** 14 min
- **Started:** 2026-07-14T09:08:00Z (approx)
- **Completed:** 2026-07-14T09:22:00Z (approx)
- **Tasks:** 2
- **Files modified:** 3 (1 new test file, 2 modified source files, 1 modified test file — 4 total touched)

## Accomplishments
- `generateDiscTrials` emits `visible_post_collision_frames` on every trial via the same `makeCycle` shuffled-cycle idiom as every other `*_levels` knob; the new cycle is constructed and drawn strictly after every pre-existing rng-consuming operation, so the single-element default `[10]` is provably rng-neutral (byte-for-byte parity test passes)
- `disc-arena.js` gained `referenceTickEndpoints` (pure norm-space-then-`normToPixel` geometry) and `renderReferenceTick` (canvas draw consuming it) — both new, additive exports; `renderDisc` untouched
- The tick renderer's angle convention is pinned to the rest of the codebase via a φ=0 cross-check test against `normToPixel(center.x + arena_radius, center.y, cw, ch)`, catching the exact sin-sign/y-down class of bug the plan called out as checker B1
- Both `git diff`s for the modified source files show additions-only (0 deletions each), confirmed via `git diff --stat` and a deletion-line grep

## Task Commits

Each task was committed atomically:

1. **Task 1: Emit visible_post_collision_frames as a shuffled-cycle level (generator)** - `4176f2b` (feat)
2. **Task 2: renderReferenceTick — short inward radial tick, built in norm space (disc-arena)** - `de754a5` (feat)

**Plan metadata:** (this commit, docs: complete plan)

_Note: no TDD tasks in this plan — both were `type="auto"` with tests added alongside the implementation._

## Files Created/Modified
- `jspsych/src/utils/disc-trial-generator.js` - added `visible_post_collision_frames_levels` destructure (default `[10]`), `nextVisibleFrames` cycle (constructed after all existing cycles), and the per-trial `visible_post_collision_frames` field (drawn last, pushed into the trial object)
- `jspsych/src/plugins/disc-arena.js` - added `referenceTickEndpoints(discParams, phi, tickLen, cw, ch)` (pure endpoint math) and `renderReferenceTick(ctx, cw, ch, discParams, phi, tickLen, color)` (canvas draw); both new exports, `renderDisc`/`clickToExitAngle`/`isClickInResponseZone`/`buildDiscEntities` unchanged
- `tests/disc-trial-generator.test.mjs` - added a `visible_post_collision_frames (N) shuffled-cycle level` describe block: byte-for-byte parity case (default vs. explicit `[10]` vs. baseline, comparing all pre-existing fields via object destructuring) and a multi-level `[0, 10, 20]` full-coverage/seed-reproducibility case, with a W4 joint-cell-coverage comment
- `tests/disc-arena-reference.test.mjs` (new) - rim-distance, inward-offset, not-a-chord, collinearity (cross/dot-product, branch-cut-safe), φ=0 absolute-orientation cross-check, and φ=+90° above-center sanity tests for `referenceTickEndpoints`; shims `globalThis.window` before dynamically importing `disc-arena.js` (mirrors `tests/config-staircase.test.mjs`)

## Decisions Made
- `nextVisibleFrames()` is called at the very end of the per-trial loop body (after `paSim`), not just after cycle *construction* — belt-and-suspenders against any future reordering accidentally moving an rng-consuming call after it
- Collinearity test uses cross/dot products instead of atan2 angle-equality specifically to sidestep atan2's ±π branch-cut discontinuity at exactly φ=π (a pure floating-point test artifact, not a defect in `referenceTickEndpoints` — confirmed the other 5 assertion types, including the φ=0 absolute cross-check, all pass cleanly at every tested angle including φ=π)
- Window-stub-before-dynamic-import pattern reused verbatim from `tests/config-staircase.test.mjs` rather than inventing a new jsdom/canvas shim, keeping the Node-only, zero-new-dependency constraint intact

## Deviations from Plan

None — plan executed exactly as written. The only wrinkle was an expected Node-environment detail (config.js's `window.innerWidth` import-time read, transitively pulled in by `disc-arena.js`), which the plan's own context notes already anticipated as solvable via the established window-stub pattern from Plan 07-02's test file; not a code bug, so no deviation-rule applies.

## Issues Encountered
- Initial version of the "endpoints share the same angle" test used `Math.atan2` angle-difference comparison and failed at φ=π due to the atan2 branch-cut float-sign-flip described above. Resolved by switching that one assertion to a cross/dot-product collinearity check (branch-cut-safe); all other assertions (including the mandatory φ=0 and φ=+90° checks) were unaffected and passed on the first run.

## User Setup Required

None — no external service configuration required.

## Next Phase Readiness
- Plan 05 (discrimination plugin wiring) can now: (a) read `trial.visible_post_collision_frames` off generated trials for its frame-counted occlusion trigger, keeping it strictly separate from `occlusion_ms`; (b) import and call `renderReferenceTick`/`referenceTickEndpoints` from `disc-arena.js` during the discrimination go-cue, trusting that φ maps to the same geometric convention as `pv_exit_angle`/`pa_exit_angle`/`exitAngle`/`spawnAngle`
- No blockers. `CONFIG.STAIRCASE` and the Phase 7 `CONFIG.DISC` keys declared in 07-02 remain otherwise unconsumed until Plan 05 wires the discrimination trial type and physics-trial/experiment integration
- W4 reminder carried forward: joint-cell balance across `condition_axes` (e.g. `egress_deg` x `visible_post_collision_frames`) is statistical, not guaranteed, since each `*_levels` axis (including the new N cycle) shuffles independently — Plan 03's staircase bank warns on under-coverage but cannot manufacture it

---
*Phase: 07-adaptive-staircase*
*Completed: 2026-07-14*
