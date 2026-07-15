# Project Research Summary

**Project:** physicsTask — milestone v2.0 (Scenario-Generic Platform + Single-Body Tier)
**Domain:** jsPsych/Python hybrid psychophysics platform — intuitive-physics violation-detection tasks (Bouncing, Projectile, Pendulum) built on an existing Michotte/disc-arena engine
**Researched:** 2026-07-15
**Confidence:** HIGH (mechanics of the existing codebase, verified by direct source read) / MEDIUM (external literature paradigm mappings and theta-vocabulary synthesis)

## Executive Summary

v2.0 is not "build a new physics platform" — it is "generalize a platform that already, accidentally, contains the generalization." The single most important finding across all four research files is that this codebase already shipped the design doc's "Phase 0" heart twice: once as the Michotte PV/PA (physics-violating/physics-aligned) paired shadow-simulation in `runner.py`, and once — more relevantly — as the **sibling stepper** pattern in `jspsych/src/utils/disc-physics.js::stepDiscFrame`, which calls the unmodified `Engine.step()` for ballistic integration and layers scenario-specific manipulation math (egress rotation, one-shot collision latch) around it in a module `engine/*.js` never imports. Every recommendation in Architecture and Pitfalls research converges on the same conclusion: Bouncing and Projectile are new sibling-stepper files (`bounce-physics.js`, `projectile-physics.js`) that reuse this proven pattern, Pendulum is an analytic closed-form generator that never touches `Engine.step()` at all, and `engine/*.js` should have **zero diff** across the whole milestone. Stack research confirms this is buildable with **zero new runtime dependencies** — every theta knob is either an already-exposed `PhysicsEntity`/`Boundary` constructor param or ~15-20 lines of new sibling-stepper math, and the cross-scenario psychometric-fitting layer belongs entirely offline in Python, using `scipy.optimize.curve_fit`/`scipy.stats.norm` (already a pinned, non-optional dependency).

The recommended approach is a five-phase build (Phases 8-12): Phase 8 generalizes the dispatch/schema/registry machinery as a pure-wrapper refactor with **zero new physics** (rect-Michotte and disc-launch must run byte-for-byte identical through the new path — this is the load-bearing regression gate for everything after it); Phases 9-11 add Bouncing, Projectile, and Pendulum in that specific order (cheapest-reuse-first: Bouncing needs only existing engine params plus one new rotation block, Projectile needs one new occlusion-gated force-nudge technique, Pendulum needs the one genuinely new physics primitive — a closed-form pivot — and is sequenced last precisely because it's the outlier); Phase 12 builds the offline cross-scenario psychometric-comparison layer once real data exists from all three. Feature research adds one design decision that must be ratified before Phase 11 is planned, not discovered during it: Pittenger's (1990) canonical pendulum response is a naturalness *rating*, not a spatial endpoint, which conflicts with the platform's "one canonical action space" invariant — the recommended resolution is below.

The dominant risk category, per Pitfalls research, is not "can we build new physics" (the physics is all cheap) but "will the generalization silently corrupt the physics that already works." Five pitfalls carry HIGH consequence and are each pinned to a specific phase: (1) the Phase-8 refactor perturbing RNG draw order, schema shape, or implicit defaults for existing rect/disc trials without anyone noticing (mitigated by an automated byte-diff CI gate, not a manual eyeball check); (2) theta=0 failing to reproduce ground truth bit-for-bit in any new scenario if ground-truth and violation rollouts are computed by structurally different code paths; (3) `reject_wall_bounces` being a single global boolean when Michotte forbids wall bounces and Bouncing requires them; (4) naively reusing the egress circle-collision rotation math for wall `reflection_deg`, which rotates the wrong vector (a wall has no "p12" line-of-centers to rotate — the wall's fixed axis-aligned normal must be rotated first, then reflection applied); and (5) Pendulum's analytic period formula silently using the engine's frame-and-fps-normalized gravity units instead of real-world SI units, producing a pendulum that swings at a wildly wrong rate without erroring. All five have concrete, cheap tests specified in Pitfalls research and should be treated as phase "done" criteria, not follow-up work.

## Key Findings

### Recommended Stack

**Zero new runtime dependencies for v2.0.** jsPsych stays at ^8.2.3 (already current — see doc correction below), all three new scenarios reuse the existing `PhysicsEntity`/`Boundary`/`Engine.step()` plus small new pure-function/sibling-stepper modules, and the cross-scenario psychometric layer lives entirely in Python using `scipy.optimize.curve_fit` + `scipy.stats.norm.cdf`, both already available at the repo's pinned `scipy>=1.10` floor. `statsmodels>=0.14` is flagged as an **optional** v2.1+ addition only if formal Wald/profile-likelihood CIs on thresholds are needed later — not required for the milestone.

**Core technologies (reused, not added):**
- jsPsych ^8.2.3 + existing plugin set — trial/timeline runtime; new scenarios are a new `scenario` param branch inside `physics-trial.js`, not a new plugin
- numpy/pandas (existing pins) — array math and condition-sweep machinery (`ExperimentDesign`), `scenario_type` slots in as one more sweep factor with no code change
- scipy (existing pin) — home of the new offline psychometric-fitting module (`analysis/cross_scenario.py`), `curve_fit`/`norm.cdf` both predate the pinned floor by a wide margin

**New modules (not new packages):** `jspsych/src/scenarios/{bounce,projectile,pendulum}.js` (generators), `jspsych/src/utils/{bounce-physics,projectile-physics}.js` (sibling steppers), `jspsych/src/utils/scenario-arena.js` (free-2D-click render/response delegate), `physicsTask/analysis/cross_scenario.py` (offline psychometric fitting).

**Explicitly rejected:** a new 2D physics engine (matter.js/planck.js/etc.) — the existing hand-rolled engine already covers everything single-body scenarios need, and swapping it would break the Python/JS numeric parity this project has already achieved; `pymunk` for Pendulum — analytic closed-form is exact and simpler than a constraint solver for a single unconstrained pivot (pymunk stays scoped to a later Containment/cradle milestone); a JS bundler, a second test framework, or a schema-validation library — all inconsistent with this project's established no-bundler, `node:test`, duck-typed-dict conventions.

### Expected Features

**Must have (table stakes), per scenario:**
- Paired ground-truth/violation rollout with occlusion-timed divergence, for all three scenarios (this *is* the theta=0 counterfactual invariant, and it's cheap because the pattern already exists as PV/PA)
- **Bouncing** (Smith & Vul 2013): wall restitution with `reject_wall_bounces=False`, `restitution_mult`/`gravity_mult` theta knobs, occluded-distance x #bounces (0/1/2) difficulty logging, paddle-line endpoint scored via the existing 2D catch-zone click (a strict generalization of Smith & Vul's 1D paddle DV — no new response-format work)
- **Projectile** (Kaiser/McCloskey/Proffitt 1985 + McCloskey & Kohl 1983): `gravity_mult`/`drift_accel` theta knobs, ground-plane landing-x endpoint via `Boundary`'s existing `catch_side` semantics, occlusion window spanning the release/fall segment
- **Pendulum** (Pittenger 1990): analytic pivot (`theta(t)=theta0*cos(sqrt(g/L)*t)`), `period_mult` theta knob, position/angle-at-future-phase endpoint — the one scenario requiring a genuinely new engine primitive, but a closed-form one, not a numeric integrator
- Uniform entity-indexed, additive output schema (`scenario_id`, theta vector, `ground_truth{}`/`violation{}`) across all scenarios — every downstream analysis file depends on this being schema-driven, not hardcoded to today's `objA`/`objB` two-entity shape

**Should have (differentiators):**
- Cross-scenario psychometric function (error/detection vs |theta|) with per-scenario threshold fits — the actual payoff of building three scenarios instead of one
- Bouncing's `reflection_deg` as an independent second theta dimension (angle-of-reflection violation, orthogonal to restitution)
- Representational-momentum/gravity baseline overlay on psychometric plots — necessary because even a perfect theta=0 trial has known nonzero human bias, and treating that as "error" rather than baseline is a real measurement-validity risk

**Defer (v3+):** Containment/cradle (multi-body), Fluids (particle solver), Weird/animate (dual-reference scoring), Physion/TDW realistic-3D tier — all explicitly out of scope per the design spec's own phase boundaries.

**Anti-features, deliberately not built:** live in-browser interactive physics beyond what disc mode already does (precompute-and-playback is the correct pattern here, per the design spec's own Part 2.2); a `pymunk` backend for Pendulum; unbounded/naturalistic bounce counts (breaks the controlled 0/1/2 difficulty axis); a single averaged "physics belief" score across scenarios (defeats the point of building three dissociable paradigms); a new Michotte-variant task (the existing disc/Michotte block already *is* scenario #0 in the generic pipeline — no new causal-perception task needed).

### The one open design decision (needs ratification before Phase 11 planning)

**Pittenger's (1990) canonical pendulum paradigm response is a naturalness/plausibility *rating*, not a continuous spatial endpoint** — this is the one scenario among the three whose borrowed design's native DV does not match the platform's Part 1.6 invariant ("one canonical action space" = continuous 2D endpoint localization). Two resolutions are architecturally valid:

- **(a) Primary continuous-endpoint task** (recommended, platform-compliant): occlude the pendulum mid-swing, ask for predicted position/angle at a future reveal — legitimate occlusion-based prediction task, borrows Pittenger's theta manipulation (wrong period-for-length) but not his DV. Keeps Pendulum comparable to Bouncing/Projectile in the shared psychometric-function machinery.
- **(b) Secondary/optional plausibility rating**, wired to the platform's already-reserved "optional cross-task DV" slot, reusing the existing `createConfidenceSlider` pattern — lets the scenario additionally reproduce Pittenger's actual published effect for direct human-norm comparison.

**Recommendation (from Features research):** build (a) as the P1/table-stakes response, and reserve (b) as a P3 differentiator triggered only if directly replicating Pittenger's published effect size becomes an explicit research goal. This preserves cross-scenario comparability without foreclosing a literature-faithful replication later. **This is a real design choice the user should confirm, not a fact the research resolved** — flag it explicitly during requirements definition for Phase 11.

### Architecture Approach

The recommended architecture is entirely additive to the JS codebase (`jspsych/src/`), treating `physicsTask/` (Python) as legacy/reference except for Phase 12's new, separate offline analysis module — because `CONFIG.PHYSICS_MODE='live'` already means rect and disc trials run entirely in JS at experiment-build time, with the Python precompute pipeline out of the runtime loop. This is a deliberate divergence from the design spec's literal Part 2.0 proposal (which describes Python engine/conditions/runner edits) — the JS-native translation achieves the same generalization goal with less risk, because it never touches the Python side's validated `core/engine.py` at all.

**Major components:**
1. `scenarios/registry.js` (new) — single dispatch table (`scenario_id -> {generate, arena, delegate, thetaKeys, neutralTheta}`); the only place a scenario name is spelled as a literal string outside config/tests
2. `scenarios/{bounce,projectile,pendulum}.js` (new) — seeded, pure generators producing the paired ground-truth/violation rollout from one entity_config + world seed; Bounce/Projectile call their own sibling steppers, Pendulum is closed-form only
3. `utils/{bounce,projectile}-physics.js` (new) — sibling steppers, each calling the **unmodified** `Engine.step()` and layering manipulation math after it returns (the proven `disc-physics.js` pattern)
4. `engine/*.js` — **target: zero diff across Phases 8-11**; `gravity_mult`/`restitution_mult` are already exposed constructor params, `reflection_deg`/`drift_accel` live entirely in sibling-stepper modules
5. `plugins/physics-trial.js` (modified, additive) — gains a `scenario` param nested one level inside the existing `arena_mode` gate (same nested-gate discipline Phase 7 used for `response_mode`), so the rect+Michotte path stays byte-for-byte unchanged in its untouched `else` branch
6. `physicsTask/analysis/cross_scenario.py` (new, Phase 12 only) — offline reader of the widened jsPsych CSV export; per-scenario psychometric functions and shared comparison axes

Three architectural patterns recur and should be treated as house style for new work: **Sibling Stepper** (new physics lives beside, never inside, `Engine.step()`), **Nested-Gate Dispatch** (new axes nest inside existing gates, never as a second parallel top-level branch), and **theta=0 Paired Counterfactual via Shadow-Sim** (ground-truth and violation must be one parameterized function called twice, never two independently-coded paths — this is both an architecture pattern and pitfall #2 below).

### Critical Pitfalls

1. **The scenario abstraction silently perturbs existing rect/disc trials** (Phase 8) — refactoring `conditions.py`/`runner.py`-equivalent dispatch/schema machinery can shift RNG draw order, widen schema field defaults, or reorder dict construction in ways invisible to a manual review. Avoid by giving every new scenario generator its own seeded RNG instance (never touching a shared/global stream), treating theta-knob application as strictly append-only, and gating the Phase 8 refactor behind an automated **byte-diff** (not tolerance-compare) CI check against a pre-refactor snapshot of the existing 81-trial rect / 24-trial disc designs.
2. **theta=0 does not reproduce ground truth bit-for-bit** (Phases 9-11, each scenario individually) — happens when ground-truth and violation are computed by textually different code paths (most likely for Pendulum, where the design spec offers both an analytic and a numeric-integration option without mandating they be the *same* function). Avoid by mandating one parameterized function per scenario (`simulate<Id>Trial(entity_config, theta)`), never a conditional `if theta==0` branch, and adding an exact-equality (not `np.allclose`) regression test per scenario before it ships.
3. **`reject_wall_bounces` is a single global boolean, but Bouncing requires wall bounces while Michotte forbids them** (Phase 8, verified in Phase 9) — the current flag is instance/config-level, applied uniformly across all scenario types in one run. Avoid by making it a per-scenario policy (dict keyed by `scenario_id`, or moved entirely into each scenario's own generator) before Bouncing generation is attempted in a mixed design.
4. **Reusing the egress circle-collision rotation math for wall `reflection_deg` rotates around the wrong axis** (Phase 9) — the egress rotation operates on a line-of-centers vector between two circular bodies; a wall bounce has no such vector, only a fixed axis-aligned normal. Naively "rotating the result" instead of "rotating the normal, then reflecting" produces a plausible-looking but physically wrong reflection that depends on incoming approach angle. Avoid with an independently-derived, unit-tested wall-reflection function (`v' = v - 2(v.n_hat)n_hat` using a rotated normal) plus a theta=0-reproduces-existing-`OnBounce`-output test.
5. **Pendulum period math mixes real-world and engine-normalized units** (Phase 11) — the engine's gravity is already divided by `100*fps` internally; a naive analytic-formula implementation using that normalized value with frame-count as `t` (rather than converting to real seconds) produces a pendulum swinging at a wildly wrong, non-obviously-wrong rate. Avoid by writing down the unit-conversion derivation explicitly before implementation and adding a hand-computed sanity test (`frames_per_period ~ fps * 2*pi*sqrt(L/g)`), plus applying `period_mult` to angular frequency, never to `L` or `g` directly.

(Two more pitfalls worth carrying into planning, both Phase-8-rooted: occlusion must remain a frame-indexed, post-hoc-verified render mask — never a live "am I occluded" physics conditional, which is architecturally impossible given `cutoff_index` is only known after a trial's rollout completes; and the CSV/npy loader's hardcoded `objA`/`objB`/`<=80` schema must become genuinely schema-driven in Phase 8, not force-fit, since Pendulum has one entity and no natural "B".)

## Implications for Roadmap

Based on combined research, the suggested phase structure directly follows Architecture research's build order, cross-validated against Feature research's dependency graph and Pitfalls research's phase-to-pitfall mapping — all three independently converge on the same five phases in the same order.

### Phase 8: Scenario Abstraction ("Phase 0" refactor, JS-native, wrapper-only)
**Rationale:** Every later phase depends on the registry/dispatch/schema shape existing. Doing it as a pure-wrapper phase — `scenarios/registry.js` + `scenarios/michotte.js` + `scenarios/disc_launch.js` wrapping *existing* logic with zero new physics — isolates "did the abstraction break anything" from "did new physics work," matching the design spec's own Phase-0 exit-test philosophy.
**Delivers:** `CONFIG.SCENARIO`/`CONFIG.SCENARIOS.*`/`CONFIG.SCENARIO_BLOCKS` additive config; `scenario` param wired through `physics-trial.js` (nested one level inside existing `arena_mode` branches, never a parallel top-level gate); `scenario_id` on every emitted row; per-scenario `reject_wall_bounces` policy; a schema-driven (not hardcoded-`objA`/`objB`) CSV loader.
**Addresses:** the Phase-0 generic-pipeline table-stakes item from Feature research (blocking prerequisite for all three scenarios).
**Avoids:** Pitfall 1 (silent RNG/schema/default drift) via an automated byte-diff CI gate comparing pre- and post-refactor output for the existing 81-trial rect and 24-trial disc designs; Pitfall 5 (global `reject_wall_bounces`) by making it per-scenario from the start; Pitfall 10 (hardcoded loader schema) by making the loader entity-count/column-driven.
**Also folds in:** the outstanding v1.0 `06-06` disc-timeline-wiring/UAT carryover, since Phase 8's own exit test is a superset of what that UAT would check.

### Phase 9: Bouncing (single-body, fastest validator)
**Rationale:** Needs the least new machinery — `restitution_mult`/`gravity_mult` are already exposed engine constructor params, and `reflection_deg` is one new sibling-stepper `if` block reusing the already-proven `disc-physics.js` pattern. Cheapest possible end-to-end exercise of the whole new pipeline (registry -> sibling stepper -> free-2D-click response -> widened schema -> bias-interpolated feedback); every later scenario reuses what Bounce establishes (notably `scenario-arena.js`, the free-2D-click response delegate).
**Delivers:** `scenarios/bounce.js`, `utils/bounce-physics.js`, `utils/scenario-arena.js` (first implementation), first non-Michotte/non-disc dispatch branch, `createScenarioFeedbackTrial()`.
**Implements:** Pattern 1 (Sibling Stepper) end-to-end for the first time on new physics.
**Avoids:** Pitfall 6 (wrong-axis wall reflection) via independent derivation + unit test.

### Phase 10: Projectile / Falling (single-body)
**Rationale:** Validates a genuinely new sibling-stepper technique not exercised by Bounce — an occlusion-gated force nudge (`drift_accel`, active only at/after occlusion onset, only on the violation rollout) rather than a discrete collision-triggered manipulation. Sequenced right after Bounce so the registry/schema/response-zone plumbing is already trusted and Phase 10 can focus entirely on this one new mechanic.
**Delivers:** `scenarios/projectile.js`, `utils/projectile-physics.js` (reuses `scenario-arena.js` from Phase 9 unchanged).
**Avoids:** Pitfall 3 (occlusion-as-physics-operation) — the drift trigger must be a frame-index condition verified against each trial's own `cutoff_index` post-hoc, never a live "am I occluded" flag; Pitfall 7 (engine iteration-order/Python-JS parity risk for the new force term, if a Python-side hook is ever added).

### Phase 11: Pendulum / Oscillation (constrained body)
**Rationale:** Genuinely different code path — analytic closed-form `theta(t)`, no `Engine.step()` involvement at all, reusing the original precomputed `path_data` replay branch of `physics-trial.js`. Lowest engine risk (zero `engine/*.js` involvement) but different-shaped generator; sequenced last so it's de-risked after the registry/schema/scenario-arena plumbing has been validated twice against the live-engine path — worth isolating the outlier, not front-loading it.
**Delivers:** `scenarios/pendulum.js` only.
**Requires ratification first:** the open design decision above (continuous-endpoint primary DV vs. optional Pittenger-faithful rating) — this should be resolved during requirements definition, before Phase 11 is planned in detail, not discovered mid-implementation.
**Avoids:** Pitfall 8 (unit-mismatch period math) via an explicit, written-down unit-conversion derivation and hand-computed sanity test *before* implementation starts.

### Phase 12: Cross-Scenario Analysis Layer
**Rationale:** A comparison layer over fewer than two scenarios isn't "cross-scenario"; requires the final, stable widened schema all three prior phases contribute to. Building it earlier risks rework every time a new scenario's schema lands.
**Delivers:** `physicsTask/analysis/cross_scenario.py` — per-scenario psychometric functions over |theta| (fit via `scipy.optimize.curve_fit`), shared comparison axes (violation magnitude, occluded-duration x hidden-dynamic-events, endpoint entropy), representational-momentum/gravity baseline correction.
**Uses:** scipy (already pinned, zero new install).
**Avoids:** Pitfall 9 (raw theta is not commensurable across scenarios — never overlay raw-theta psychometric curves across scenario boundaries without per-scenario threshold normalization; always baseline-correct error against each condition's own theta=0 trials before treating it as "violation-detection error").

### Phase Ordering Rationale

- **Dependency-driven, not feature-driven:** Feature research's dependency graph and Architecture research's build order independently arrive at the identical sequence (Phase 0/8 blocking, then cheapest-reuse-first: Bounce -> Projectile -> Pendulum, then cross-scenario analysis last) — this convergence across two independent research passes is itself a strong signal the order is correct, not just convenient.
- **Risk isolation:** each phase after 8 introduces exactly one new architectural technique (Bounce: sibling stepper end-to-end; Projectile: occlusion-gated force nudge; Pendulum: analytic-only generator with no engine involvement) rather than stacking multiple new techniques in one phase — directly avoids Pitfall 7's engine-iteration-order risk by keeping each phase's blast radius narrow and independently testable.
- **The theta=0 exactness test and the byte-diff regression gate are not optional cleanup — they are the actual acceptance criteria** for Phase 8 and each of Phases 9-11, per Pitfalls research's "Looks Done But Isn't" checklist. Roadmap phase definitions should encode these as done-criteria, not follow-up tickets.

### Research Flags

Needs deeper research during phase planning:
- **Phase 9 (Bouncing):** the wall-reflection-about-rotated-normal derivation (Pitfall 6) needs explicit design review before coding — this is the one new physics primitive in the milestone with no existing in-repo analogue.
- **Phase 11 (Pendulum):** both the open action-space design decision (rating vs. endpoint) and the unit-conversion derivation (Pitfall 8) need to be worked out on paper before implementation starts, not left to implementation-time judgment.
- **Phase 12 (Analysis):** the cross-scenario theta-normalization/baseline-correction methodology (Pitfall 9) is a genuine open methodological question, not just an engineering task — likely needs a short domain-expert sanity check, not just more code research.

Phases with standard, well-documented patterns (research-phase likely unnecessary):
- **Phase 8:** directly extends already-proven, in-repo patterns (nested-gate dispatch, extend-not-replace schema widening) — the "how" is established, only the "what gets added" is new.
- **Phase 10 (Projectile):** reuses Phase 9's scenario-arena/registry/schema plumbing verbatim; the one new technique (occlusion-gated force nudge) is fully specified by Pitfalls research's Pitfall 3 mitigation.

## Confidence Assessment

| Area | Confidence | Notes |
|------|------------|-------|
| Stack | HIGH | Verified by direct source read of the existing codebase for "what already suffices"; MEDIUM-confidence external version claims (no Context7 access this session) don't affect the core zero-new-dependency conclusion |
| Features | MEDIUM-HIGH | Borrowed-design paradigm grounding (Smith & Vul, Kaiser/McCloskey/Proffitt, Pittenger) verified via WebSearch of primary sources; the theta-vocabulary-to-literature mapping for Projectile is flagged as this project's own interpretive synthesis, not a validated single-paper task |
| Architecture | HIGH (current-codebase mapping) / MEDIUM (new-module design, an internal decision not externally verifiable) | Direct file reads of `disc-physics.js`, `physics-trial.js`, `Engine.js` etc. ground the "sibling stepper already proven" claim with high confidence |
| Pitfalls | HIGH (structural/regression pitfalls, verified against actual code) / MEDIUM (the three new scenarios' physics-specific pitfalls, since that code doesn't exist yet and pitfalls are derived from the design spec + engine invariants, not a working implementation) |

**Overall confidence:** HIGH for "this is buildable with the existing stack/architecture, in this order, with these specific regression risks" — MEDIUM for the handful of genuine research/design decisions (Pendulum's response-format ratification, Projectile's theta-to-literature mapping, cross-scenario theta-normalization methodology) that are correctly flagged as open questions rather than resolved facts.

### Gaps to Address

- **Pendulum response format (rating vs. endpoint):** not a research gap so much as a design decision awaiting user ratification — surface it explicitly in requirements definition before Phase 11 planning begins (see "open design decision" above).
- **Projectile's theta-to-literature mapping (gravity_mult/drift_accel operationalizing two distinct McCloskey-family paradigms at once):** flagged MEDIUM confidence by Features research as "our own interpretive combination," worth a domain-expert sanity check during Phase 10 pilot design, not a blocker for building the scenario.
- **Cross-scenario theta commensurability/baseline-correction methodology (Pitfall 9):** the representational-momentum/gravity baseline-correction approach needs its own literature-grounded formula per scenario before Phase 12's analysis layer can be trusted scientifically — flag as a Phase 12 sub-task, not assume it falls out of the schema work.
- **Doc corrections found during research, worth propagating into planning docs:** (1) the design spec/milestone context should say jsPsych **8.2.3**, not 7.x — this repo is already on the current major version, no upgrade needed; (2) "McCloskey (1983) impetus theory" as commonly cited actually conflates two distinct papers — Kaiser, McCloskey & Proffitt (1985, developmental, straight-down belief) and McCloskey & Kohl (1983, adult, curvilinear impetus) — both real and citable, but distinct paradigms; cite them separately in any requirements/roadmap doc rather than as one merged "McCloskey 1983" reference.

## Sources

### Primary (HIGH confidence — direct source read)
- `jspsych/src/engine/{PhysicsEntity,Boundary,CollisionDetector,OnBounce,solver,Engine,constants}.js`, `jspsych/src/utils/{disc-trial-generator,disc-geometry,disc-physics,angular,dva,coordinates,bias-sampler,staircase,staircase-bank,csv-loader,initial-conditions}.js`, `jspsych/src/plugins/{physics-trial,disc-arena,feedback-trial}.js`, `jspsych/src/config.js`, `jspsych/src/experiment.js`, `jspsych/package.json`
- `physicsTask/core/engine.py`, `physicsTask/experiment/{conditions,runner}.py`, `physicsTask/scripts/run_from_config.py`, `physicsTask/utils/analysis.py`, `pyproject.toml`
- `tests/verify-live-vs-csv.mjs`, `.planning/STATE.md`, `.planning/MILESTONES.md`

### Secondary (MEDIUM confidence — WebSearch/WebFetch-verified)
- Smith & Vul (2013), "Sources of Uncertainty in Intuitive Physics," *Topics in Cognitive Science* — Bouncing paradigm, paddle-position DV, 0/1/2 bounce difficulty design
- Kaiser, McCloskey & Proffitt (1985), "The development of beliefs about falling objects," *Perception & Psychophysics* 38(6) — developmental straight-down-belief paradigm (distinct from McCloskey & Kohl 1983)
- McCloskey & Kohl (1983), "Naive physics: the curvilinear impetus principle...," *JEP:LMC* — adult curvilinear-impetus paradigm
- Pittenger (1990), "Detection of violations of the law of pendulum motion," *Ecological Psychology* 2(1) — period-length violation manipulation and naturalness-rating DV
- SciPy release notes / PyPI (scipy 1.18.0 current stable, 2026), `scipy.optimize.curve_fit` docs, python-psignifit (wichmann-lab) repo status

### Tertiary (LOW confidence — internal interpretive synthesis, flagged for validation)
- The Projectile theta-vocabulary mapping (`gravity_mult`+`drift_accel` jointly operationalizing both McCloskey-family paradigms) — Feature research's own synthesis, not drawn from either source paper directly
- `~/Downloads/physicsTask_scaling_design.md` (design spec v2, July 2026) — authoritative for internal scope/ordering intent, but its Python-side Phase 0 proposal is superseded by this research's JS-native architecture recommendation

---
*Research completed: 2026-07-15*
*Ready for roadmap: yes*
