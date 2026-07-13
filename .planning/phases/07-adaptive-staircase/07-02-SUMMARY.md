---
phase: 07-adaptive-staircase
plan: 02
subsystem: config
tags: [config, disc-arena, staircase, psychophysics, jspsych]

# Dependency graph
requires:
  - phase: 06-radial-arena-config
    provides: CONFIG.DISC/CONFIG.DVA additive config surface and the disc-arena runtime that reads it
provides:
  - CONFIG.DISC.response_mode, blocks, reference, occlusion_trigger, visible_post_collision_frames_levels (all inert at default)
  - CONFIG.STAIRCASE (method/rule/start/step/reversal params, constant_offsets_deg, condition_axes, response_keys, interleave, seed)
  - tests/config-staircase.test.mjs locking the additive-default + separate-seed invariants
affects: [07-adaptive-staircase remaining plans (utils/staircase.js, disc discrimination trial generator, physics-trial/experiment wiring, verification)]

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "Additive-only CONFIG extension: new keys appended inside existing blocks (CONFIG.DISC) or as a new sibling top-level block (CONFIG.STAIRCASE), never editing an existing key's value — mirrors Phase 6's CONFIG.DISC/CONFIG.DVA precedent"
    - "Config vocabulary lands before any consuming module (Wave 1) so later plans reference stable key names instead of re-deriving them"

key-files:
  created:
    - tests/config-staircase.test.mjs
  modified:
    - jspsych/src/config.js

key-decisions:
  - "CONFIG.DISC.blocks stays null by default — block-sequencing machinery (discrimination/estimation ordering) is entirely opt-in and does not run at all until a later plan reads it"
  - "CONFIG.STAIRCASE.seed (24680) intentionally decoupled from CONFIG.DISC.seed (12345) — own mulberry32 stream, enforced by a dedicated test assertion"

patterns-established:
  - "Toolbox mandate applied literally: CONFIG.STAIRCASE.condition_axes is a config-supplied array of trial field names, not a hardcoded {egress,N} pair, so later plans cannot bake in a fixed condition factorial"

# Metrics
duration: 9min
completed: 2026-07-14
---

# Phase 7 Plan 02: Additive CONFIG.STAIRCASE + CONFIG.DISC Surface Summary

**Declared the entire Phase 7 config vocabulary (CONFIG.STAIRCASE plus five new CONFIG.DISC keys) as strictly additive, inert-by-default extensions to `jspsych/src/config.js`, with a Node test locking the invariant that the existing continuous rim-click disc path is untouched.**

## Performance

- **Duration:** 9 min
- **Started:** 2026-07-14T00:55:00+02:00 (approx)
- **Completed:** 2026-07-14T01:04:01+02:00
- **Tasks:** 2/2
- **Files modified:** 2 (1 modified, 1 created)

## Accomplishments
- CONFIG.DISC gained `response_mode`, `blocks`, `reference`, `occlusion_trigger`, and `visible_post_collision_frames_levels` — all with defaults that reproduce today's Phase 6 continuous disc behavior byte-for-byte
- New top-level `CONFIG.STAIRCASE` block declares the full procedure/condition vocabulary (method, rule, step/reversal params, `constant_offsets_deg`, `condition_axes`, `response_keys`, `interleave`, its own `seed`) that Plans 03-06 will read — no procedure detail hardcoded downstream
- `tests/config-staircase.test.mjs` machine-checks the additive-default contract and the separate-rng-stream anti-pattern guard (`CONFIG.STAIRCASE.seed !== CONFIG.DISC.seed`)
- Verified via `git diff --stat` that the config.js change is additions-only (64 insertions, 0 deletions) — no existing key's value was touched

## Task Commits

Each task was committed atomically:

1. **Task 1: Add CONFIG.DISC block/reference/occlusion + CONFIG.STAIRCASE additively** - `fd76cf4` (feat)
2. **Task 2: Node smoke test locking the additive-default invariants** - `52e2b68` (test)

**Plan metadata:** (this commit, docs: complete plan)

## Files Created/Modified
- `jspsych/src/config.js` - Appended `response_mode`/`blocks`/`reference`/`occlusion_trigger`/`visible_post_collision_frames_levels` inside CONFIG.DISC; added new top-level CONFIG.STAIRCASE block. No existing key value changed.
- `tests/config-staircase.test.mjs` - Node test asserting CONFIG.DISC additive defaults are inert and CONFIG.STAIRCASE exposes the documented config-driven shape, including the separate-seed guard.

## Decisions Made
- Followed the plan's literal key list and default values verbatim (no deviation in the config surface itself).
- Test file installs a minimal `globalThis.window = { innerWidth, innerHeight }` stub before dynamically importing `config.js`, since `CONFIG.CANVAS_WIDTH/HEIGHT` read `window.innerWidth/innerHeight` at module-import time — no prior test file in `tests/` imported `config.js` directly, so this stub pattern is new but mirrors how `experiment.js` overwrites those same placeholders before use in the browser.

## Deviations from Plan

None in the config content or test content — plan executed exactly as written. One process-level git-hygiene deviation encountered and corrected (documented below; not a Rule 1-4 code deviation, no code was affected).

### Git-hygiene: concurrent-execution race swept a foreign file into Task 1's commit

- **Found during:** Task 1 commit
- **Issue:** A separate concurrently-running agent (working on another Phase 7 plan, evidently the `utils/staircase.js` staircase-reducer plan) had created and left `tests/staircase.test.mjs` staged/untracked in the shared working tree at the moment `git commit -m "..."` (no pathspec) was run for Task 1. Because that file was staged in the index by the other process at that instant, my commit (which had only explicitly `git add`-ed `jspsych/src/config.js`) captured both files — `git show --stat HEAD` confirmed 2 files were committed instead of 1. This is the same class of race documented in `06-05-SUMMARY.md`/`06-04-SUMMARY.md` from Phase 6 (concurrent plan execution sharing one git index).
- **Fix:** `git reset --soft HEAD~1` to undo the commit while keeping both files staged, then `git restore --staged tests/staircase.test.mjs` to unstage only the foreign file (returning it to untracked, ready for its own owning plan to commit), then recommitted with only `jspsych/src/config.js` staged. Verified via `git show --stat HEAD` that the corrected commit contains exactly 1 file (64 insertions, 0 deletions).
- **Files affected:** None of my plan's files were altered; `tests/staircase.test.mjs` was returned to its pre-race untracked state, unaffected.
- **Committed in:** `fd76cf4` (corrected Task 1 commit)

---

**Total deviations:** 1 git-hygiene correction (no Rule 1-4 code deviations)
**Impact on plan:** No impact on delivered config content, verification, or scope. Task 2's commit was staged and verified individually (`git status --short` showed only `tests/config-staircase.test.mjs` staged) to guard against a repeat.

## Issues Encountered
Same concurrent-execution git race noted above under Deviations — resolved via `git reset --soft` + selective unstage, matching the established Phase 6 precedent. No data or code was lost.

## User Setup Required
None - no external service configuration required.

## Next Phase Readiness
- `CONFIG.STAIRCASE` and the five new `CONFIG.DISC` keys are stable, named, and available for Plans 03-06 (staircase reducer utils, discrimination trial generator/reference rendering, physics-trial/experiment wiring, verification) to read without needing to guess key names or add their own config.
- Rect mode and the existing continuous disc estimation path are confirmed byte-for-byte unaffected (additions-only diff + passing Node invariant test).
- Concurrent Phase 7 plan execution is active in this repo (another agent was mid-flight on the `utils/staircase.js` reducer plan during this execution) — future executors in this phase should expect the same shared-index git race and follow the `reset --soft` + selective-unstage correction pattern rather than assuming a single-writer git index.
- Full `tests/` suite (explicit file list, per the documented Node v22/Windows test-runner directory-arg quirk) is green: 115/115 passing including the new file.

---
*Phase: 07-adaptive-staircase*
*Completed: 2026-07-14*
