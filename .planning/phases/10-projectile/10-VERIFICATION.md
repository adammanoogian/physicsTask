---
phase: 10-projectile
verified: 2026-07-16T04:07:49Z
status: passed
score: 13/13 must-haves verified
human_verification:
  - test: "Serve jspsych locally, set CONFIG.SCENARIO = SCENARIO_IDS.PROJECTILE, run a full trial"
    expected: "Ball launches horizontally near top, falls under gravity, occlusion hides it spanning the release/fall segment, ball is caught at the ground plane, free-2D-click landing prediction feels responsive, feedback ghost renders at landing-x, optional plausibility rating (XDV) appears when enabled"
    why_human: "Canvas rendering, click hit-testing feel, occlusion timing/animation smoothness, and ball-caught-at-ground-plane feel cannot be verified by static analysis or headless tests"
  - test: "Regression re-check of rect Michotte / disc / bounce scenarios in the same browser session"
    expected: "All three prior scenarios still play correctly, unaffected by the stepFrame dispatch generalization"
    why_human: "Same reasoning: visual/interactive confirmation, not structural"
---

# Phase 10: Projectile / Falling Verification Report

**Phase Goal:** A researcher can run a Projectile scenario whose occlusion-gated drift manipulation is provably tied to each trial's own occlusion window, never a live physics flag.
**Verified:** 2026-07-16T04:07:49Z
**Status:** passed
**Re-verification:** No -- initial verification

## Goal Achievement

### Observable Truths

| # | Truth | Status | Evidence |
|---|---|---|---|
| 1 | simulateProjectileTrial produces paired G/V rollout from ONE parameterized function; theta=0 reproduces G bit-for-bit | VERIFIED | projectile-physics.js single function with theta defaults; tests/projectile-physics.test.mjs lines 105-117 deepStrictEqual + 1e-9 teeth-check; tests/projectile-scenario.test.mjs lines 98,104-105,108-114 mirrors at scenario level |
| 2 | drift_accel applied ONLY when frameIndex >= cutoffIndex against trial's own cutoff_index; stepper never reads a live occlusion flag | VERIFIED | stepProjectileFrame (projectile-physics.js:84-90): activeDrift = frameIndex >= cutoffIndex ? theta.drift_accel : 0 -- pure frame-index comparison, no occlusion-state read (grep for occlud in the file returns only a header-comment discipline note, zero code reads). Headline test tests/projectile-physics.test.mjs:131-142 varies cutoffIndex (C1=8, C2=15) and asserts first-divergence frame equals each value exactly |
| 3 | drift applies to VIOLATION rollout only -- G never diverges from a no-drift rollout for any cutoffIndex | VERIFIED | tests/projectile-physics.test.mjs:166-178 sweeps cutoffIndex in [0,12,1000] with drift_accel=0, all deepStrictEqual to reference |
| 4 | gravity_mult independently and verifiably alters fall trajectory | VERIFIED | tests/projectile-physics.test.mjs:184-193 gravity_mult 1 vs 2, y-divergence >1e-6 asserted |
| 5 | drag_mult independently and verifiably alters fall trajectory | VERIFIED | tests/projectile-physics.test.mjs:200-209 drag_mult 1 vs 4, y-divergence >1e-6 asserted |
| 6 | Ground-plane landing-x endpoint produced via Boundary catch_side='down' | VERIFIED | tests/projectile-physics.test.mjs:216-222 asserts sawCatch===true, finite landingFrame, final.x as landing-x; projectile.js generator throws loudly if G never catches (simulate-then-derive) |
| 7 | Projectile registered in registry.js (SCENARIOS + SCENARIO_IDS.PROJECTILE), scenario-arena.js delegate reused verbatim | VERIFIED | registry.js:35,38,47; projectile.js:44,256 imports buildBounceEntities/renderBounceFrame/isClickInArena unchanged from scenario-arena.js; git diff --stat of scenario-arena.js across the phase is empty |
| 8 | CONFIG.SCENARIOS.projectile + CONFIG.XDV.prompt_templates.projectile land additively | VERIFIED | git diff 8dd9f3e HEAD -- jspsych/src/config.js shows insertions-only (two + blocks, zero - lines) |
| 9 | A Projectile trial completes end-to-end: registry trial -> live PhysicsTrialPlugin node -> createScenarioFeedbackTrial -> optional XDV | VERIFIED | experiment.js:808-891 PROJECTILE branch mirrors the BOUNCE branch structurally: generate -> live node (854-868) -> createScenarioFeedbackTrial (872-877) -> XDV node (888-891, uses SCENARIO_IDS.PROJECTILE prompt) |
| 10 | Live loop's stepper resolved from registry (stepFrame) with correct 1-indexed frameIndex + cutoffIndex; Bouncing branch byte-identical | VERIFIED | physics-trial.js:329 const stepFrame = getScenario(trial.scenario).stepFrame; call at line 943 stepFrame(liveEntities, trial.scenario_theta ?? {}, bounceFrameCount + 1, trial.occlusion_onset_frame) -- matches the 1-indexed contract documented in projectile-physics.js:28-32. stepBounceFrame(entities, theta) ignores extra args (2-arg signature) so Bouncing is unaffected; confirmed by all bounce-*.test.mjs green |
| 11 | Occlusion window spans release/fall segment; ball hidden at occlusion_onset_frame, physics steps invisibly through end_frame; drift onset coincides with occlusion onset | VERIFIED | physics-trial.js:939-963 phase machine steps every frame through OCCLUDED, hides ball, captures true endpoint at end_frame; projectile.js:163 cutoff_index = occlusionOnsetFrame (drift onset === occlusion onset by construction) |
| 12 | Default CONFIG.SCENARIO (michotte) and disc/bounce timelines byte-identical; PROJECTILE branch additive-only | VERIFIED | tests/scenario-regression.test.mjs and tests/scenario-wiring.test.mjs both green in full suite run; PROJECTILE branch is an else if sibling (experiment.js:808), reached only when explicitly selected |
| 13 | Full test suite green; engine/*.js and scenario-arena.js zero diff across the phase | VERIFIED | node --test -> 354/354 pass, 0 fail; git diff --stat 8dd9f3e HEAD -- jspsych/src/engine/ empty; git diff --stat 8dd9f3e HEAD -- jspsych/src/utils/scenario-arena.js empty |

**Score:** 13/13 truths verified

### Required Artifacts

| Artifact | Expected | Status | Details |
|---|---|---|---|
| jspsych/src/utils/projectile-physics.js | stepProjectileFrame + simulateProjectileTrial | VERIFIED | 164 lines, both exports present, substantive implementation, no stub patterns, imported and used by projectile.js |
| jspsych/src/scenarios/projectile.js | generate() + projectile descriptor | VERIFIED | 271 lines, generate() + projectile export with generate/arena/delegate/stepFrame/thetaKeys/neutralTheta/reject_wall_bounces, imported by registry.js and experiment.js |
| jspsych/src/scenarios/registry.js | projectile added to SCENARIOS + SCENARIO_IDS.PROJECTILE | VERIFIED | Lines 35, 38, 47 |
| jspsych/src/config.js | CONFIG.SCENARIOS.projectile + CONFIG.XDV.prompt_templates.projectile | VERIFIED | Additive block confirmed by git diff, insertions-only |
| jspsych/src/plugins/physics-trial.js | registry-resolved stepFrame dispatch | VERIFIED | Line 329 resolution, line 943 call site with correct args |
| jspsych/src/experiment.js | SCENARIO_IDS.PROJECTILE timeline branch | VERIFIED | Lines 808-891, mirrors BOUNCE branch structure |
| .planning/phases/10-projectile/10-UAT-CHECKLIST.md | manual end-to-end verification addendum | VERIFIED (exists, sanctioned deferral) | Present, clearly marked DEFERRED-TO-HUMAN, mirrors 09-UAT-CHECKLIST.md pattern, offers manual vs automated-browser choice |

### Key Link Verification

| From | To | Via | Status | Details |
|---|---|---|---|---|
| projectile-physics.js | engine/Engine.js | Engine.step(entities, 0) called unmodified | WIRED | Line 88; engine/*.js zero diff confirms no engine-side changes were needed |
| scenarios/projectile.js | utils/projectile-physics.js | simulateProjectileTrial called twice per trial (neutralTheta -> G, actualTheta -> V) | WIRED | Lines 196, 213, 219 |
| scenarios/projectile.js | utils/scenario-arena.js | delegate reuses buildBounceEntities/renderBounceFrame/isClickInArena unchanged | WIRED | Line 44 import, line 256 descriptor; zero diff to scenario-arena.js |
| plugins/physics-trial.js | scenarios/registry.js | stepFrame = getScenario(trial.scenario).stepFrame then called with (entities, theta, frameIndex, cutoffIndex) | WIRED | Lines 329, 943 |
| experiment.js | scenarios/projectile.js | getScenario(SCENARIO_IDS.PROJECTILE).generate(...) drives the timeline block | WIRED | Line 824 |
| experiment.js | plugins/feedback-trial.js | createScenarioFeedbackTrial reused unchanged with {pv_endpoint, pa_endpoint} | WIRED | Lines 872-877 |

### Requirements Coverage

| Requirement | Status | Blocking Issue |
|---|---|---|
| PROJ-01 (paired rollout, theta=0 bit-exact) | SATISFIED | None |
| PROJ-02 (occlusion-gated drift, frame-index condition, no live flag) | SATISFIED | None |
| PROJ-03 (gravity_mult + drag independent knobs) | SATISFIED | None |
| PROJ-04 (ground-plane landing-x via catch_side, scenario-arena.js reused) | SATISFIED | None (structural completion confirmed; visual confirmation deferred to human UAT) |
| PROJ-05 (occlusion window spans release/fall segment, drift onset coincides with occlusion onset) | SATISFIED | None (structural completion confirmed; visual timing feel deferred to human UAT) |

Note: REQUIREMENTS.md still shows these as "Pending" in its own tracking table -- that is a documentation-status field, not evidence of an implementation gap; the structural/automated evidence above satisfies each requirement's testable claims.

### Anti-Patterns Found

None. Scanned projectile-physics.js, projectile.js, the physics-trial.js/experiment.js diffs, and registry.js/config.js diffs for TODO/FIXME/placeholder/stub patterns, empty returns, and console-log-only handlers -- none found. All exports are substantive and wired.

### Human Verification Required

1. End-to-end Projectile trial playback -- serve locally, set CONFIG.SCENARIO = SCENARIO_IDS.PROJECTILE, confirm horizontal launch, gravity fall, occlusion spanning the release/fall segment, ball-caught-at-ground feel, free-2D-click landing prediction, feedback ghost, optional XDV rating. Cannot verify canvas rendering/interaction feel programmatically. Deferred via 10-UAT-CHECKLIST.md (sanctioned, offers manual vs automated-browser choice, no default browser automation per project policy).
2. Regression re-check of Michotte/disc/bounce in the same session -- confirm the stepFrame dispatch generalization did not visually regress prior scenarios. Same reasoning as above.

### Gaps Summary

No gaps found. All 13 derived observable truths are backed by existing, substantive, wired code and green automated tests (354/354, including the drift-onset-moves-with-cutoff headline test with two distinct cutoffIndex values, the theta=0 deepStrictEqual + teeth-check tests, independent gravity_mult/drag_mult trajectory tests, and the ground-plane catch_side='down' landing-x test). engine/*.js and scenario-arena.js are byte-identical across the phase (git diff --stat empty against the pre-phase commit 8dd9f3e). config.js diff is insertions-only. Bouncing's full test suite (physics/scenario/feedback/timeline) remains green, confirming the stepFrame dispatch generalization did not regress Phase 9. The only remaining item is the sanctioned manual/browser UAT, which is explicitly deferred by project policy and does not block phase completion.

---

*Verified: 2026-07-16T04:07:49Z*
*Verifier: Claude (gsd-verifier)*
