---
phase: 10-projectile
plan: 02
subsystem: physics-plugin
tags: [jspsych, physics, scenario-dispatch, feedback, timeline, xdv]

# Dependency graph
requires:
  - phase: 10-projectile
    plan: "01"
    provides: "projectile-physics.js's stepProjectileFrame(entities, theta, frameIndex, cutoffIndex) + simulateProjectileTrial; projectile.js's generate() paired-rollout generator and registry descriptor (delegate reused from Bouncing, cutoff_index===occlusion_onset_frame, 1-indexed frame contract)"
  - phase: 09-bouncing
    plan: "04"
    provides: "physics-trial.js's registry delegate-consumption pattern (build/render/hit-test/live-step/click-accept nested inside the rect else-branch) and feedback-trial.js's createScenarioFeedbackTrial (engine-space -> norm-space endpoint conversion)"
  - phase: 09-bouncing
    plan: "05"
    provides: "experiment.js's sibling-scenario-block timeline pattern (registry generate -> live PhysicsTrialPlugin nodes -> createScenarioFeedbackTrial -> optional XDV-01 rating) — the template this plan's Projectile block mirrors verbatim"
provides:
  - "physics-trial.js: registry-resolved stepFrame dispatch (generalizes the single hardcoded stepBounceFrame call into getScenario(trial.scenario).stepFrame, called with (entities, theta, bounceFrameCount+1, occlusion_onset_frame)) — Projectile is the second delegate/stepFrame consumer"
  - "bounce.js + projectile.js registry descriptors now carry a stepFrame field (stepBounceFrame / stepProjectileFrame respectively)"
  - "experiment.js: CONFIG.SCENARIO === SCENARIO_IDS.PROJECTILE sibling timeline branch (registry generate -> live node -> createScenarioFeedbackTrial -> optional XDV rating), additive alongside the existing Bouncing block and rect Michotte loop"
  - ".planning/phases/10-projectile/10-UAT-CHECKLIST.md — manual end-to-end verification addendum, deferred to human per the no-browser-automation policy"
affects: [phase-11-pendulum, phase-12-cross-scenario-analysis]

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "Registry stepFrame dispatch: resolve `const stepFrame = getScenario(trial.scenario).stepFrame;` once, adjacent to the existing `delegate` resolution, then call it with a uniform 4-arg signature (entities, theta, frameIndex, cutoffIndex) at the single live-step call site — steppers that don't need the extra args (stepBounceFrame) simply ignore them, so adding a second consumer required zero changes to the first consumer's behavior"
    - "Scenario-block-as-sibling-branch (Phase 10 confirms the Phase 9 pattern generalizes cleanly): CONFIG.SCENARIO === SCENARIO_IDS.PROJECTILE is a fourth top-level buildTimeline branch (disc-arena / bounce / projectile / rect-Michotte), never nested inside any other branch's loop"

key-files:
  created:
    - tests/projectile-timeline.test.mjs
    - .planning/phases/10-projectile/10-UAT-CHECKLIST.md
  modified:
    - jspsych/src/plugins/physics-trial.js
    - jspsych/src/scenarios/bounce.js
    - jspsych/src/scenarios/projectile.js
    - jspsych/src/experiment.js

key-decisions:
  - "stepFrame resolved once per trial (const stepFrame = getScenario(trial.scenario).stepFrame;), mirroring exactly how delegate is already resolved once — kept as a single call site inside the delegate!=null live-step branch rather than a per-scenario if/else ladder"
  - "frameIndex passed as bounceFrameCount+1 (NOT moving the existing bounceFrameCount++ statement) so the live loop's 1-indexing lines up exactly with the generator's f=1..maxFrames convention (10-01-SUMMARY.md's stated contract) — verified by a dedicated numeric-replay test, not just inspection"
  - "cutoffIndex passed as trial.occlusion_onset_frame (not a separate cutoff_index plugin parameter) — projectile.js's generator already guarantees cutoff_index===occlusion_onset_frame on every trial row (10-01's PROJ-05 contract), so no new plugin parameter was needed"
  - "The direct `import { stepBounceFrame } from '../utils/bounce-physics.js'` in physics-trial.js was removed (not just left dead) once nothing else in the file referenced it — keeps the registry the single source of truth for scenario-specific steppers, per the design notes' stated preference"
  - "Projectile's experiment.js block is placed as an `else if (CONFIG.SCENARIO === SCENARIO_IDS.PROJECTILE)` branch, sibling to (and physically after) the Bouncing block — not nested inside it — so neither block's existence affects the other's reachability or the default michotte path"

patterns-established:
  - "A registry-catalogued per-scenario function (stepFrame) can be added as a purely additive field to existing descriptors and consumed via a single resolve-once + uniform-call-signature pattern, with zero risk to scenarios that don't populate the new field (michotte/disc_launch never read it, since delegate stays null for both) — the template for any future per-frame scenario-specific hook Phase 11/12 might need"

# Metrics
duration: ~25min
completed: 2026-07-16
---

# Phase 10 Plan 02: Projectile Live Wiring + Timeline Summary

**Generalized physics-trial.js's single hardcoded `stepBounceFrame` call into a registry-resolved `stepFrame` dispatch (Bouncing behavior proven byte-identical via full regression), then wired Projectile end-to-end into experiment.js as an additive sibling of the Bouncing timeline block — registry-generated trial -> live `PhysicsTrialPlugin` node -> reused `createScenarioFeedbackTrial` -> optional XDV rating.**

## Performance

- **Duration:** ~25 min
- **Started:** 2026-07-16 (approx)
- **Completed:** 2026-07-16
- **Tasks:** 2
- **Files modified:** 6 (4 modified, 2 created)

## Accomplishments

- `physics-trial.js` resolves `const stepFrame = getScenario(trial.scenario).stepFrame;` once, adjacent to the existing `const delegate = getScenario(trial.scenario).delegate;`, and the live-step branch now calls `stepFrame(liveEntities, trial.scenario_theta ?? {}, bounceFrameCount + 1, trial.occlusion_onset_frame)` instead of a hardcoded `stepBounceFrame(...)` call. The direct `stepBounceFrame` import was removed (registry is now the single source of truth for the stepper).
- `bounce.js` and `projectile.js` both gained a `stepFrame` field on their exported descriptor (`stepBounceFrame` / `stepProjectileFrame` respectively, imported by reference) — Projectile is the second scenario to populate a registry field originally introduced for Bouncing (following the same pattern as the shared `delegate`).
- `frameIndex = bounceFrameCount + 1` (1-indexed) and `cutoffIndex = trial.occlusion_onset_frame` — proven, via a dedicated numeric-replay test that drives the exact live-loop call-site shape, to align exactly with `projectile.generate()`'s `f = 1..maxFrames` frame numbering and its `cutoff_index === occlusion_onset_frame` contract from 10-01. `stepBounceFrame(entities, theta)` ignores the extra two positional args entirely — proven by driving Bouncing's registry-resolved `stepFrame` through the same 4-arg call site with two different `cutoffIndex` values and asserting byte-identical output.
- All Bouncing regression suites (`bounce-physics`, `bounce-scenario`, `bounce-feedback`, `bounce-timeline`) stay green after the generalization — 108/108 assertions, zero behavior change.
- `experiment.js` gained a new `CONFIG.SCENARIO === SCENARIO_IDS.PROJECTILE` sibling branch in `buildTimeline`, structurally identical to the existing Bouncing block: generates trials via `getScenario(SCENARIO_IDS.PROJECTILE).generate(...)`, pushes a live `PhysicsTrialPlugin` node per trial (`scenario_theta: {gravity_mult, drag_mult, drift_accel}`, `entity_config`, `occlusion_onset_frame`, `end_frame` verbatim from the generator), then `createScenarioFeedbackTrial(...)` (REUSED completely unchanged — projectile's `pv_endpoint`/`pa_endpoint` are engine-space `{x,y}` exactly like bounce's, so the existing engine->norm conversion applies without modification) when feedback is enabled, then an optional config-gated XDV-01 plausibility rating node cloned from `createConfidenceSlider(i)` with the projectile-specific prompt template.
- Zero bare `'projectile'` string literals in `experiment.js` — `SCENARIO_IDS.PROJECTILE` used exclusively (verified via `grep -rn "'projectile'" jspsych/src/experiment.js`, empty result).
- `tests/projectile-timeline.test.mjs` (18 assertions): registry `stepFrame` catalogue check (both `bounce`/`projectile` descriptors, plus confirming michotte/disc_launch's `delegate:null` means their `stepFrame` is never read); the live-loop 1-indexing numeric replay (divergence-at-cutoff proof for two distinct `cutoffIndex` values, registry-vs-direct-import identity, Bouncing's stepper ignoring the extra args across two different `cutoffIndex` values); and the XDV-01 gating + config-contract lock mirroring `bounce-timeline.test.mjs` (enabled=false -> no node, enabled=true -> node with the projectile-specific plausibility prompt distinct from both bounce's and the causality wording).
- `scenario-arena.js` confirmed reused UNCHANGED — `git diff --stat jspsych/src/utils/scenario-arena.js` is empty. `jspsych/src/engine/*.js` confirmed zero diff.
- Full suite green: **354/354** (336 baseline + 18 new). `tests/scenario-regression.test.mjs` (12/12) and `tests/scenario-wiring.test.mjs` (9/9) both green and unaffected — proves the new branch and the stepFrame generalization are genuinely additive/non-regressive.
- `.planning/phases/10-projectile/10-UAT-CHECKLIST.md` authored, extending `09-UAT-CHECKLIST.md`'s structure: config values to set (including non-neutral `gravity_mult`/`drag_mult`/`drift_accel` levels needed to actually observe the manipulations, since the shipped defaults are inert single-element arrays), local-serve command, per-step visual/interactive checks (horizontal launch, occlusion spanning the fall, ball caught at the ground plane, free-2D-click landing prediction, feedback ghost at landing-x, optional plausibility rating), and a rect/disc/bounce regression re-check (the bounce re-check specifically exercises the `stepFrame` generalization's byte-identity claim in a real browser). Marked DEFERRED-TO-HUMAN.

## Task Commits

Each task was committed atomically:

1. **Task 1: registry stepFrame dispatch in physics-trial.js (+ stepFrame on bounce/projectile descriptors)** - `74d36bd` (feat)
2. **Task 2a: experiment.js projectile timeline branch + XDV** - `025a0c2` (feat)
3. **Task 2b: projectile UAT checklist addendum** - `a62a017` (docs)

_Note: Task 2's `tests/projectile-timeline.test.mjs` additions (the XDV-01 gating + config-contract describe blocks) were authored and committed as part of Task 1's commit (`74d36bd`) rather than a separate Task 2 commit — the test file was written as one complete file in a single pass, covering both tasks' test surface up front. This mirrors 09-05-SUMMARY.md's documented process note (functional/test content landing in an earlier commit than its designated task). Both tasks' own `<verify>`/`<done>` criteria were independently checked regardless: Task 1's verify command list (Bouncing regression suites, `node --check`, scenario-regression/wiring, scenario-arena/engine zero-diff) was run and confirmed green before that commit; Task 2's verify command list (`node --test tests/projectile-timeline.test.mjs`, full suite, no bare literal grep, scenario-regression/wiring, `node --check experiment.js`) was run and confirmed green before its own commit. No functional code (only tests) was affected by this ordering._

**Plan metadata:** (this commit, pending)

## Files Created/Modified

- `jspsych/src/plugins/physics-trial.js` - Registry-resolved `stepFrame` dispatch replacing the hardcoded `stepBounceFrame` call; direct `stepBounceFrame` import removed
- `jspsych/src/scenarios/bounce.js` - `stepFrame: stepBounceFrame` added to the `bounce` descriptor (additive)
- `jspsych/src/scenarios/projectile.js` - `stepFrame: stepProjectileFrame` added to the `projectile` descriptor (additive)
- `jspsych/src/experiment.js` - New `CONFIG.SCENARIO === SCENARIO_IDS.PROJECTILE` sibling branch in `buildTimeline`: registry-driven trial generation, live `PhysicsTrialPlugin` node assembly, `createScenarioFeedbackTrial` wiring, config-gated XDV-01 rating node
- `tests/projectile-timeline.test.mjs` - 18 assertions: registry `stepFrame` catalogue, live-loop 1-indexing numeric replay, XDV-01 gating + config-contract lock
- `.planning/phases/10-projectile/10-UAT-CHECKLIST.md` - Manual end-to-end verification steps for the deferred human-verify checkpoint

## Decisions Made

See `key-decisions` in frontmatter above. The most consequential: `frameIndex = bounceFrameCount + 1` was verified (not just asserted by inspection) against the generator's own `f = 1..maxFrames` numbering via a dedicated numeric-replay test that drives the actual live-loop call-site shape — this closes the exact open item 10-01-SUMMARY.md's "Next Phase Readiness" flagged ("10-02's live loop must pass a consistent 1-indexed value").

## Deviations from Plan

None - plan executed exactly as written. Both tasks' `<done>` criteria were met on the first implementation attempt; the design_notes' exact `stepFrame` resolution point, call signature, and `frameIndex`/`cutoffIndex` semantics were followed literally. (See the Task Commits section above for a process note on test-file commit ordering — not a Rule 1-4 deviation, no functional code affected.)

## Issues Encountered

None.

## User Setup Required

None - no external service configuration required.

## Next Phase Readiness

- Phase 10 (Projectile / Falling) is now **feature-complete and fully automated-tested** (10-01 and 10-02, 2/2 plans). The only remaining item is the manual end-to-end UAT pass, which is **DEFERRED-TO-HUMAN** per the project's no-browser-automation-by-default policy: `.planning/phases/10-projectile/10-UAT-CHECKLIST.md` documents the exact manual steps (or, on explicit request, an automated browser check is available). A similar UAT pass for Phase 9 (`09-UAT-CHECKLIST.md`) also remains outstanding — neither is blocking further phase progression at the code level.
- Blocking status: **not blocking** further phase progression at the code level — every automatable success criterion in `10-02-PLAN.md`'s `<verification>` section is met (full suite green 354/354, `scenario-regression.test.mjs`/`scenario-wiring.test.mjs` green, `scenario-arena.js`/`engine/*.js` zero diff, no bare `'projectile'` literal).
- Phase 11 (Pendulum) can begin planning. Per the plan's own output guidance: Pendulum uses the analytic `path_data` replay branch (precomputed-mode trajectory data), NOT the `stepFrame` live-loop dispatch this plan generalized — so Phase 11's live-wiring work (if any) will need its own investigation into whether `stepFrame`'s pattern is reusable there or whether Pendulum's analytic nature makes it structurally different from Bouncing/Projectile's live-physics-stepper family. The registry's `stepFrame` field itself is now proven to generalize cleanly across two consumers with zero risk to non-consumers (michotte/disc_launch never read it).
- `jspsych/src/utils/scenario-arena.js` remains reused UNCHANGED across three scenarios now (Bouncing, Projectile in this phase) — confirmed zero diff at the end of both phases.

---
*Phase: 10-projectile*
*Completed: 2026-07-16*
