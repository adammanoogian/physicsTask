---
phase: 08-scenario-abstraction
plan: 02
subsystem: data-loading
tags: [csv-loader, papaparse, schema-driven, scenario-abstraction, pendulum-prep]

# Dependency graph
requires:
  - phase: 01-precomputed-paths
    provides: original loadPaths/loadFullPaths hardcoded objA/objB loader
provides:
  - Schema-driven discoverPathSchema(fieldNames) parsing path<n>_<entity>_<axis>
    header columns into {trialIndices, entitiesByTrial}
  - buildTrialPathObject/buildPathsFromRows pure helpers usable by any future
    scenario's CSV shape
  - loadPaths/loadFullPaths generalized to iterate discovered trial indices and
    entity tokens instead of a hardcoded `for (n=0;n<=80;n++)` + objA/objB loop
  - Byte-identical ax/ay/bx/by back-compat aliases preserved for existing
    two-entity (objA/objB) CSVs, plus a new generic `entities` view for
    single/N-entity designs
affects: [11-pendulum-oscillation, 09-bouncing, 10-projectile-falling]

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "Schema discovery from CSV header (PapaParse result.meta.fields) instead
      of hardcoded column templates/trial-count loops"
    - "Hermetic node:test of browser-global-dependent modules via
      globalThis.window/Papa/fetch stubs installed before dynamic import"

key-files:
  created:
    - tests/csv-loader-schema.test.mjs
    - tests/fixtures/single_entity_paths.csv
  modified:
    - jspsych/src/utils/csv-loader.js

key-decisions:
  - "discoverPathSchema() regex path<n>_<entity>_<axis> is the sole schema
    source of truth — no hardcoded objA/objB or <=80 trial-count anywhere in
    loadPaths/loadFullPaths"
  - "objA->ax/ay, objB->bx/by alias mapping preserved verbatim for back-compat;
    a parallel generic entities view added so single/N-entity designs
    (Pendulum) don't need synthetic objB columns"
  - "loadMetadata explicitly left untouched (out of scope per plan) — theta
    columns already parse via ?? default"

patterns-established:
  - "Column-template regex discovery pattern for future scenario CSV schemas
    (extendable beyond x/y axis and objA/objB/objC tokens)"

# Metrics
duration: ~10min
completed: 2026-07-16
---

# Phase 8 Plan 02: Schema-Driven CSV Path Loader Summary

**CSV path loader now derives its entity list and trial count from the header row itself (`path<n>_<entity>_<axis>` regex), replacing the hardcoded `objA`/`objB`/`<=80` loop while keeping the existing two-entity output byte-identical.**

## Performance

- **Duration:** ~10 min
- **Tasks:** 2
- **Files modified:** 3 (1 modified, 2 created)

## Accomplishments

- Added exported `discoverPathSchema(fieldNames)` that parses PapaParse header
  field names into `{trialIndices, entitiesByTrial}` via the
  `path<n>_<entity>_<axis>` template — no hardcoded `objA`/`objB` or `n<=80`.
- Added `buildPathsFromRows`/`buildTrialPathObject` pure helpers; `loadPaths`
  and `loadFullPaths` now iterate the discovered schema instead of a fixed
  loop.
- Preserved the existing `{ax, ay, bx, by}` back-compat alias shape
  byte-for-byte for any CSV containing `objA`/`objB`, so every existing
  consumer (physics-trial.js precomputed mode, `extractTrueEndpoints`) is
  unaffected.
- Added a generic `entities` view (`paths[n].entities = {token: {x, y}}`) so
  single-entity designs (Pendulum, Phase 11) and future N-entity scenarios can
  load without needing a synthetic `objB`.
- New hermetic test suite proves: (a) a synthetic single-entity CSV (no
  `objB` anywhere) loads successfully end-to-end through the public
  `loadPaths()` API with occlusion (null cell) preserved, and (b) the
  2-entity `objA`/`objB` schema still discovers both entities and still
  produces the `ax/ay/bx/by` aliases.

## Task Commits

Each task was committed atomically:

1. **Task 1: Schema-driven entity/trial discovery in loadPaths + loadFullPaths** - `f48f22d` (feat)
2. **Task 2: Single-entity load test + 2-entity regression + fixture** - `bcf115e` (test)

_Note: Task 1's implementation was found already present in the working tree
(uncommitted) at the start of this execution — verified against the plan's
exact spec (regex grammar, alias preservation, generic entities view) before
committing; no rework was needed._

## Files Created/Modified

- `jspsych/src/utils/csv-loader.js` - `discoverPathSchema`, `buildPathsFromRows`,
  `buildTrialPathObject` (new pure helpers); `loadPaths`/`loadFullPaths`
  generalized to be schema-driven; `loadMetadata` untouched (out of scope)
- `tests/csv-loader-schema.test.mjs` - single-entity load test, 2-entity
  alias regression, hermetic `Papa`/`window`/`fetch` stubs
- `tests/fixtures/single_entity_paths.csv` - synthetic 2-trial, single-entity
  (objA only, no objB) fixture with a blank cell for occlusion testing

## Decisions Made

- Kept `loadMetadata` completely untouched per the plan's explicit scope
  boundary (metadata widening is Phase 8's other plans' concern, not this one).
- Chose to exercise the full public `loadPaths()` API (via a stubbed `fetch`
  reading the on-disk fixture) rather than only testing the pure
  schema/builder functions directly, since it was straightforward to keep
  hermetic and gives stronger end-to-end confidence per the plan's "done"
  criteria ("single-entity CSV loads without error").
- Verified the already-present Task 1 implementation against the plan's exact
  requirements (regex grammar `path<n>_<entity>_<axis>`, `objA`/`objB` alias
  preservation, generic `entities` view) before committing rather than
  rewriting it, since it matched the spec precisely.

## Deviations from Plan

None - plan executed exactly as written. (Task 1's code was already present
in the working tree, uncommitted, at session start — verified byte-for-byte
against the plan's requirements before committing; this is not a deviation
from the plan's intent, just an unusual starting state.)

## Issues Encountered

Encountered the documented shared-git-index race (same pattern as Phase 6/7)
twice during Task 1's commit, working concurrently with peer plan 08-01:

1. First commit attempt (`git add jspsych/src/utils/csv-loader.js` then
   `git commit`) swept in the peer's uncommitted `jspsych/src/config.js` and
   untracked `tests/config-scenario.test.mjs` despite them not being staged
   by this process. Caught immediately via `git show --stat`, corrected with
   `git reset --soft HEAD~1` + selective `git restore --staged` on the two
   peer files.
2. Second attempt: after re-staging only `csv-loader.js`, `git commit`
   reported "no changes added to commit" — the peer process had run its own
   `git add`/`git commit` in the shared index between my stage and commit
   commands (visible as `dae9e05 feat(08-01): ...` appearing in `git log`
   immediately after). Re-staged `csv-loader.js` a third time and committed
   successfully — verified via `git show --stat` that exactly 1 file
   (`csv-loader.js`) was in the resulting commit.

No code was lost or altered in either case; both corrections followed the
STATE.md-documented pattern exactly. Task 2's commit encountered no race
(peer's files had already settled by that point).

## User Setup Required

None - no external service configuration required.

## Next Phase Readiness

- SCEN-06 is satisfied: the CSV path loader is entity-count/column-driven,
  a synthetic single-entity design loads successfully, and the existing
  two-entity 81-trial shape is verified byte-identical (both via the
  regression test and via `git diff` review showing the alias-emission code
  path is structurally unchanged for objA/objB CSVs).
- `discoverPathSchema`/`buildPathsFromRows` are ready to be reused as-is by
  Phase 11 (Pendulum, single-entity) and any future >2-entity scenario CSV.
- Full 57-suite/162-test suite green (up from 158 pre-plan); `engine/*.js`
  has zero diff; `node --check` passes.
- This plan is fully independent of 08-01 (registry/dispatch) and 08-03/08-04
  (which wire the registry into physics-trial.js) — no blockers for those
  plans from this work.

---
*Phase: 08-scenario-abstraction*
*Completed: 2026-07-16*
