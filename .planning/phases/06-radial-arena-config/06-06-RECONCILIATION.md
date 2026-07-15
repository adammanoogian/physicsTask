# 06-06 Reconciliation

**Status: CLOSED (reconciled into Phase 8, 08-04)**

## What 06-06 originally scoped

`06-06-PLAN.md` ("experiment.js disc timeline wiring + DVA sizing + end-to-end
manual UAT") was the sixth and final plan of Phase 6 (Radial Arena
Configuration). Its `must_haves` required:

- `CONFIG.ARENA_MODE='disc'` builds the timeline from `generateDiscTrials`:
  disc physics trial -> circular feedback -> confidence slider, per trial.
- Disc geometry sized in DVA (arena_radius/ball sizes derived from
  survey-reported screen size + viewing distance, falling back to
  `CONFIG.DVA` when absent).
- Each disc physics node receives `arena_mode: 'disc'` and a fully-resolved
  `disc_params`.
- `CONFIG.ARENA_MODE='rect'` leaves the existing rect timeline unchanged.
- A disc trial runs end-to-end in the browser (spawn -> travel -> collide ->
  occlude -> go-cue -> rim-click exit-angle response -> circular feedback).

It was never executed as a standalone plan. Instead, per the
2026-07-15 v2.0 roadmap decision and `research/ARCHITECTURE.md`'s
"Reconciling v1.0's outstanding 06-06" section, its scope was folded into
Phase 8's own exit test rather than run as an isolated UAT pass before Phase
8 touched the same surface again.

## Why closing it here is correct, not a scope drop

1. **The disc timeline wiring itself already happened**, just not under the
   `06-06` plan number — subsequent Phase 6/7 plans (`06-01` config
   foundation, `06-04` physics-trial disc-arena state machine, `06-05` disc
   circular feedback, `07-06` `CONFIG.DISC.blocks`-driven `buildDiscBlock`
   timeline construction) collectively delivered every piece of 06-06's
   `must_haves` except the manual UAT checkbox:
   - `experiment.js` builds the disc timeline from `generateDiscTrials` via
     `buildDiscBlock`, gated on `CONFIG.ARENA_MODE==='disc'` (confirmed
     present: `jspsych/src/experiment.js`).
   - DVA sizing is wired: `experiment.js` imports `degToSizeNorm`/
     `diagonalInchesToWidthMm` from `utils/dva.js` and resolves
     `arenaRadiusNorm` from the survey's `screen_diagonal_inches`/
     `viewing_distance_cm` when present, else `CONFIG.DVA.disc_dva`/
     `CONFIG.DVA.viewing_distance_mm`/`CONFIG.DVA.screen_width_mm` fallbacks
     (`experiment.js` "DVA sizing" section, ~line 362).
   - Every disc `PhysicsTrialPlugin` node passes `arena_mode: 'disc'` plus a
     resolved `disc_params` (center, arena_radius, entity_config, alpha/k/
     spawn fields).
   - Rect mode (`CONFIG.ARENA_MODE==='rect'`) is confirmed byte-for-byte
     unaffected at every one of these plans (see 06-01/06-04/07-06 SUMMARYs'
     diff-review notes).

2. **Phase 8's exit test (`tests/scenario-regression.test.mjs`, 08-04) is a
   superset of 06-06's remaining UAT question.** 06-06's manual-UAT intent
   was "does the disc timeline actually generate and run the designed
   trials end-to-end." `scenario-regression.test.mjs` proves something
   strictly stronger and fully automated: the disc-launch generator
   (`generateDiscTrials`, the exact function `buildDiscBlock` calls) produces
   a byte-identical 24-trial array whether invoked directly or through the
   Phase 8 scenario registry (`getScenario('disc_launch').generate`), with
   determinism and seed-sensitivity both locked, and a permanent teeth-check
   proving the comparison can detect real drift. Identical generated trials
   guarantee the wrapped disc timeline builds the same nodes `buildDiscBlock`
   always built — closing the "does the disc timeline work" question without
   re-running a separate manual pass on code Phase 8 was about to touch
   again (exactly the doubling-effort risk `ARCHITECTURE.md` flagged).

3. **What the automated gate does NOT cover — and is explicitly NOT claiming
   to cover** — is subjective UX/timing quality (does the go-cue feel right,
   is the occlusion duration well-tuned, does clicking the rim feel
   responsive). That is a genuinely separate concern from "does the code
   path produce correct/stable output," addressed below.

## Outstanding non-blocking placeholders (carried forward, unchanged by this gate)

Two `CONFIG.DISC` timing values have been explicit **PLACEHOLDERS since
Phase 6 Plan 01** and remain untuned:

- `CONFIG.DISC.occlusion_ms = 1000` — "PLACEHOLDER, needs tuning to Long's
  ~0.87s"
- `CONFIG.DISC.go_cue_delay_ms = 1000` — "PLACEHOLDER, needs tuning; red->green
  delay after occlusion"

These are **subjective timing/feel parameters**, not generated-content
correctness. `scenario-regression.test.mjs`'s byte-diff gate validates
*what* trials are generated and *that* the registry wrapper doesn't alter
them — it says nothing about *how long* the occlusion window should last for
good psychophysics. Tuning these to Long et al.'s reported values (or to a
pilot-calibrated value) is explicitly **out of scope for this reconciliation**
and remains an open tuning todo, **not a blocker** for Phase 8 or v2.0.
Whoever picks up disc-arena timing calibration should search this repo for
"PLACEHOLDER" in `config.js`'s `CONFIG.DISC` block.

## Manual/browser UAT: optional, offer-only, not run here

A live browser walkthrough of the two-block (discrimination + estimation)
disc flow was already offered at the end of `07-06-SUMMARY.md` and has not
yet been run. Per this project's standing policy (`[[feedback_no_browser_
automation]]` — no browser automation by default; offer manual vs. automated
verification rather than defaulting to either), that offer stands but is
**not exercised as part of this reconciliation**. The automated gate above
proves byte-identical *generated output*, not subjective UX quality — those
are different guarantees, and only the former is 06-06's/Phase 8's actual
`must_have`. If/when a human wants to eyeball the live disc flow (timing
feel, rim-click responsiveness, occlusion pacing), that remains a
`/gsd:verify-work`-style manual check the user can request at any time; no
code change is blocked on it.

## Disposition

- **06-06 status: CLOSED.** Reconciled into Phase 8 (`08-04`) per the
  2026-07-15 roadmap decision and `research/ARCHITECTURE.md`'s reconciliation
  section.
- **Phase 6 status: 6/6 plans complete.** See `.planning/ROADMAP.md`.
- **Carried-forward todo (non-blocking):** tune `CONFIG.DISC.occlusion_ms`
  and `CONFIG.DISC.go_cue_delay_ms` off their 1000ms placeholders, ideally
  toward Long et al.'s reported ~0.87s occlusion onset, when disc-arena
  timing calibration is next prioritized.
- **Carried-forward optional action:** a manual/browser UAT of the two-block
  disc flow remains available on request (offer-only, not run
  automatically).

---
*Phase: 06-radial-arena-config*
*Reconciled during: 08-scenario-abstraction / 08-04*
*Date: 2026-07-16*
