# Feature Research

**Domain:** Single-body intuitive-physics prediction tasks (Bouncing, Projectile/Falling, Pendulum) + a cross-scenario psychophysics analysis layer, built on the existing jsPsych Michotte/disc-arena platform
**Researched:** 2026-07-15
**Confidence:** MEDIUM-HIGH (borrowed-design grounding verified via literature search; engineering complexity estimates HIGH confidence from direct code read of `physics-trial.js`, `disc-trial-generator.js`, `engine.py`/`PhysicsEntity.js`, `feedback-trial.js`)

## Scope Note

This document covers ONLY the 3 new single-body scenarios (Bouncing, Projectile, Pendulum) and the cross-scenario analysis layer for milestone v2.0, per the `physicsTask_scaling_design.md` spec (Part 1 invariants + Part 2 §2.1 rows 1-3). It explicitly excludes the already-built Michotte/disc/staircase task, and excludes Phase-0 generic-pipeline refactor mechanics themselves except where a scenario feature directly depends on a specific Phase-0 hook (those dependencies are called out per-feature below). It also excludes the later multi-body/particle/animacy tiers (containment, fluids, animate) and the Physion/TDW tier — out of scope for v2.0.

## Borrowed-Design Confirmation (per scenario)

### Bouncing — Smith & Vul (2013)

**Verified paradigm (WebSearch, cross-checked against the design doc citation):** A ball moves in a straight line, unoccluded, then the visible field is occluded; the ball continues moving (with 0, 1, or 2 bounces during occlusion) and the participant predicts where it will arrive by positioning a paddle. **The canonical DV is the recorded x-position of the paddle midpoint at the moment the ball reaches it** — i.e., a continuous 1D (paddle-line) localization, not a full 2D click. Humans caught the ball on ~44% of trials (chance ~11%), and — critically — judgments were **systematically biased toward a "center" prior on the destination distribution**, not random noise around the true endpoint. This is the source of the design doc's "center-bias normative model" framing.

**Fit to our platform:** Our existing continuous-endpoint 2D click (`physics-trial.js` PREDICTING phase, `hitTestRect` against `CATCH_ZONE`) is a strict generalization of Smith & Vul's 1D paddle position — collecting (x, y) and analyzing only x reproduces their DV exactly, while keeping the schema uniform with the other scenarios (Part 1.6). No new action-space work needed.

**Confidence:** HIGH (methodology confirmed via web search of the paper's own methods description; design doc's citation is accurate).

### Projectile / Falling — McCloskey (1983) impetus theory + Kaiser/McCloskey/Proffitt (1985) straight-down belief

**Verified paradigm:** Two related but distinct literatures are being merged here, and this distinction matters for the θ design:
1. **Straight-down belief (Kaiser, McCloskey & Proffitt 1985, "The development of beliefs about falling objects," *Perception & Psychophysics*):** this is a **developmental** result — young children (preschool/kindergarten) predict a ball dropped from a moving carrier (e.g., a toy train) will fall straight down, ignoring the forward (horizontal) momentum it inherited. The response format in the original study is a **verbal/pointing prediction of landing location**, not a psychophysics click, but the underlying DV — predicted landing-x on a ground plane — maps directly onto our continuous-endpoint action space.
2. **Curvilinear impetus belief (McCloskey & Kohl 1983, "Naive physics: the curvilinear impetus principle...," *JEP:LMC*):** this is the **adult** literature — adults released from a curved path (e.g., a curved tube) wrongly expect the object to continue curving after release, rather than moving in a straight line (Newton's first law violation). This is a distinct manipulation from straight-down belief and is closer to a **drift/curvature-during-flight** violation than a **gravity-direction** violation.

**Implication for the design doc's θ knobs:** `gravity_mult` (weakens/exaggerates vertical fall, testing whether people detect wrong-strength gravity) and `drift_accel` (a phantom horizontal force during occlusion, testing whether people under/over-attribute inherited horizontal momentum) together **operationalize both literatures at once** — `drift_accel = 0` with `gravity_mult` varying tests McCloskey/Kaiser-style straight-down mispredictions in adults (do participants under-predict horizontal displacement when gravity dominates the visible percept?), while nonzero `drift_accel` tests curvilinear-impetus-style over-continuation. This is a reasonable synthesis, but it is **our own interpretive combination of two different paradigms**, not a single validated task from either paper — flag as MEDIUM confidence for the *specific* θ-to-literature mapping, HIGH confidence for the underlying belief phenomena being real and well-replicated.

**Response format:** landing-x on a ground plane at the moment the projectile crosses a fixed y (ground line) — directly analogous to the existing `CATCH_ZONE` rect-mode endpoint click, and computable via the same paired-rollout endpoint machinery already in `physics-trial.js`.

**Confidence:** MEDIUM (paradigm exists and is real; our θ-to-paradigm mapping is a novel synthesis worth flagging to the requirements/roadmap phase for a sanity check against a domain expert, e.g. during pilot design).

### Pendulum / Oscillation — Pittenger (1990)

**Verified paradigm:** Pittenger (1990), "Detection of violations of the law of pendulum motion: Observers' sensitivity to the relation between period and length" (*Ecological Psychology*). Participants viewed pendulums swinging at periods that were correct or incorrect for their length (T ∝ 2π√(L/g)) and gave a **naturalness/plausibility rating**, NOT a continuous spatial-endpoint response. Ratings decreased monotonically with the magnitude of the period-length violation; physically correct motion was in fact rated as feeling *slightly faster than "natural"* by some observers (an interesting asymmetric-bias finding worth preserving as a hypothesis, not fact, since it's a single-paper finding).

**Critical mismatch to flag:** **The canonical Pittenger response is a rating scale, not a continuous endpoint.** This is the one scenario among the three where the borrowed design's native DV does *not* match Part 1.6's "one canonical action space" (continuous 2D endpoint localization). Two resolutions are consistent with the design doc's invariants:
- (a) **Primary continuous-endpoint task** (design-doc-compliant): occlude the pendulum mid-swing, ask for predicted position/angle at a future reveal phase — this is a legitimate intuitive-physics task in its own right (occlusion-based prediction, same family as Bouncing/Projectile) but is **not** the exact Pittenger paradigm; it borrows only Pittenger's θ manipulation (wrong-period-for-length), not his DV.
- (b) **Secondary/optional plausibility rating** — Part 1.6 explicitly reserves "a plausibility/causality rating" as an *optional cross-task DV* precisely for cases like this. Pittenger's naturalness-rating paradigm can be reproduced faithfully by wiring the pendulum scenario to that optional DV instead of (or in addition to) the endpoint click.

**Recommendation:** Build (a) as the P1 (table-stakes) response — this preserves platform uniformity and gives a scoreable, comparable-across-scenarios error metric — and treat (b) as a P2/P3 differentiator that can be validated against Pittenger's published naturalness-rating norms if the research question specifically requires replicating his effect size.

**Confidence:** HIGH on the θ-manipulation (period-for-length violation, well-documented, single clear source paper) / MEDIUM on the response-format decision (a genuine design choice, not a fact to verify).

## Feature Landscape

### Table Stakes (Must-Have for a Valid Stimulus, Per Scenario)

| Feature | Why Expected | Complexity | Notes |
|---------|--------------|------------|-------|
| Paired G/V(θ=0) rollout per scenario, occlusion-timed at/after occlusion onset | Part 1.2 invariant — without this, the scenario has no built-in control and no exact error scoring; every other scenario in the platform has it | LOW (reuses Phase-0 generic runner, no new physics) | Requires Phase-0's entity-indexed two-rollout schema to exist first (blocking dependency, not scenario-specific work) |
| **Bouncing:** wall/boundary restitution with `reject_wall_bounces=False` | Smith & Vul's paradigm *requires* bounces (0/1/2) as the core difficulty manipulation — without wall bounces the scenario is just "ball moves in a line," not "Bouncing" | LOW-MEDIUM | Engine hook already scoped in design doc §2.0/§2.1 row 1; the existing `reflection_deg` reuse from egress rotation math (`engine.py::solver.resolve` egress branch) is the same code path, not new math |
| **Bouncing:** `restitution_mult` violation knob (super-elastic >1 restitution) | This is the signed-θ manipulation that makes Bouncing commensurable with other scenarios' θ (Part 1.4) | LOW | `Boundary.restitution` already exists in `engine.py`/`Boundary.js`; multiplying it is a one-line generator change |
| **Bouncing:** occluded-distance × #bounces difficulty factor logged per trial | This *is* Smith & Vul's headline difficulty axis and Part 1.7's cross-scenario generalization anchor — omitting it breaks the "shared comparison axes" invariant for every other scenario too | LOW | Purely a metadata/logging feature once bounces are counted — no new physics |
| **Bouncing:** paddle-line (1D within full 2D click) endpoint response, scored on a fixed reveal frame | Matches the verified Smith & Vul DV; using the platform's existing 2D catch-zone click is a strict generalization (see confirmation above) | LOW | Reuses `physics-trial.js` PREDICTING phase and `CATCH_ZONE` unchanged; only the generator differs |
| **Projectile:** `gravity_mult` violation knob | Core θ for detecting under/over-strength gravity, direct reuse of existing `PhysicsEntity.gravityY`/`mapGravity` | LOW | Already a first-class field on `PhysicsEntity`; scenario just needs to expose a per-trial multiplier, no engine change |
| **Projectile:** ground-plane landing-x endpoint, computed at a fixed y (ground line) crossing | Canonical DV for both McCloskey/Kaiser paradigms — the only response format that lets straight-down-belief and curvilinear-impetus effects show up as a scoreable spatial bias | LOW-MEDIUM | Needs a "stop simulation at ground-y-crossing" trigger analogous to the existing `catch` collision_flag mechanism, not new physics — reuse `Boundary` catch-side semantics |
| **Projectile:** occlusion window spanning the release/fall segment (so the violation manifests only behind the occluder, per Part 1.2) | Without this, the visible pre-occlusion trajectory would disclose the ground-truth vs violated physics before the response, invalidating the task | LOW | Reuses the existing render-layer occlusion mask (`*_reduced` NaN-padding) — no new occlusion code |
| **Pendulum:** pivot/oscillation constraint (analytic `θ(t)=θ₀cos(√(g/L)·t)` per design doc, sufficient for v2.0) | This is the only genuinely new physics primitive among the 3 scenarios — Bouncing and Projectile both reuse existing gravity/restitution; Pendulum has no existing constrained-motion support in `engine.py`/`PhysicsEntity.js` | MEDIUM | Explicitly scoped as a Phase-0 engine hook in the design doc (§2.0 item b); analytic closed-form avoids needing a full constraint solver — recommend implementing it this way rather than adding pymunk for a single-pendulum case |
| **Pendulum:** `period_mult` violation knob (wrong T for L) | This IS Pittenger's manipulation — the one θ knob that must exist for the scenario to be a valid instantiation of the borrowed design | LOW (once the analytic pivot exists) | Pure parameter scaling of the analytic period formula |
| **Pendulum:** position/angle-at-future-phase endpoint (occlusion-based, platform-native) | Table stakes for platform uniformity (Part 1.6) even though it is not Pittenger's own DV — see "Critical mismatch" note above | LOW-MEDIUM | New: needs an angle-to-xy conversion (bob position from θ, L, pivot) analogous to the disc-arena's `rimPoint`/exit-angle helpers already in `feedback-trial.js`/`disc-arena.js` — same pattern, different geometry source |
| **All three:** entity in the shared entity-indexed two-rollout output schema (`scenario_id`, θ vector, `ground_truth{}`, `violation{}`) | Part 1.5 invariant — every downstream file (`batch_data.npy`, `reduced_paths.csv`, analysis scripts) depends on this being uniform across scenarios | LOW per-scenario (this is Phase-0 machinery, not new per scenario) | Blocking dependency on Phase-0, not a scenario feature per se — listed here because each scenario generator must emit into it correctly |
| **All three:** θ=0 control condition present in the design (every scenario must be able to run with zero violation and reproduce G bit-for-bit) | Part 1.2 — this is what makes the psychometric-function analysis (error vs \|θ\|) well-defined; without a true θ=0 anchor, "detection threshold" has no zero point | LOW | Falls out for free if the generator is written as G-then-apply-θ rather than two independently coded rollouts — flag in code review, not a separate build item |

### Differentiators (Nice-to-Have, Strengthen the Scenario or Cross-Scenario Story)

| Feature | Value Proposition | Complexity | Notes |
|---------|-------------------|------------|-------|
| **Pendulum:** optional plausibility/naturalness rating DV, matching Pittenger's original response format | Lets the pendulum scenario reproduce Pittenger's actual published effect (rating vs \|θ\|) for direct comparison/validation against a known human dataset, not just an internally-consistent platform metric | LOW-MEDIUM | Part 1.6 already reserves this as "an optional cross-task DV" — wiring it up is mostly a slider-trial reuse of the existing `createConfidenceSlider` pattern in `physics-trial.js`, retargeted to naturalness wording |
| **Pendulum:** anti-damping (growing-amplitude swings) and phase-inversion θ knobs, beyond `period_mult` | Design doc explicitly lists these as additional knobs (§2.1 row 3) — they diversify the violation *types* available for the psychometric battery beyond a single period-scaling dimension, useful for later ADEPT-style preset categories (Delay/Block/Vanish/Discontinuous analogues) | MEDIUM | Anti-damping requires a growing-amplitude envelope on the analytic solution (still closed-form: `θ(t)=θ₀·e^(kt)·cos(...)`); phase inversion is a sign flip on the phase term — both cheap once the base analytic pivot exists |
| **Bouncing:** `reflection_deg` (angle-of-reflection violation, independent of restitution magnitude) | Separates "how much energy is conserved" (`restitution_mult`) from "does the bounce obey angle-of-incidence=angle-of-reflection" (`reflection_deg`) — gives Bouncing a second, qualitatively different θ dimension the way disc mode has `egress_deg` distinct from `overlap`/`temporal` | LOW | Design doc explicitly notes this reuses "the exact rotation math already in the egress code" — i.e., near-zero net-new math, mostly wiring |
| **Projectile:** exaggerated `drag` as a third θ dimension alongside `gravity_mult`/`drift_accel` | Adds a distinguishable "terminal-velocity-wrong" violation category (objects falling unnaturally slowly/quickly at steady state) distinct from constant-gravity misjudgment, useful for later dissociating which cue (acceleration vs terminal speed) drives detection | LOW | `drag` already exists on `PhysicsEntity` (`density`, `drag`, `tv` terminal-velocity calc) — same reuse story as `gravity_mult` |
| **Cross-scenario:** psychometric function per scenario (error/detection vs \|θ\|) plotted and fit (e.g., cumulative-Gaussian/logistic) with per-scenario threshold estimate | This is the core payoff of Part 1.4/1.7 — turns three separate scenario-specific pilot datasets into one comparable "detection sensitivity" story across Bouncing/Projectile/Pendulum, directly answering "which naive-physics belief is easiest/hardest to catch a violation of" | MEDIUM (analysis-layer, offline — no new jsPsych/engine code) | Pure analysis-script work once each scenario logs `θ`, `error/detection`, and `scenario_id` in the shared schema — this is exactly what "one output schema" (Part 1.5) is designed to enable cheaply |
| **Cross-scenario:** representational-momentum / representational-gravity baseline overlay on the psychometric plot | Part 1.7 explicitly calls this out as "the neutral baseline — not zero error" — i.e., even at θ=0 humans have known forward (momentum) and downward (gravity) displacement biases from the broader VoE/RM literature, and reporting raw error against the true endpoint without this baseline over-states apparent "physics violation detection" when it's actually a well-known perceptual bias | MEDIUM | Requires computing, per scenario, the expected forward/downward displacement bias from existing literature norms (or from this platform's own θ=0 control-trial data) and overlaying it — analysis-layer, no engine work, but needs a literature-grounded baseline formula per scenario (flag as needing its own mini-research pass before implementation, not a build blocker) |
| **Cross-scenario:** shared occluded-duration × #hidden-dynamic-events difficulty axis, generalized beyond Bouncing's #bounces to Projectile's phantom-drift interval and Pendulum's #half-periods occluded | Generalizes Smith & Vul's specific "occluded distance × #bounces" into the platform-wide difficulty axis Part 1.7 calls for — lets roadmap/requirements stage phases by difficulty level consistently across all three scenarios instead of scenario-specific ad hoc difficulty | MEDIUM | "Number of hidden dynamic events" is well-defined for Bouncing (#bounces) and Pendulum (#half-periods/direction-reversals), but requires an explicit *design decision* for Projectile (candidates: #frames of `drift_accel` application, or a binned discretization of continuous drift exposure) — flag as an open design question for requirements, not a research gap |

### Anti-Features (Deliberately NOT Build in v2.0)

| Feature | Why Requested | Why Problematic | Alternative |
|---------|---------------|------------------|-------------|
| Live in-browser physics for these 3 scenarios beyond what disc mode already does (full real-time interactive stepping visible to the participant during ANIMATING) | Feels more "realistic"/impressive, and the disc-arena already has a live-stepping precedent (`stepDiscFrame`, `Engine.step` in live mode) | Design doc Part 2.2 explicitly states "the PsychoPy/Pavlovia side keeps precomputing-and-playing-back position arrays exactly as now (no live in-browser physics), so presentation is untouched" — building bespoke live-physics for 3 new scenarios triples the surface area for frame-timing/determinism bugs (the exact class of bug class Phase 6/7's `stepDiscFrame` one-shot-collision-latch and rng-neutrality guards exist to prevent) for zero added scientific value, since determinism (`(scenario_id, world_seed, params)` → identical rollout, Part 1.1) is required regardless of render mode | Precomputed rollout + render-layer occlusion mask, exactly as Bouncing/Projectile/Pendulum are scoped in the design doc; reserve true live-stepping for scenarios where a participant literally interacts with physics mid-simulation (none of these 3 require it) |
| A pymunk/full physics-engine backend for Pendulum (or Bouncing) in v2.0 | "More realistic," handles edge cases (e.g., pendulum + collision) automatically | Design doc explicitly scopes pymunk adoption to Containment/cradle (Phase 4, chained/stacked contacts) "only if your resolver proves fragile there" — for a single unconstrained pendulum, the closed-form analytic solution is exact, deterministic, and trivially reproducible (no solver-tolerance nondeterminism risk), and adding a second engine/backend is explicitly flagged in the design doc (Part 3.2) as a maintenance cost to defer | Analytic `θ(t)=θ₀cos(√(g/L)·t)` (plus closed-form anti-damping/phase-inversion variants) as scoped in §2.1 row 3 |
| Free-form multi-bounce Bouncing trials with unbounded/unlogged bounce count | Seems more "naturalistic" — real bouncing balls bounce until they stop | Smith & Vul's validated difficulty design is explicitly 0/1/2 bounces as discrete, controlled levels — an unbounded/naturalistic bounce count breaks the controlled difficulty axis (Part 1.7) that makes Bouncing commensurable with the other scenarios' θ-magnitude-scaled difficulty, and makes occlusion-duration × #bounces uninterpretable as a clean factorial | Discrete, config-driven bounce-count levels (mirroring how `disc-trial-generator.js` already treats `mass_ratio_levels`/`egress_levels` as explicit cycled level-sets, not free continuous draws) |
| A single monolithic "physics belief" score that averages error/detection across all 3 scenarios into one number | Tempting simplification for a top-line "how good is intuitive physics" metric | Directly contradicts the whole point of building 3 *distinct* borrowed designs — Smith & Vul, McCloskey/Kaiser, and Pittenger target different, dissociable naive-physics beliefs (bounce dynamics, momentum inheritance, period-length coupling); collapsing them into one score throws away exactly the "which belief is which" resolution Part 1.4's per-scenario psychometric function is designed to preserve | Per-scenario psychometric functions + detection thresholds (the Differentiator above), reported separately, with cross-scenario comparison done via the shared θ/comparison-axes machinery, not via averaging raw scores |
| Building a dedicated new causal-perception/Michotte-variant task alongside these 3 (e.g., a Kominsky-style launching/entraining/triggering distinction task) | Feels natural to add "one more" scenario while building the generic pipeline | Design doc is explicit and unambiguous on this point: "there is no separate causal-perception task to build; it's the existing block, now running through the generic path" — the current `egress`/`temporal`/`overlap`/`mass` knobs on the Michotte/disc task already ARE those manipulations | None needed — treat the existing Michotte/disc block as scenario #0 running through the new generic pipeline (regression-test target for Phase-0 exit criteria), not as new work |
| Naturalness-rating DV as the ONLY response mode for Pendulum (dropping the continuous endpoint entirely) | Would most faithfully replicate Pittenger's exact original paradigm | Breaks Part 1.6's "one canonical action space" invariant — a scenario with no continuous-endpoint response can't feed the shared error-based psychometric/comparison-axis machinery the other two scenarios use, making it impossible to include Pendulum in the cross-scenario detection-threshold comparison table | Continuous-endpoint (position/angle-at-future-phase) as the table-stakes primary DV; naturalness rating as an optional secondary DV (Differentiator above), not a replacement |

## Feature Dependencies

```
Phase-0 generic pipeline (engine.py/PhysicsEntity.js geometry+pivot hooks,
conditions.py scenario_type factor, runner.py entity-indexed two-rollout
schema, scripts/config scenario selector)
    └──requires (blocking)──> ALL THREE scenario generators (bounce.py/js,
                               projectile.py/js, pendulum.py/js)
                                   └──requires──> paired G/V(θ=0) rollout per trial
                                   └──requires──> shared output schema emission
                                                      └──enables──> Cross-scenario
                                                                     psychometric
                                                                     function
                                                                     (analysis layer)

Pendulum pivot constraint (analytic θ(t) hook, Phase-0 item)
    └──requires──> Pendulum scenario generator (bounce/projectile do NOT
                    depend on this — they reuse existing gravity/restitution
                    unchanged)

Bouncing wall/boundary restitution + reflection_deg override
    └──requires──> reject_wall_bounces=False flag threaded per-scenario
                    through runner.py (Michotte keeps reject_wall_bounces=True;
                    Bouncing needs the opposite — this is why the flag must
                    become per-scenario, not global, per design doc §2.0)

Ground-plane landing-x endpoint (Projectile)
    └──requires──> Boundary catch-side semantics generalized to a
                    configurable ground-y trigger (reuses existing
                    `collideBound`/`catch_side` machinery, not new code,
                    but needs a projectile-specific config)

Continuous-endpoint action space (existing, all scenarios)
    └──enhances──> Cross-scenario psychometric function
    └──enhances──> Existing PV/PA bias-interpolation feedback machinery
                    (feedback-trial.js createFeedbackTrial/createDiscFeedbackTrial)
                       └──requires per scenario──> a PA (physics-aligned, θ=0)
                          rollout precomputed alongside PV, exactly as
                          disc-trial-generator.js already does via paSim
                          (egress-forced-0 shadow-sim) — Bouncing/Projectile/
                          Pendulum each need their own "θ=0 shadow sim" analogue

Occlusion-as-render-mask (existing, scenario-agnostic per Part 1.5)
    └──enhances (does not require new code)──> ALL THREE scenarios' hidden-
                    violation timing (occlusion onset must be >= the frame
                    the violation is first applied, a per-scenario generator
                    responsibility, not an occlusion-machinery change)

Naturalness/plausibility rating DV (Differentiator, Pendulum)
    └──requires──> createConfidenceSlider-style jsPsych slider trial reuse
                    (existing pattern in physics-trial.js, retargeted wording)

Representational-momentum/gravity baseline overlay (Differentiator,
cross-scenario)
    └──requires──> θ=0 control-trial data collected per scenario (falls out
                    of the table-stakes θ=0 requirement above — not a new
                    data-collection feature, just a new analysis consumer
                    of data that must already exist)
```

### Dependency Notes

- **Every scenario generator requires Phase-0 first (blocking):** the design doc is explicit that "the cost is not any single scenario — it's making the pipeline generic *once*." Attempting to build Bouncing/Projectile/Pendulum generators before the entity-indexed two-rollout schema, `scenario_type` factor, and per-scenario `reject_wall_bounces` flag exist in `conditions.py`/`runner.py` would mean redoing each generator's I/O layer three times instead of once. This is the single most important ordering constraint for roadmap phase sequencing.
- **Pendulum requires a new engine primitive; Bouncing and Projectile do not.** This asymmetry should directly inform phase ordering — the design doc's own build order (Bouncing → Projectile → Pendulum, "cheapest-reuse-first") reflects exactly this: Bouncing and Projectile add config-level θ knobs to *existing* `PhysicsEntity`/`Boundary` fields (gravity, drag, restitution), while Pendulum needs the one genuinely new (if small — analytic, closed-form) physics primitive among the three.
- **The PV/PA paired-rollout + bias-interpolation feedback machinery generalizes cleanly but is NOT automatically scenario-agnostic in its current implementation.** `feedback-trial.js`'s `createFeedbackTrial`/`createDiscFeedbackTrial` already implement the θ=0 ("PA") shadow-simulation pattern for the disc/Michotte task (`paSim` in `disc-trial-generator.js`, forcing `egressDeg=0`). Each new scenario generator must implement its own analogous "run the same trial with θ forced to 0" shadow sim — this is straightforward given the paired-rollout is table-stakes anyway (same underlying rollout, just also needed for feedback bias display), but it is a per-scenario implementation obligation, not something Phase-0 hands you for free.
- **Occlusion-as-render-mask enhances but does not gate scenario generators** — Part 1.5 is explicit that occlusion is "never a physics operation," so a scenario generator can be developed and validated with occlusion OFF (visible full trajectory) before wiring in the shared occlusion-cutoff/NaN-padding logic. This is a useful incremental-testing path worth calling out for implementation planning, even though it's not a hard dependency ordering.
- **Naturalness-rating DV (Pendulum differentiator) enhances but does not conflict with the continuous-endpoint DV** — both can coexist on the same trial (endpoint click, then optional rating), mirroring how the existing platform already chains a physics trial into a confidence-slider trial (`createConfidenceSlider`) today.

## MVP Definition (v2.0 Milestone Scope)

### Launch With (v1 of this milestone — table stakes only)

- [ ] Phase-0 generic pipeline: `scenario_type` factor in `conditions.py`, entity-indexed two-rollout schema in `runner.py`, per-scenario `reject_wall_bounces` flag, scenario selector in `scripts/`/`config/` — essential because every scenario generator depends on it, and the design doc's own "exit test" (existing Michotte task runs unchanged through the new generic path) is the correct MVP acceptance gate before any new scenario ships
- [ ] Bouncing generator: wall restitution + `reflection_deg` engine hook, `restitution_mult`/`gravity_mult` θ knobs, occluded-distance × #bounces (0/1/2) difficulty logging, paddle-line endpoint via existing catch-zone click — essential because it validates the entire generic path fastest (design doc's stated rationale for build order) and is the most literature-verified of the three paradigms
- [ ] Projectile generator: `gravity_mult`/`drift_accel` θ knobs, ground-plane landing-x endpoint (reusing `Boundary` catch-side semantics) — essential per the design doc's row 2, no new engine primitive required
- [ ] Pendulum generator: analytic pivot constraint (`θ(t)=θ₀cos(√(g/L)·t)`), `period_mult` θ knob, position/angle-at-future-phase endpoint — essential as the third single-body scenario and the only one requiring new engine math, so it must be validated before any multi-body (Phase 4+) work that might also lean on a constraint-solving pattern
- [ ] θ=0 (PA) shadow-simulation per scenario, wired into the existing bias-interpolation feedback machinery — essential because the feedback/scoring system is already load-bearing infrastructure (score-tracker, streaks) that every scenario must plug into for the task to be usable in a real session
- [ ] Cross-scenario shared output schema conformance check (each new scenario emits `scenario_id`, θ vector, paired rollouts into the one schema) — essential; without it the analysis layer literally cannot function

### Add After Validation (v2.0.x — differentiators)

- [ ] Cross-scenario psychometric function (error/detection vs \|θ\|) with threshold fits — trigger: once table-stakes trial generation is validated and real (even small-N pilot) response data exists to fit against
- [ ] Bouncing `reflection_deg` as an independent second θ dimension — trigger: once `restitution_mult`/`gravity_mult` are validated and a second violation-type dimension is wanted for the ADEPT-style preset categories mentioned in the design doc
- [ ] Projectile exaggerated `drag` as a third θ dimension — trigger: same as above, once the core two knobs are validated
- [ ] Pendulum anti-damping / phase-inversion θ knobs — trigger: once `period_mult` alone is validated as a working detection manipulation
- [ ] Pendulum optional naturalness-rating DV — trigger: if/when a direct comparison to Pittenger's published human norms becomes a specific research goal (not needed for internal cross-scenario comparability, which the endpoint DV already provides)
- [ ] Representational-momentum/gravity baseline overlay on psychometric plots — trigger: once θ=0 control-trial data exists in volume sufficient to estimate a stable per-scenario baseline bias

### Future Consideration (v3+ / later milestones per design doc Part 2)

- [ ] Containment/cradle (Phase 4, multi-body, discrete derived endpoint) — defer: first multi-entity scenario, exercises schema extensions not needed for single-body tier
- [ ] Fluids (Phase 5, particle-system tier) — defer: first genuinely new subsystem (particle solver), explicitly scoped last in the design doc
- [ ] Weird/animate (Phase 6, animacy) — defer: requires new dual-reference scoring in the analysis layer, explicitly scoped last
- [ ] Physion/TDW Tier-2 realistic-3D generator — defer: design doc frames this as "a deliberate later add, not a dependency," gated on photorealism or humans-and-machines benchmark matching becoming an explicit research goal

## Feature Prioritization Matrix

| Feature | User Value | Implementation Cost | Priority |
|---------|------------|---------------------|----------|
| Phase-0 generic pipeline (blocking prerequisite) | HIGH | MEDIUM | P1 |
| Bouncing: wall restitution + reflection_deg hook, restitution_mult/gravity_mult, #bounces difficulty | HIGH | LOW-MEDIUM | P1 |
| Projectile: gravity_mult/drift_accel, ground-plane landing-x endpoint | HIGH | LOW-MEDIUM | P1 |
| Pendulum: analytic pivot constraint, period_mult, position/angle endpoint | HIGH | MEDIUM | P1 |
| Per-scenario θ=0 (PA) shadow simulation for feedback | HIGH | LOW (per scenario, pattern already exists) | P1 |
| Cross-scenario psychometric function + detection thresholds | HIGH | MEDIUM | P2 |
| Bouncing reflection_deg as independent 2nd θ dimension | MEDIUM | LOW | P2 |
| Projectile exaggerated drag as 3rd θ dimension | MEDIUM | LOW | P2 |
| Pendulum anti-damping / phase-inversion knobs | MEDIUM | LOW-MEDIUM | P2 |
| Pendulum optional naturalness-rating DV | MEDIUM | LOW-MEDIUM | P3 |
| Representational-momentum/gravity baseline overlay | MEDIUM | MEDIUM | P3 |
| Generalized occluded-duration × #hidden-events axis (beyond Bouncing) | MEDIUM | MEDIUM (needs a design decision for Projectile) | P2 |

**Priority key:**
- P1: Must have for the v2.0 milestone to be a valid instantiation of the design doc's Part 2 build table
- P2: Should have, strengthens cross-scenario comparability and the psychometric-battery story
- P3: Nice to have, mainly valuable for direct literature-replication comparisons rather than internal platform goals

## Borrowed-Design Feature Analysis (in place of a competitor matrix — this is an academic-paradigm platform, not a commercial product)

| Feature | Smith & Vul (2013) Bouncing | McCloskey/Kaiser (1983/1985) Projectile | Pittenger (1990) Pendulum | Our Platform's Approach |
|---------|------------------------------|-------------------------------------------|-----------------------------|--------------------------|
| Response modality | Paddle-position click at reveal | Verbal/pointing landing prediction (original); developmental study | Naturalness rating scale (NOT spatial) | Uniform continuous 2D endpoint click for all three (Part 1.6); Pendulum additionally gets an optional rating DV to match Pittenger directly |
| Violation representation | Implicit in bounce physics (no explicit signed θ in the original) | Implicit belief error (no signed θ in the original studies) | Explicit period-length ratio manipulation (closest of the three to our θ formalism) | Explicit signed continuous θ vector for all three (Part 1.4) — a generalization beyond any single source paper |
| Occlusion | Yes (post-occlusion prediction is the whole paradigm) | Not typically occluded in the original studies (participants watch the drop/release directly) | Not occluded in the original (continuous viewing + rating) | Occlusion applied uniformly to all three per Part 1.2, even where the source paradigm didn't use it — a deliberate platform-consistency choice, not a literature requirement |
| Ground-truth comparison | Ideal-observer/normative Bayesian model comparison | Correct-vs-incorrect belief classification | Physically-correct-period comparison condition | Paired G/V(θ=0) rollout with exact bit-for-bit reproducibility at θ=0 (Part 1.2) — stronger determinism guarantee than any of the three source studies needed, because this platform demands exact reproducibility from a seed |

## Sources

- [Smith & Vul (2013), "Sources of Uncertainty in Intuitive Physics," Topics in Cognitive Science](https://www.mit.edu/~k2smith/pdf/Smith_Vul_2013_Sources.pdf) — MEDIUM-HIGH confidence (WebSearch-summarized primary source; methodology details — paddle midpoint DV, 0/1/2 bounce conditions, ~44% catch rate, center-bias finding — cross-checked against the design doc's own citation and are internally consistent)
- [Kaiser, McCloskey & Proffitt (1985), "The development of beliefs about falling objects," Perception & Psychophysics 38(6)](https://link.springer.com/article/10.3758/BF03207062) — MEDIUM confidence (WebSearch summary of a developmental/children's study; confirms straight-down belief is primarily a *developmental* finding, which the design doc's Part 2 table does not distinguish from the adult impetus literature — flagged above as an interpretive gap worth resolving during requirements)
- [McCloskey & Kohl (1983), "Naive physics: the curvilinear impetus principle and its role in interactions with moving objects," JEP:LMC](https://pubmed.ncbi.nlm.nih.gov/6220112/) — MEDIUM confidence (WebSearch summary; confirms the adult-applicable curvilinear-impetus paradigm, distinct from the Kaiser et al. developmental straight-down study, both of which the design doc's citation conflates under "McCloskey 1983 impetus")
- [Pittenger (1990), "Detection of violations of the law of pendulum motion," Ecological Psychology 2(1)](https://www.tandfonline.com/doi/abs/10.1207/s15326969eco0201_3) — MEDIUM-HIGH confidence (WebSearch summary confirms the naturalness-rating DV and period-length violation manipulation; this is the key finding that surfaces the response-modality mismatch flagged above)
- `C:\Users\aman0087\Downloads\physicsTask_scaling_design.md` — primary internal design spec, read in full; source of all θ-vocabulary mappings, code-integration points, and build-order rationale
- `C:\Users\aman0087\Documents\Github\physicsTask\jspsych\src\plugins\physics-trial.js` — direct code read; source of all action-space, occlusion, and endpoint-capture complexity/dependency claims
- `C:\Users\aman0087\Documents\Github\physicsTask\jspsych\src\utils\disc-trial-generator.js` — direct code read; source of the PV/PA shadow-simulation pattern (`paSim`) that each new scenario must replicate
- `C:\Users\aman0087\Documents\Github\physicsTask\jspsych\src\plugins\feedback-trial.js` — direct code read; source of the bias-interpolation feedback machinery (`createFeedbackTrial`/`createDiscFeedbackTrial`) each scenario must integrate with
- `C:\Users\aman0087\Documents\Github\physicsTask\physicsTask\core\engine.py` / `jspsych\src\engine\PhysicsEntity.js` — direct code read; source of existing gravity/drag/restitution fields that Bouncing/Projectile reuse without new engine work, and confirmation that no pivot/constraint primitive exists yet (Pendulum's genuine new-work item)
- `C:\Users\aman0087\Documents\Github\physicsTask\physicsTask\experiment\conditions.py` / `runner.py` — direct code read; confirms `reject_wall_bounces` is currently a single global flag (Boolean, constructor-level) on `ExperimentRunner`, not yet per-scenario — a required Phase-0 change, not yet present in the codebase

---
*Feature research for: physicsTask v2.0 milestone — Scenario-Generic Platform + Single-Body Tier (Bouncing, Projectile, Pendulum) + cross-scenario analysis layer*
*Researched: 2026-07-15*
