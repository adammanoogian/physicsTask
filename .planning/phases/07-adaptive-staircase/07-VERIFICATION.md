---
phase: 07-adaptive-staircase
verified: 2026-07-14T00:19:51Z
status: passed
score: 8/8 non-negotiables verified
---

# Phase 7: Adaptive Susceptibility Measurement (Staircase-PSE) Verification Report

**Phase Goal:** Deliver reusable, config-driven machinery that measures, per participant and
per condition, where a person's predicted disc exit sits between the physics-aligned (PA) and
physics-violating (PV) exit angles -- the susceptibility index = the PSE of a binary
reference-discrimination judgment -- with discrete discrimination as the primary response mode
and continuous estimation as an optional separate block. Discrimination and estimation are
NEVER same-trial. Heavy fitting (cumulative-Gaussian MLE PSE, DDM, meta-d prime) is OFFLINE;
runtime only advances the staircase.

**Verified:** 2026-07-14
**Status:** passed
**Re-verification:** No -- initial verification

## Goal Achievement

### Non-Negotiables Checklist
| # | Non-negotiable | Status | Evidence |
|---|---|---|---|
| 1 | Config-driven toolbox (no hardcoded stimulus set/block order/trial count/condition list/procedure/reference schedule) | VERIFIED | `jspsych/src/config.js:311-326` CONFIG.STAIRCASE block exposes method, rule, start_offset_deg, step_deg, step_halving_after, min_step_deg, max_reversals, pse_reversals, constant_offsets_deg, hybrid_switch_reversals, condition_axes, response_keys, interleave, seed. CONFIG.DISC.blocks/reference/occlusion_trigger/visible_post_collision_frames_levels (config.js:270-302). condition_axes is a generic string-array (config.js:322) and staircase-bank.js:102-104 cellKey() builds keys generically over it -- no hardcoded {egress,N} pair anywhere in staircase-bank.js, experiment.js, or physics-trial.js (grep confirms zero hardcoded axis pairs). |
| 2 | Strictly additive and config-gated (response_mode='estimation' + blocks=null reproduce existing continuous path; rect untouched) | VERIFIED | git show fd76cf4 -- jspsych/src/config.js shows zero deleted/modified lines (pure appends) for the entire CONFIG.STAIRCASE+CONFIG.DISC addition commit. experiment.js:527 discBlocks = CONFIG.DISC.blocks ?? [{ mode: CONFIG.DISC.response_mode, trials: CONFIG.DISC.num_trials, feedback: CONFIG.FEEDBACK.enabled }] -- the null-default single-block path regenerates trials with seed CONFIG.DISC.seed + 0 === CONFIG.DISC.seed (byte-for-byte old discTrials). tests/config-staircase.test.mjs locks all defaults (response_mode='estimation', blocks=null, occlusion_trigger='time', visible_post_collision_frames_levels.length===1). Rect path (arena_mode==='rect') untouched -- no Phase 7 diffs touch the rect branch of physics-trial.js or experiment.js's else block. |
| 3 | Discrete primary, estimation a SEPARATE block, never same-trial | VERIFIED | config.js:274-278 documents blocks as {mode:'estimation'|'discrimination', trials, feedback} -- "Blocks never mix modes within a single trial (LOCKED)". experiment.js:544/643-645 -- buildDiscBlock branches per-block on blockConfig.mode, discrimination and estimation timelines built in fully separate code paths. Feedback node gated off for discrimination (experiment.js:635-638, "NO feedback node for discrimination (Pitfall 5)"). Keyboard 2AFC (onDiscKeydown, physics-trial.js:653-665) is the discrimination response; rim-click path is explicitly gated trial.response_mode !== 'discrimination' (physics-trial.js:954-956) so a stray click during discrimination cannot end the trial via the estimation path. |
| 4 | Runtime does only the staircase update (no MLE/DDM/meta-d prime in JS) | VERIFIED | grep -rniE for cumulative-gaussian/MLE/DDM/meta-d/optimizer/nelder-mead/fmin across jspsych/src/ returns only comments stating these fits are OFFLINE (staircase.js:18,82, staircase-bank.js:38-39, physics-trial.js:562,567) -- no fitting code exists. Discrimination row (physics-trial.js:574-593) logs response_side (choice), choice_rt, reference_angle, reference_jitter, correct (vs known displayed PV), staircase_id/condition_cell/staircase_step/reversal_count/staircase_converged/staircase_method/staircase_seed/staircase_source/pse_bracket_deg, visible_post_collision_frames, occlusion_onset_frame, block_index. Confidence is captured via the separate slider trial (createConfidenceSlider, physics-trial.js:1018+), joined by (block_index, task_trial) -- documented in DISC_DATA_SCHEMA.md:117-176. |
| 5 | Single-draw phi (checker B3) | VERIFIED | staircase-bank.js:242-277 currentPhi(trial) is memoized via WeakMap keyed by trial-object identity (memo.has(trial) / memo.set(trial, result)) -- repeat calls for the same object return the cached {phi, jitterDeg, ...} with zero additional rng draws. experiment.js:626-627 both reference_angle: () => bank.currentPhi(dt).phi and staircase_meta: () => bank.currentPhi(dt) route through the SAME memoized call for the SAME dt object. Own rng: staircase-bank.js:178 rng = makeSeededRng(resolvedSeed) where resolvedSeed comes from options.seed (bound to CONFIG.STAIRCASE.seed at experiment.js:563), never CONFIG.DISC.seed. tests/config-staircase.test.mjs:78-80 asserts CONFIG.STAIRCASE.seed !== CONFIG.DISC.seed. tests/staircase-bank.test.mjs:121-148 ("currentPhi single-draw memoization (checker B3)") directly tests the no-extra-entropy contract. |
| 6 | Reference marker (short inward radial tick) | VERIFIED | disc-arena.js:154-169 referenceTickEndpoints() builds outerNorm/innerNorm in norm (y-up) space first (center.x + arena_radius*cos(phi) / center.x + (arena_radius - tickLen)*cos(phi)), THEN calls normToPixel once per endpoint -- mirroring physics-trial.js's rim-point convention. renderReferenceTick() (disc-arena.js:189-200) draws only the outer-to-inner segment (a short inward tick, never a chord/full diameter, never an arc). tests/disc-arena-reference.test.mjs:128 contains the mandated phi=0 cross-check test against normToPixel(center.x + arena_radius, center.y, cw, ch). Drawn only at the go-cue: physics-trial.js:409 if (trial.response_mode === 'discrimination' && phase === PHASE.PREDICTING && rimGo). |
| 7 | N (post-collision frames) -- frame-counted trigger distinct from wall-clock occlusion_ms | VERIFIED | config.js:291-302: occlusion_trigger ('time' default / 'post_collision_frames' opt-in) and visible_post_collision_frames_levels (single-element [10] default). disc-trial-generator.js:245-252 appends nextVisibleFrames = makeCycle(nVisLevels) AFTER every existing rng draw (rng-neutral for single-element default) and emits visible_post_collision_frames per trial (disc-trial-generator.js:418). physics-trial.js:254 declares framesSinceCollision counter, incremented only when response_mode==='discrimination' && occlusion_trigger==='post_collision_frames' post-collision (physics-trial.js:721-729), and the occlusion transition trigger is separately gated on the same condition (physics-trial.js:750-760) -- distinct from the existing wall-clock occlusion_ms transition, which remains the 'time' default. tests/disc-trial-generator.test.mjs:437-500 ("visible_post_collision_frames (N) shuffled-cycle level") asserts byte-for-byte identical pre-existing fields with the single-element default. |
| 8 | Tests green | VERIFIED | node --test tests/staircase.test.mjs tests/staircase-bank.test.mjs tests/config-staircase.test.mjs tests/disc-trial-generator.test.mjs tests/disc-arena-reference.test.mjs -- 77/77 pass, 0 fail. Full regression (node --test on all 10 tests/*.test.mjs files) -- 137/137 pass, 0 fail. node --check on all 7 modified/created source files (staircase.js, staircase-bank.js, config.js, disc-trial-generator.js, disc-arena.js, physics-trial.js, experiment.js) -- all OK. |

### Required Artifacts

| Artifact | Expected | Status | Details |
|---|---|---|---|
| jspsych/src/utils/staircase.js | Pure 1-up/1-down reducer + PSE bracket + susceptibility | VERIFIED | 140 lines; exports initStaircase, stepStaircase, pseBracket, susceptibility, isConverged; imports only angular.js; no CONFIG/DOM/jsPsych globals; no mutation (spread-based reducer). |
| jspsych/src/utils/staircase-bank.js | Per-condition-cell registry, seeded interleave, method selection, midpoint-phi resolution | VERIFIED | 361 lines; exports makeStaircaseBank; imports staircase.js, angular.js, bias-sampler.js only; own makeSeededRng stream; generic cellKey; hybrid switch, coverage warning, single-draw memo all present. |
| jspsych/src/config.js | CONFIG.STAIRCASE + CONFIG.DISC additive surface | VERIFIED | Additive-only commit (fd76cf4, zero deletions); all Phase 7 knobs present. |
| jspsych/src/utils/disc-trial-generator.js | N shuffled-cycle level, appended after existing draws | VERIFIED | visible_post_collision_frames_levels cycle appended last; per-trial field emitted; determinism test passes. |
| jspsych/src/plugins/disc-arena.js | renderReferenceTick/referenceTickEndpoints, norm-space-first geometry | VERIFIED | Both exported; norm-space-then-normToPixel pattern confirmed; new exports, not called by renderDisc. |
| jspsych/src/plugins/physics-trial.js | Discrimination branch: N-frame occlusion, tick render, keyboard 2AFC, data schema | VERIFIED | All gates present and scoped to response_mode==='discrimination'; listener attach/detach paired; rim-click carve-out fix present. |
| jspsych/src/experiment.js | Config-driven per-block loop, staircase-bank wiring, preview-only example trial | VERIFIED | discBlocks, buildDiscBlock, previewTrial, per-block resolveRuntimeBias, dead top-level discTrials/discRuntimeBias confirmed removed (grep: no matches). |
| jspsych/DISC_DATA_SCHEMA.md | Discrimination row schema + join-key documentation | VERIFIED | Documents response_mode, response_side, reference_angle, reference_jitter, correct, staircase_*, block_index, and the (block_index, task_trial) join key. |
| Test files (5 new/extended) | RED-then-GREEN coverage of all must-haves | VERIFIED | tests/staircase.test.mjs, tests/staircase-bank.test.mjs, tests/config-staircase.test.mjs, tests/disc-trial-generator.test.mjs, tests/disc-arena-reference.test.mjs -- 77 tests, all passing. |

### Key Link Verification

| From | To | Via | Status | Details |
|---|---|---|---|---|
| tests/staircase.test.mjs | staircase.js | ESM import | WIRED | Confirmed via node --test pass. |
| staircase.js | angular.js | wrapAngle | WIRED | staircase.js:21 import wrapAngle from angular.js. |
| staircase-bank.js | staircase.js | initStaircase/stepStaircase/pseBracket | WIRED | staircase-bank.js:46. |
| staircase-bank.js | angular.js | wrapAngle/angleLerp | WIRED | staircase-bank.js:47. |
| staircase-bank.js | bias-sampler.js | makeSeededRng own stream | WIRED | staircase-bank.js:48,178. |
| experiment.js | staircase-bank.js | makeStaircaseBank import + per-block instance | WIRED | experiment.js:44,550. |
| experiment.js | reference_angle/staircase_meta dynamic params | bank.currentPhi(dt) | WIRED | experiment.js:626-627, single memoized draw. |
| experiment.js | bank.update | on_finish hook | WIRED | experiment.js:632 on_finish: (data) => { bank.update(dt, data.response_side); }. |
| disc-arena.js | coordinates.js | normToPixel | WIRED | disc-arena.js:166-167. |
| physics-trial.js | disc-arena.js | renderReferenceTick import + go-cue call | WIRED | physics-trial.js:409-411. |
| physics-trial.js | CONFIG.STAIRCASE.response_keys | keydown handler | WIRED | physics-trial.js:655. |

### Anti-Patterns Found

None. No TODO/FIXME/placeholder/stub patterns found in the 7 modified/created Phase 7 source files. No empty handlers, no return-null-as-implementation stubs, no console.log-only implementations.

### Requirements Coverage

No REQUIREMENTS.md entries are explicitly tagged to Phase 7 in this repo's tracking; the ROADMAP/CONTEXT-derived non-negotiables above serve as the requirement set and are all satisfied.

### Human Verification Required

The following are structural/behavioral guarantees confirmed by code and test inspection, but full end-to-end confidence would benefit from a manual browser smoke test (offered here per user preference -- automated browser check not run by default):

1. Visual reference-tick appearance and CW/CCW response feel
   Test: Load the disc arena in discrimination mode (CONFIG.DISC.response_mode='discrimination' or a CONFIG.DISC.blocks entry with mode:'discrimination'), observe the reference tick rendering at the go-cue and respond with ArrowLeft/ArrowRight.
   Expected: A short tick (not a chord/arc) appears only after the ring turns green; keyboard response ends the trial promptly; no rim-click acceptance during discrimination trials.
   Why human: Rendering geometry and input timing are logically verified above (norm-space math, event gating), but visual/tactile confirmation in an actual browser session was not run (per project policy: offer manual vs. automated browser check, do not default to browser automation).

2. Staircase convergence behavior over a full block
   Test: Run a full discrimination block (e.g. 40-60 trials) and inspect the exported CSV for staircase_step/reversal_count/staircase_converged trending toward the expected PSE.
   Expected: Reversals accumulate, step halves each reversal down to min_step_deg, and staircase_converged flips true once max_reversals is reached.
   Why human: This is an emergent multi-trial behavioral property; unit tests cover the reducer and bank logic in isolation (both pass), but a live multi-trial run was not executed as part of this structural verification pass.

These are recommended follow-ups, not blockers -- all non-negotiables above are independently verified structurally and via the automated test suite (137/137 passing) with no gaps found.

### Gaps Summary

No gaps found. All 8 phase non-negotiables are verified against actual code (not SUMMARY claims), with file:line evidence, a clean additive git diff for the config surface, correct gating/detachment of the discrimination-only keyboard listener, correct norm-space-first tick geometry with an explicit phi=0 cross-check test, confirmed absence of any in-JS MLE/DDM/meta-d fitting code, confirmed single-draw phi memoization via WeakMap, and a fully green test suite (77/77 Phase-7 tests, 137/137 full-repo regression). node --check passes on every modified source file.

---

Verified: 2026-07-14T00:19:51Z
Verifier: Claude (gsd-verifier)
