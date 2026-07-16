---
phase: 09-bouncing
verified: 2026-07-16T02:42:24Z
status: passed
score: 5/5 ROADMAP success criteria verified (24/24 plan-level must-haves confirmed)
human_verification:
  - test: "Bouncing trial end-to-end browser playthrough (09-UAT-CHECKLIST.md)"
    expected: "Click-to-launch ball falls/bounces, occludes ~20 frames in, free-2D-click anywhere in arena registers prediction, bias-interpolated ghost feedback renders, optional XDV plausibility slider appears only when CONFIG.XDV.enabled=true, and rect Michotte / disc regression unaffected"
    why_human: "Canvas rendering correctness, click-hit-test feel, and animation/occlusion pacing are not verifiable via headless Node tests; this is a known, sanctioned deferral per the project no-browser-automation-by-default policy (same handling as Phase 5/6 manual UAT)"
---

# Phase 9: Bouncing Verification Report

**Phase Goal:** A researcher can run a Bouncing scenario end-to-end (registry -> sibling-stepper physics -> free-2D-click response -> widened schema -> bias-interpolated feedback) with both new theta knobs scientifically verified, not just visually plausible.
**Verified:** 2026-07-16T02:42:24Z
**Status:** passed
**Re-verification:** No -- initial verification

## Goal Achievement

### Observable Truths (ROADMAP Success Criteria)

| # | Truth | Status | Evidence |
|---|-------|--------|----------|
| 1 | scenarios/bounce.js produces paired G/V rollout from one parameterized function; theta=0 reproduces ground truth bit-for-bit | VERIFIED | bounce.js generate() calls simulateBounceTrial twice (neutralTheta/actualTheta), lines 296/317/323. tests/bounce-scenario.test.mjs "BNCE-01 headline" describe block asserts deepStrictEqual(G.frames, reference) against an independently-constructed unmodified rollout, plus a TEETH CHECK that a 1e-9 perturbation fails deepStrictEqual (proves the assertion has detection power) |
| 2 | utils/bounce-physics.js is a sibling stepper calling unmodified Engine.step() with wall restitution enabled (reject_wall_bounces=false for Bouncing only); trials log occluded-distance times bounces (0/1/2) | VERIFIED | stepBounceFrame calls Engine.step(entities, 0) unmodified then applyReflectionDeg. git diff from pre-phase-9 commit bc6d628 to HEAD scoped to jspsych/src/engine/ returns EMPTY (zero diff), confirmed bc6d628 is an ancestor of the first Phase 9 commit. registry.js: michotte.reject_wall_bounces=true, disc_launch.reject_wall_bounces=false, bounce.reject_wall_bounces=false. Every trial row carries occluded_distance and num_bounces/v_num_bounces (0/1/2, resample-controlled); tests assert num_bounces always in {0,1,2} and matches bounce_count_target |
| 3 | restitution_mult/gravity_mult alter trajectory via existing Boundary/PhysicsEntity constructor params -- zero engine/*.js diff | VERIFIED | simulateBounceTrial multiplies entityConfigBase.ball.restitution/realGravity and boundary.restitution by t.restitution_mult/t.gravity_mult at PhysicsEntity/Boundary construction time (bounce-physics.js:159-177) -- no engine-internal change. gravity_mult=0 vs =1 empirically diverge (Pitfall B test: notDeepStrictEqual(on.frames, off.frames), off stays exactly at startY). Engine zero-diff re-confirmed as in row 2 |
| 4 | reflection_deg implemented via an independently-derived, unit-tested wall-reflection function (rotated-normal v'=v-2(v.n)n, NOT egress line-of-centers); dedicated multi-angle/axis unit tests; theta=0 reproduces existing OnBounce output exactly | VERIFIED | bounce-physics.js implements reflect/rotate/applyReflectionDeg as rotate-the-NORMAL-then-reflect (module header derivation, involution-based, restitution cancels algebraically) -- structurally distinct from any egress/line-of-centers code. tests/bounce-physics.test.mjs covers: (a) theta=0 exact bit-for-bit vs real OnBounce.side/vert output across 48 cases (6 velocities x 2 flags x 4 restitutions), all strictEqual; (b) Pitfall-A dead-on-hit hand-check (vy=0 in -> nonzero vy out at theta=10deg, contrasted against a naive rotate-the-output-vector to prove it is NOT that); (c) 7-case multi-angle/multi-axis table verified against an independently re-implemented reference composition (refReflect/refRotate, not imported from the module under test) |
| 5 | A Bouncing trial completes end-to-end: scenario-arena.js free-2D-click scores the endpoint, createScenarioFeedbackTrial() renders feedback reusing PV/PA bias-interpolation + reward machinery; optional XDV-01 rating appears after feedback when enabled, off by default | VERIFIED | physics-trial.js nests "if (delegate != null)" one level inside the existing rect (arena_mode !== disc) branches at all 6 sites (build/render/hit-test/live-step/click-accept/launcher-radius). isClickInArena accepts any point in the full [0,1] engine box (not a bottom strip), reusing hitTestRect from coordinates.js. trueEndpointX/Y captured at bounceFrameCount >= trial.end_frame (never at occlusion onset). createScenarioFeedbackTrial (feedback-trial.js:711) resolves PV + bias*(PA-PV) with the same eager/lazy closure shape as createFeedbackTrial, converts engine to norm space, and returns a FeedbackTrialPlugin node so CONFIG.FEEDBACK.reward_target scoring/reward is reused unmodified. experiment.js wires CONFIG.SCENARIO === SCENARIO_IDS.BOUNCE branch -> physics trial -> createScenarioFeedbackTrial -> if (CONFIG.XDV.enabled) push xdvNode (default false); CONFIG.XDV.prompt_templates.bounce is a distinct plausibility prompt, not the causality wording. grep for a bare bounce literal in experiment.js returns nothing -- only SCENARIO_IDS.BOUNCE is used |

**Score:** 5/5 truths verified

### Required Artifacts

| Artifact | Expected | Status | Details |
|----------|----------|--------|---------|
| jspsych/src/utils/bounce-physics.js | reflect/rotate/applyReflectionDeg/stepBounceFrame/simulateBounceTrial, >=80 lines | VERIFIED | 201 lines, all 5 named exports present, Engine.step called unconditionally every frame, no stub patterns |
| tests/bounce-physics.test.mjs | reflection unit tests, theta=0 exactness, Pitfall-A, dynamic-gravity smoke test | VERIFIED | 323 lines; deepStrictEqual/strictEqual used throughout for exact-equality claims; all pass |
| jspsych/src/utils/scenario-arena.js | buildBounceEntities/renderBounceFrame/isClickInArena, >=50 lines | VERIFIED | 116 lines, all 3 exports present, catch_side forced null, reuses hitTestRect (not reinvented) |
| tests/scenario-arena.test.mjs | delegate build + hit-test unit tests | VERIFIED | present, part of 301/301 green suite |
| jspsych/src/scenarios/bounce.js | generate() + registry descriptor, >=90 lines | VERIFIED | 375 lines, exports bounce with arena:'rect', non-null delegate, reject_wall_bounces:false, thetaKeys |
| jspsych/src/scenarios/registry.js | bounce added to SCENARIOS + SCENARIO_IDS | VERIFIED | SCENARIOS = { michotte, disc_launch, bounce }, SCENARIO_IDS.BOUNCE = 'bounce' |
| jspsych/src/config.js | CONFIG.SCENARIOS.bounce + CONFIG.XDV blocks, additive | VERIFIED | Both blocks present, appended after the object literal (insertions-only), CONFIG.XDV.enabled: false |
| jspsych/src/plugins/physics-trial.js | scenario dispatch nested inside rect else-branch, calls stepBounceFrame | VERIFIED | delegate resolved once (line 324), consulted at 6 sites, all nested one level inside existing branches |
| jspsych/src/plugins/feedback-trial.js | createScenarioFeedbackTrial exported | VERIFIED | exported function present (line 711), reuses FeedbackTrialPlugin + PV/PA + reward_target |
| tests/bounce-feedback.test.mjs | bias-interpolation + reward_target unit tests | VERIFIED | covers bias 0/0.5/1, PA-missing collapse, reward_target pv/pa/displayed selection, lazy fallback |
| jspsych/src/experiment.js | bounce block wiring, config-gated XDV, getScenario used | VERIFIED | CONFIG.SCENARIO === SCENARIO_IDS.BOUNCE branch (line 723-807), getScenario(SCENARIO_IDS.BOUNCE).generate(...), XDV gated |
| tests/bounce-timeline.test.mjs | XDV-gating + scenario-block assembly assertions | VERIFIED | 12 tests covering default-off, enabled-on, prompt-template distinctness, SCENARIO_IDS usage |

### Key Link Verification

| From | To | Via | Status |
|------|----|----|--------|
| bounce-physics.js | engine/Engine.js | Engine.step(entities, 0) unmodified | WIRED |
| bounce-physics.js | engine/OnBounce.js | applyReflectionDeg re-invokes check_sticky_x/y | WIRED |
| scenario-arena.js | utils/coordinates.js | isClickInArena calls hitTestRect | WIRED |
| scenario-arena.js | engine/Boundary.js | buildBounceEntities constructs Boundary with catch_side:null | WIRED |
| scenarios/bounce.js | utils/bounce-physics.js | generate() calls simulateBounceTrial twice | WIRED |
| scenarios/registry.js | scenarios/bounce.js | import bounce added to SCENARIOS | WIRED |
| physics-trial.js | bounce-physics.js | stepBounceFrame per frame in Bouncing branch | WIRED |
| physics-trial.js | scenario-arena.js | delegate build/render/hit-test inside rect else-branch | WIRED |
| feedback-trial.js | CONFIG.FEEDBACK.reward_target | createScenarioFeedbackTrial returns a FeedbackTrialPlugin node, scoring dispatched inside the shared plugin | WIRED |
| experiment.js | scenarios/registry.js | getScenario('bounce').generate + scenario/scenario_theta on trial node | WIRED |
| experiment.js | createScenarioFeedbackTrial | feedback node pushed after each Bouncing physics trial | WIRED |
| experiment.js | createConfidenceSlider | XDV rating conditionally pushed when CONFIG.XDV.enabled | WIRED |

### Requirements Coverage

| Requirement | Status |
|-------------|--------|
| BNCE-01 (paired rollout, theta=0 exact) | SATISFIED |
| BNCE-02 (unmodified Engine.step, wall restitution) | SATISFIED |
| BNCE-03 (restitution_mult/gravity_mult via constructor params) | SATISFIED |
| BNCE-04 (reflection_deg, independently-derived rotated-normal reflection) | SATISFIED |
| BNCE-05 (occluded-distance x bounce-count logging) | SATISFIED |
| BNCE-06 (free-2D-click delegate) | SATISFIED |
| BNCE-07 (createScenarioFeedbackTrial PV/PA reuse) | SATISFIED |
| XDV-01 (config-gated plausibility rating, off by default) | SATISFIED |

Note: .planning/REQUIREMENTS.md's tracking table still shows these as "Pending" -- this is a bookkeeping artifact (updated at milestone/phase close), not a code gap; all 8 requirements are structurally and behaviorally satisfied per the evidence above.

### Anti-Patterns Found

None. Scanned all Phase-9-touched files (bounce.js, bounce-physics.js, scenario-arena.js, registry.js, config.js's bounce/XDV blocks, physics-trial.js, feedback-trial.js, experiment.js's bounce branch) for TODO/FIXME/placeholder/empty-return patterns -- zero hits. The only PLACEHOLDER-tagged config lines in config.js (occlusion_ms, go_cue_delay_ms) are pre-existing v1.0 Michotte tuning notes unrelated to Phase 9.

### Test Suite

node --test (bare, repo root): 301/301 pass, 0 fail, 0 skipped.
node --test tests/scenario-regression.test.mjs (byte-diff gate): 12/12 pass -- rect (81-trial Michotte) and disc (24-trial) paths remain byte-identical, including teeth check subtests proving the comparison would actually catch a divergence.
Engine zero-diff: git diff bc6d628 HEAD -- jspsych/src/engine/ returns empty output (bc6d628 = last commit before Phase 9's first code commit 63e5711, confirmed via git merge-base --is-ancestor).

### Human Verification Required

1. Bouncing trial end-to-end browser playthrough
   Test: Follow .planning/phases/09-bouncing/09-UAT-CHECKLIST.md -- set CONFIG.SCENARIO='bounce', CONFIG.ARENA_MODE not equal to 'disc', run locally, click-launch, observe occlusion/bounce, free-2D-click a prediction, observe feedback; repeat with CONFIG.XDV.enabled=true; then revert and re-confirm rect/disc regression.
   Expected: Matches the 10-step checklist in 09-UAT-CHECKLIST.md (single red ball, no catch-zone, free-click-anywhere response, bias-interpolated ghost feedback, XDV slider only when enabled, rect/disc unaffected).
   Why human: Canvas rendering correctness, click hit-test feel, and animation/occlusion pacing are not observable to headless Node tests. This is a known, sanctioned deferral per the project's standing no-browser-automation-by-default policy -- the same handling used for Phase 5/6's manual UAT. All automatable criteria pass; this does not block phase completion.

### Gaps Summary

None. All 5 ROADMAP success criteria are structurally and behaviorally verified against the actual codebase (not just SUMMARY claims): the theta=0 exact-equality property is proven at both the reflection level (applyReflectionDeg) and the generator level (bounce.generate's G rollout vs an independently-stepped reference), the rotated-normal reflection derivation is genuinely distinct from egress line-of-centers rotation and is multi-angle/axis unit-tested against an independent reference implementation, engine/*.js has zero diff across the entire phase span, the byte-diff regression gate for rect/disc remains green, reject_wall_bounces is correctly per-scenario (bounce=false, michotte=true, disc_launch=false), occlusion is frame-index-gated (never a live flag) end-to-end from generator through live plugin, XDV is off-by-default and additive, and experiment.js never spells the scenario name as a bare literal. The only outstanding item is the sanctioned manual browser UAT, which does not block passed status per project precedent.

---

Verified: 2026-07-16T02:42:24Z
Verifier: Claude (gsd-verifier)
