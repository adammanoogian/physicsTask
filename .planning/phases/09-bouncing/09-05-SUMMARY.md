---
phase: 09-bouncing
plan: 05
subsystem: experiment-timeline
tags: [jspsych, scenario-registry, bouncing, xdv, feedback, config-gated]

# Dependency graph
requires:
  - phase: 09-bouncing (09-01/09-02)
    provides: bounce-physics.js reflection stepper + scenario-arena.js delegate (buildBounceEntities/renderBounceFrame/isClickInArena)
  - phase: 09-bouncing (09-03)
    provides: scenarios/bounce.js paired-rollout (G/V) trial generator + registry descriptor
  - phase: 09-bouncing (09-04)
    provides: physics-trial.js live Bouncing dispatch (delegate branch) + feedback-trial.js's createScenarioFeedbackTrial
provides:
  - "experiment.js CONFIG.SCENARIO === SCENARIO_IDS.BOUNCE timeline branch: registry-generated trials -> live PhysicsTrialPlugin nodes -> createScenarioFeedbackTrial -> optional XDV-01 rating"
  - "XDV-01 plausibility rating wiring, config-gated OFF by default, reusing createConfidenceSlider's slider structure with a scenario-supplied prompt override"
  - "tests/bounce-timeline.test.mjs: hermetic gating-decision + config-contract lock"
  - ".planning/phases/09-bouncing/09-UAT-CHECKLIST.md: manual end-to-end verification steps (checkpoint deferred to human)"
affects: [10-projectile, 11-pendulum, 12-cross-scenario-analysis]

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "Scenario-block-as-sibling-branch: CONFIG.SCENARIO === SCENARIO_IDS.BOUNCE is a third top-level buildTimeline branch (disc-arena / bounce / rect-Michotte), never nested inside the existing rect testTrials loop"
    - "XDV rating reuses createConfidenceSlider's returned node and overrides only stimulus/data.trial_part, avoiding any signature change to a shared helper"

key-files:
  created:
    - tests/bounce-timeline.test.mjs
    - .planning/phases/09-bouncing/09-UAT-CHECKLIST.md
  modified:
    - jspsych/src/experiment.js

key-decisions:
  - "No path_data stub needed for Bouncing trial nodes: totalFrames (trial.path_data.ax.length) is computed once at trial() top but is only READ inside the precomputed-mode branch, which the delegate!=null dispatch never reaches — PhysicsTrialPlugin's existing path_data default ({ax:[],ay:[],bx:[],by:[]}) is sufficient and harmless, verified by tracing every totalFrames read site in physics-trial.js before deciding no stub/guard was needed (smaller than the plan's fallback option of guarding the read in physics-trial.js)."
  - "XDV rating node built by cloning createConfidenceSlider(i)'s return value and overriding only .stimulus and .data.trial_part — avoids widening createConfidenceSlider's signature (which the plan flagged as the smallest-change path), reuses its min/max/step/labels/on_finish rescaling verbatim."
  - "Bouncing scenario block placed as an `else if (CONFIG.SCENARIO === SCENARIO_IDS.BOUNCE)` branch, sibling to the disc-arena branch and the final rect-Michotte else — not nested inside the rect branch's testTrials loop — so the default CONFIG.SCENARIO === 'michotte' path never evaluates a single new line."
---

# Phase 9 Plan 05: Bouncing Timeline Wiring + XDV-01 Rating Summary

**Bouncing scenario wired end-to-end into experiment.js's timeline (registry generator -> live PhysicsTrialPlugin -> createScenarioFeedbackTrial -> optional XDV-01 plausibility rating), config-gated OFF by default so rect Michotte and disc-launch timelines are byte-identical.**

## Performance

- **Duration:** ~15 min
- **Started:** 2026-07-16T02:10:00Z (approx.)
- **Completed:** 2026-07-16T02:25:18Z
- **Tasks:** 2/2 automated tasks complete; 1 checkpoint (human-verify) deferred to human per no-browser-automation-by-default policy
- **Files modified:** 2 (1 created test file, 1 modified source file); 1 new planning artifact (UAT checklist)

## Accomplishments

- `experiment.js` gained a new `CONFIG.SCENARIO === SCENARIO_IDS.BOUNCE` timeline branch: generates trials via `getScenario(SCENARIO_IDS.BOUNCE).generate(...)`, pushes a live `PhysicsTrialPlugin` node per trial (carrying `scenario_theta`, `entity_config`, `occlusion_onset_frame`, `end_frame` verbatim from the generator) followed by `createScenarioFeedbackTrial(...)` when feedback is enabled.
- XDV-01 optional plausibility rating wired in: `if (CONFIG.XDV.enabled)` pushes a slider node built by cloning `createConfidenceSlider(i)`'s output and overriding only its `stimulus` (the bounce plausibility prompt from `CONFIG.XDV.prompt_templates[SCENARIO_IDS.BOUNCE]`) and `data.trial_part` (`'xdv_rating'`) — off by default, so no rect/disc trial is affected.
- Zero bare `'bounce'` string literals in `experiment.js` (verified via `grep -rn "'bounce'"` — empty result); `SCENARIO_IDS.BOUNCE` used exclusively.
- `tests/bounce-timeline.test.mjs` (10 assertions): replays the exact XDV gating decision as a pure predicate and locks it against the real `CONFIG.XDV` object (enabled=false -> no rating node; enabled=true -> rating node with the plausibility template, distinct from the causality-wording confidence-slider prompt), plus a `CONFIG.SCENARIOS.bounce`/`CONFIG.SCENARIO` config-contract check.
- Full suite green: **301/301** (291 baseline + 10 new). `tests/scenario-regression.test.mjs` (12/12) and `tests/scenario-wiring.test.mjs` (9/9) both green and unaffected — proves the new branch is genuinely additive. `jspsych/src/engine/*.js` confirmed zero diff.
- `.planning/phases/09-bouncing/09-UAT-CHECKLIST.md` authored with concrete manual verification steps (config values to set, local-serve command, per-step visual/interactive checks for both `CONFIG.XDV.enabled` states, and a rect/disc regression re-check) — the human-verify checkpoint's content, deferred rather than driven via browser automation.

## Task Commits

Each automatable task was committed individually:

1. **Task 1: Assemble the Bouncing scenario block in experiment.js** - `61354bf` (feat) — includes the XDV-01 gating logic (see Deviations: Process Note below for why Task 2's functional wiring landed in this commit rather than a separate one).
2. **Task 2: XDV-01 config-gated plausibility rating placement (tests)** - `da2c3dc` (test) — `tests/bounce-timeline.test.mjs` only.

No plan-metadata commit yet — will follow this SUMMARY/STATE update per the standard execute-plan protocol.

## Files Created/Modified

- `jspsych/src/experiment.js` - New `CONFIG.SCENARIO === SCENARIO_IDS.BOUNCE` sibling branch in `buildTimeline`: registry-driven trial generation, live `PhysicsTrialPlugin` node assembly, `createScenarioFeedbackTrial` wiring, and the config-gated XDV-01 rating node. Import list extended with `SCENARIO_IDS` (registry.js) and `createScenarioFeedbackTrial` (feedback-trial.js).
- `tests/bounce-timeline.test.mjs` - Hermetic (pure predicate, no jsPsych/browser globals beyond a `window` stub for `config.js`'s import-time read) tests locking the XDV-01 gating decision and the Bouncing block's config-read contract.
- `.planning/phases/09-bouncing/09-UAT-CHECKLIST.md` - Manual end-to-end verification steps for the deferred human-verify checkpoint.

## Decisions Made

- No `path_data` stub or guard was needed in `physics-trial.js` for Bouncing trial nodes. The plan's Task 1 explicitly asked this discrepancy (the plugin reads `trial.path_data.ax.length` for `totalFrames` at `trial()` top) to be resolved explicitly. Tracing every read site of `totalFrames` in `physics-trial.js` shows it is used ONLY inside the precomputed-mode branch (`if (triggeredFrame < totalFrames)`), which is unreachable once `delegate != null` (Bouncing's dispatch route, established in 09-04) — so `PhysicsTrialPlugin`'s existing `path_data` parameter default (`{ax:[],ay:[],bx:[],by:[]}`) is harmless and sufficient. No change to `physics-trial.js` (09-04's owned scope) was required.
- The XDV-01 rating node is built by calling `createConfidenceSlider(i)` and overriding only its `.stimulus` and `.data.trial_part` fields — reusing its min/max/step/labels/`on_finish` rescaling verbatim, per the plan's preference to avoid widening `createConfidenceSlider`'s signature.
- The Bouncing block is an `else if (CONFIG.SCENARIO === SCENARIO_IDS.BOUNCE)` branch, sibling to the existing disc-arena (`if (CONFIG.ARENA_MODE === 'disc')`) and rect-Michotte (final `else`) branches — not nested inside the rect branch's `testTrials` loop. This keeps the default `CONFIG.SCENARIO === 'michotte'` code path (the pre-existing `testTrials` loop) completely untouched: `git diff` shows only 2 lines deleted from the whole file (the two import-statement lines widened to add new named imports), everything else purely additive.

## Deviations from Plan

### Process Note (not a Rule 1-4 deviation — no bug, missing-critical, blocker, or architectural change)

**Task 2's `experiment.js` functional changes (XDV-01 gating logic) were committed as part of Task 1's commit (`61354bf`), not as a separate Task 2 commit.**

- **Why:** The plan's design notes describe the Bouncing block and the XDV-01 gating as one contiguous code region (the XDV `if` block sits immediately after the feedback-trial push, inside the same per-trial `forEach`). Writing and verifying them as a single coherent edit to `experiment.js` was more coherent than splitting one `forEach` body across two commits with an intermediate half-finished state.
- **What still holds:** Both tasks' own `<verify>`/`<done>` criteria are independently satisfiable and were independently checked (Task 1: `node --check`, no bare `'bounce'` literal, `scenario-regression`/`scenario-wiring` green; Task 2: `tests/bounce-timeline.test.mjs` green, full suite green, `CONFIG.XDV.enabled` default confirmed `false`). Task 2's own commit (`da2c3dc`) contains exactly its designated test file, nothing else.
- **Impact:** None on functional outcome — both tasks' done-criteria are met, fully tested, and documented above.

No Rule 1 (bug), Rule 2 (missing critical), Rule 3 (blocking), or Rule 4 (architectural) deviations occurred.

## Issues Encountered

None.

## User Setup Required

None - no external service configuration required.

## Next Phase Readiness

- Phase 9 (Bouncing) is now **feature-complete and fully automated-tested** (09-01 through 09-05, 5/5 plans). The only remaining item is the `checkpoint:human-verify` task from this plan, which is **DEFERRED-TO-HUMAN** per the project's no-browser-automation-by-default policy: `.planning/phases/09-bouncing/09-UAT-CHECKLIST.md` documents the exact manual steps (or, on explicit request, an automated browser check is available).
- Blocking status: **not blocking** further phase progression at the code level — every automatable success criterion in `09-05-PLAN.md`'s `<verification>` section is met (full suite green 301/301, `scenario-regression.test.mjs` green, no bare `'bounce'` literal). The UAT checkpoint is a subjective/visual confirmation step, not a code gap.
- Phase 10 (Projectile) can begin planning; per 09-02-SUMMARY.md, `scenario-arena.js`'s delegate pattern (`buildBounceEntities`/`renderBounceFrame`/`isClickInArena`) is designed for reuse there, and this plan's timeline-wiring pattern (sibling `CONFIG.SCENARIO === ...` branch, registry-driven generation, `createScenarioFeedbackTrial` reuse) is the template Phase 10's own timeline wiring should follow.

---
*Phase: 09-bouncing*
*Completed: 2026-07-16*
