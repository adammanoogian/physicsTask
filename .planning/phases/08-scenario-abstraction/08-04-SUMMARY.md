---
phase: 08-scenario-abstraction
plan: 04
subsystem: testing
tags: [byte-diff, regression-gate, node-test, scenario-registry, 06-06-closure]

# Dependency graph
requires:
  - phase: 08-scenario-abstraction
    provides: "08-01 scenarios/registry.js (getScenario, SCENARIO_IDS) and 08-03 physics-trial.js/experiment.js dispatch wiring"
provides:
  - "tests/scenario-regression.test.mjs — SCEN-07 automated byte-diff (exact-equality) acceptance gate for rect Michotte (81-trial design, passthrough + 120-frame rollout) and disc launch (24-trial design, full-array deep equality)"
  - "Permanent in-file TEETH CHECK suite proving the gate detects real drift, not just passing vacuously"
  - ".planning/phases/06-radial-arena-config/06-06-RECONCILIATION.md — written closure record for v1.0's outstanding 06-06"
  - "Phase 6 marked 6/6 Complete and Phase 8 marked 4/4 Complete in ROADMAP.md"
affects: [09-bouncing-scenario, 10-projectile-scenario, 11-pendulum-scenario, 12-cross-scenario-analysis]

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "Byte-diff acceptance gate via LIVE WRAPPER-PURITY comparison: same seeded generator called directly (the unmodified pre-refactor code path) vs through the registry, compared with assert.deepStrictEqual — no stale fixture snapshot needed since the direct path IS the pre-refactor snapshot, reconstructed on demand"
    - "Permanent in-file teeth-check pattern: mutate a real cloned generator output and assert the exact-equality comparison fails, proving the gate has detection power (not just a tautological self-comparison)"
    - "v1.0 plan closure via reconciliation doc: a plan whose remaining scope is subsumed by a later phase's exit test gets a written RECONCILIATION.md rather than being force-executed standalone"

key-files:
  created:
    - tests/scenario-regression.test.mjs
    - .planning/phases/06-radial-arena-config/06-06-RECONCILIATION.md
  modified:
    - .planning/ROADMAP.md

key-decisions:
  - "Rect byte-diff gate uses 8 synthesized representative meta rows (not loaded from trial_metadata.csv) covering every buildEntityConfig knob (block_type variety, egress, overlap, temporal, mass, speed_factor, michotte_angle) plus the unrecognised-block_type fallback branch, keeping the test hermetic"
  - "Rect rollout comparison applies the same post-construction mass-override pattern as tests/verify-live-vs-csv.mjs (PhysicsEntity's constructor recomputes mass from density*diameter^2, so entity_config.cubeA/cubeB.mass must be re-applied after construction)"
  - "Disc discConfig object is a plain-data reconstruction of CONFIG.DISC's default shape (config.js cannot be imported in bare Node — window.innerWidth at module scope) rather than an import"
  - "Teeth-check is implemented BOTH as a permanent in-file automated suite (mutate a real cloned output, assert the comparison fails) AND as a one-time manual verification (temporarily perturbed disc_launch.js's wrapper, ran the suite, observed 1 failure, reverted, re-ran green) per the plan's literal <verify> instruction"
  - "06-06 closure documents that its wiring/DVA-sizing must_haves were already delivered across 06-01/06-04/07-06 (verified via grep of experiment.js's DVA-sizing section) — only the manual-UAT checkbox was outstanding, and that is what Phase 8's gate supersedes"
  - "CONFIG.DISC.occlusion_ms/go_cue_delay_ms explicitly flagged as non-blocking subjective-timing placeholders, distinct from the gate's generated-content-correctness guarantee"
  - "Manual/browser UAT of the two-block disc flow remains offer-only per the no-browser-automation-by-default policy — not run as part of this reconciliation"
  - "Fixed two stale unchecked 06-04/06-05 ROADMAP.md checkboxes while closing Phase 6 (both have existing SUMMARY.md files) — Rule 1 bug fix, directly adjacent to the edit being made"

patterns-established:
  - "Byte-diff regression gates for future scenario phases (9-11) should follow this file's structure: passthrough exact-equality + rollout/output exact-equality + determinism/seed-sensitivity + a permanent teeth-check suite"

# Metrics
duration: ~15min
completed: 2026-07-16
---

# Phase 8 Plan 04: Byte-Diff Acceptance Gate + 06-06 Closure Summary

**`tests/scenario-regression.test.mjs` proves rect Michotte (81-trial) and disc launch (24-trial) produce byte-identical output through the new scenario registry vs the unmodified direct generators, with a permanent teeth-check and a written closure of v1.0's outstanding 06-06.**

## Performance

- **Duration:** ~15 min
- **Started:** 2026-07-15T23:44:00Z (approx)
- **Completed:** 2026-07-15T23:59:25Z
- **Tasks:** 2/2
- **Files modified:** 3 (2 created, 1 modified)

## Accomplishments

- `tests/scenario-regression.test.mjs` created: rect passthrough exact-equality (8 representative metas covering every `buildEntityConfig` knob), rect 120-frame rollout per-frame `===` exact-equality (4 of the 8 metas, run through the live `Engine`/`PhysicsEntity`/`Boundary`), disc 24-trial full-array `deepStrictEqual`, disc determinism (same seed twice identical) and seed-sensitivity (seed+1 differs) checks
- Permanent, CI-safe TEETH CHECK suite (4 assertions) proves the exact-equality comparisons detect real divergence on cloned-and-mutated real outputs — not a tautological self-comparison
- Manual teeth-check also performed once during execution: temporarily perturbed `disc_launch.js`'s wrapper (`generate()`), ran the full test file, observed the disc full-array equality assertion FAIL (1 fail / 12), then reverted (`git diff --stat` confirmed byte-identical to the committed version) and re-ran green (12/12)
- `.planning/phases/06-radial-arena-config/06-06-RECONCILIATION.md` written: documents that 06-06's wiring/DVA-sizing `must_haves` were already delivered by 06-01/06-04/07-06 (confirmed by grepping `experiment.js`'s DVA-sizing section), and that the automated byte-diff gate supersedes the remaining manual-UAT scope; flags `CONFIG.DISC.occlusion_ms`/`go_cue_delay_ms` as still-untuned, non-blocking timing placeholders; notes optional manual/browser UAT remains offer-only
- `ROADMAP.md` updated: 06-06 marked closed (with a pointer to the reconciliation doc), Phase 6 marked 6/6 Complete, Phase 8 marked 4/4 Complete, in both the phase checklist and the Progress table; also corrected two stale unchecked 06-04/06-05 checkboxes (both have existing SUMMARY.md files)

## Task Commits

Each task was committed atomically:

1. **Task 1: Byte-diff regression gate — rect 81 + disc 24 through the registry** - `f20ee35` (test)
2. **Task 2: Reconcile and close v1.0 06-06** - `aa3e4b4` (docs)

## Files Created/Modified

- `tests/scenario-regression.test.mjs` - SCEN-07 byte-diff acceptance gate: rect passthrough + rollout exact equality, disc full-array deep equality, determinism/seed-sensitivity, permanent teeth-check suite (273 lines)
- `.planning/phases/06-radial-arena-config/06-06-RECONCILIATION.md` - Closure record: what 06-06 originally scoped, why closing it here is correct, what remains outstanding (non-blocking), disposition
- `.planning/ROADMAP.md` - 06-06 checkbox + note, Phase 6/8 checklist entries, Progress table rows (6 lines changed), plus 06-04/06-05 checkbox correction

## Decisions Made

- Used LIVE wrapper-purity comparison (same seeded generator called direct vs via registry) as the chosen reading of "byte-diff vs pre-refactor snapshot," per the plan's own INTERPRETATION NOTE — stated verbatim in the test file's header comment
- Synthesized 8 representative rect metas rather than loading `trial_metadata.csv` rows, to keep the test hermetic and dependency-free while still covering every manipulation knob and the fallback branch
- Reconstructed `CONFIG.DISC`'s default shape as a plain `DISC_CONFIG` object in the test file (config.js cannot be imported in bare Node — `window.innerWidth` at module scope)
- Implemented the teeth-check both as a permanent automated suite (satisfies the "must have TEETH" constraint for every future CI run) and as a one-time manual perturb-run-revert cycle against the actual `disc_launch.js` wrapper (satisfies the plan's literal `<verify>` instruction) — belt-and-braces, not redundant, since only the manual pass exercises the real source file rather than a synthetic clone
- 06-06 closure explicitly separates "generated-content correctness" (what the byte-diff gate proves) from "subjective timing/UX quality" (what it does NOT prove) — the two untuned placeholder timings are carried forward as an open todo, not silently dropped or falsely marked resolved

## Deviations from Plan

None - plan executed exactly as written. (Minor housekeeping while touching the adjacent ROADMAP.md section: corrected two stale unchecked 06-04/06-05 checkboxes that had existing SUMMARY.md files — a pre-existing inconsistency unrelated to this plan's own scope, fixed because leaving them unchecked while asserting "Phase 6: 6/6 Complete" one line below would have been self-contradictory. Rule 1 — bug fix, not a deviation from this plan's actual objective.)

## Issues Encountered

None. No concurrent-execution git-index race this run (solo wave 3, no peer agent) — both task commits verified via `git show --stat` to contain only their intended files.

## User Setup Required

None - no external service configuration required.

## Next Phase Readiness

- **Phase 8 is complete (4/4 plans).** The scenario registry (08-01), schema-driven CSV loader (08-02), scenario dispatch wiring (08-03), and this byte-diff acceptance gate + 06-06 closure (08-04) collectively deliver SCEN-01 through SCEN-08.
- **v1.0 is now fully closed out.** 06-06 was the sole outstanding v1.0 plan; it is now reconciled and closed via this plan's automated gate, per the 2026-07-15 roadmap decision. Phase 6 is 6/6 Complete.
- Full jspsych/tests suite is green: 183/183 (up from 171 before this plan's 12 new assertions).
- `jspsych/src/engine/*.js` confirmed zero diff across the entire Phase 8 execution (08-01 through 08-04).
- Two non-blocking timing placeholders (`CONFIG.DISC.occlusion_ms`, `CONFIG.DISC.go_cue_delay_ms`, both 1000ms) remain untuned since Phase 6 Plan 01 — flagged in `06-06-RECONCILIATION.md` as an open tuning todo for whoever next prioritizes disc-arena timing calibration. Not a blocker for Phase 9+.
- An optional manual/browser UAT of the disc two-block flow remains available on request (offer-only, per the no-browser-automation-by-default policy) — not run as part of this plan.
- Ready for Phase 9 (Bouncing) planning: the scenario registry, additive config surface, schema-driven CSV loader, and scenario dispatch/data-widening are all in place and byte-diff-verified as inert for the two existing paradigms.

---
*Phase: 08-scenario-abstraction*
*Completed: 2026-07-16*
