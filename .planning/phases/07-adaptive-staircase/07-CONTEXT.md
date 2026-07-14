# Phase 7: Adaptive Susceptibility Measurement (Staircase / PSE) — Context

**Gathered:** 2026-07-13
**Status:** READY TO PLAN — core decisions resolved 2026-07-13 (see "Resolved design" below).
Remaining open items are procedure-detail choices the planner can carry as config, not blockers.

<domain>
## Phase Boundary

Add a **susceptibility readout** to the disc arena: a measure, per participant and
**per condition**, of *where a person's predicted exit sits between the physics-aligned
(PA, Newtonian) and physics-violating (PV, displayed) exit angles.* This turns the
existing "did they click near PV or PA" question into a principled psychophysical
quantity instead of a per-person post-hoc classification.

Core design import: **Gu et al. (2025), Neuron 113:3476–3490** ("Attractor dynamics of
working memory explain a concurrent evolution of stimulus-specific and decision-consistent
biases in visual estimation"). Their discrimination-then-estimation paradigm supplies the
template — a categorical judgment against an experimenter-set **reference**, with the
**point of subjective equality (PSE)** as the bias measure. (Reference not yet in Zotero;
add before any manuscript citation, per the .bib rule.)

**In scope:** a discrete reference-discrimination response mode for disc trials; an adaptive
and/or constant-stimulus procedure to locate a PSE per condition; the reference-marker
rendering (short rim bar); seed-reproducible sampling; data-schema additions; the config
surface. **Not in scope (this phase):** rect-mode port, multi-session calibration, MEG/fMRI
variants, changing the false-feedback bias machinery itself.

**Standing constraint:** strictly additive and config-gated, exactly like Phase 6. Existing
continuous rim-click disc trials and all rect behavior stay byte-for-byte unaffected when the
new response mode is off. This phase is a *deliberate sanctioned extension*, not a PsychoPy
port (see `[[feedback_match_psychopy]]`).
</domain>

<toolbox-mandate>
## OVERRIDING DESIGN MANDATE (user, 2026-07-13): a general-purpose, config-driven toolbox

This phase builds **reusable, configurable machinery — not a single hardcoded experiment.**
Every design choice below (response mode, procedure, which variable is the readout vs a
condition, reference sampling, feedback schedule, block order, trial counts) must be a
**CONFIG value**, not a literal baked into code. The exact same modules must support:
- discrimination-only, estimation-only, or a two-block sequence, chosen by config;
- any subset of the manipulation menu as the condition factorial, via level arrays (mirror the
  Phase 6 shuffled-cycle `*_levels` pattern — single-element arrays are rng-neutral no-ops);
- adaptive staircase OR method-of-constant-stimuli for the discrete procedure, config-selected;
- the seeded-reproducibility contract (`makeSeededRng`, seed + source stamped on every row) so
  a fixed seed replays an identical schedule and a null seed gives a logged per-participant one.

Acceptance implication for planning: no plan may hardcode a stimulus set, block order, trial
count, or condition list. Defaults reproduce sensible behavior; everything is overridable from
`CONFIG` without editing modules. Pure, config-injectable, Node-testable utilities (the
Phase 6 `dva.js`/`angular.js`/`disc-geometry.js` convention) for anything mathematical
(psychometric fit, staircase update, PSE/slope, meta-d′, DDM inputs).
</toolbox-mandate>

<resolved-design>
## Resolved design (2026-07-13 — supersedes earlier "open" framing where they conflict)

- **Two measures, SEPARATE BLOCKS — never same-trial (LOCKED, user).** Discrimination and
  estimation must not share a trial (avoids Gu's decision-consistent contamination). Config
  selects block presence/order.
- **Discrete is the PRIMARY instrument; continuous is an OPTIONAL feedback-dynamics block.**
  Rationale (user, after weighing): prior data is **unimodal — no bimodal distribution** — which
  removes continuous's main unique edge (mixture recovery), while discrete uniquely unlocks
  **two model classes** the continuous estimate cannot cleanly give:
    - **Choice-RT drift-diffusion (DDM):** binary CW/CCW + RT → standard evidence-accumulation
      decomposition — *drift rate* = strength of evidence toward the artificial physics
      (susceptibility as accumulation), *boundary* = caution, plus non-decision time.
    - **Meta-d′ / m-ratio metacognition:** the 2AFC + the existing confidence slider yields
      metacognitive sensitivity/efficiency — does confidence track whether the physics judgment
      was actually correct (vs the known displayed exit). Squarely on-target for the
      PDI/SPQ-BRU/CAPE psychosis-proneness angle (aberrant metacognition is a hallmark).
      Correctness is defined against the known displayed PV exit; near-threshold sampling is
      *ideal* for a clean meta-d′.
- **Continuous keeps one real advantage:** information-per-trial → a high-resolution learning
  curve for the feedback-over-time manipulation. So the recommended full design is sequential:
  **Block 1 discrete** (baseline PSE + slope + DDM + meta-d′, no/neutral feedback) → **Block 2
  continuous** (feedback on; track drift toward PV over trials, expressed vs the Block-1 line).
  Discrete-only is a valid config if fine learning-curve resolution isn't needed.
- **Logging for the models:** discrimination rows must carry choice, **RT**, and **confidence**
  so DDM and meta-d′ are computable offline.
</resolved-design>

<the-measurement-idea>
## What "susceptibility = per-condition PSE" means (LOCKED per user)

Every disc trial has two known ground-truth exit angles from the generator:
- **PA** — physics-aligned (egress forced to 0): the Newtonian exit.
- **PV** — physics-violating (egress applied): the exit actually displayed.

The participant, having seen the pre-occlusion trajectory (and possibly a few
post-collision frames), holds an internal **predicted exit P** somewhere on the
PA↔PV axis. We never observe P directly. Instead we place a **reference marker** at
rim angle φ and ask a binary question — *"will the ball exit clockwise or
counter-clockwise of the marker?"* — across many φ. P(respond "CW") as a function of
φ is a psychometric curve; its **50% point is the PSE = P**. Susceptibility is then a
clean continuous index:

```
PA_bias = (PSE − PV) / (PA − PV)   # 0 = PV (violating stimulus / ground truth), +1 = PA
                                   # (Newtonian/intuitive reference); signed, may exceed [0,1].
                                   # Matches sister-repo physics_dev `error_normalized_catch`.
```

with all angular differences wrap-safe (reuse `angular.js::angularError`/`wrapAngle`).

**Why this dissolves the earlier objection.** Nearest-attractor PV/PA classification puts a
subjective, per-person boundary on a continuous click. Here the binary decision is made *by
the participant* against a boundary *we* control; the per-person subjectivity lands entirely
in a **fitted** PSE, not an experimenter's threshold. The "I want people at 50/50" goal is
**native**: the PSE is the 50%-CW point.

Because the assumption is **PSE-per-condition**, susceptibility is estimated over many trials
within each condition cell — it is not a per-trial label. That drives the trial-budget and
interleaving design below.
</the-measurement-idea>

<response-mode-options>
## Response mode: two instruments for the SAME per-condition susceptibility (NARROWED per user)

The choice is **pure discrete vs pure continuous** — they are two ways to estimate the *same*
per-condition quantity, not a pipeline. (Mixed/calibrate-then-run dropped — see note.)

**A. Pure discrete (reference-discrimination).** After occlusion, a marker at φ; binary CW/CCW.
Per-condition **PSE** from the psychometric curve = susceptibility. **Bonus:** the curve's
**slope** is a free uncertainty/vacillation measure. Cleanest boundary; the "50/50" goal is
native. Cost: trial-hungry; no graded per-trial datum.

**B. Pure continuous (rim-click).** The mean predicted angle per condition already **is** a
susceptibility estimate: `PA_bias = (mean_click − PV)/(PA − PV)` (0=PV, +1=PA). **No binarization, no
boundary, no dead zone** — the earlier per-person-classification worry was about labelling
*each trial*; a per-condition **mean** is unbiased regardless of a person's pointing precision
(precision inflates the *variance* of the estimate, not its center). Info-dense (a datum every
trial), reuses the existing pipeline. Cost: assumes the pointing response faithfully reflects
the internal angle (motor/pointing biases shift the mean); no native slope; "50/50" isn't native.

The **"dead zone"** was only a salvage for a *continuous→binary per-trial* conversion (project
the click onto the PA–PV axis, discard clicks in an ambiguous middle band or far outside both).
Since a per-condition mean needs no per-trial binary, **the dead zone is unnecessary** under
option B and is dropped.

**Trade, in one line:** discrete buys a clean boundary + an explicit uncertainty (slope) at a
higher trial cost; continuous is cheaper and denser but leans on pointing fidelity and gives no
slope. Both deliver per-condition susceptibility.

**DECISION (user, 2026-07-13): run BOTH.** This is Gu's dual-response design — discriminate
*and* estimate — giving three things a single measure can't: (i) discrete **PSE + slope**,
(ii) continuous **mean + full response distribution** (variance/skew/**bimodality**), and
(iii) the **dissociation** between discrimination bias and production bias (Gu's
decision-consistent bias) as a result in its own right. Consequence: the same-trial-vs-separate
question returns (see open decisions) — same trial is efficient but the choice contaminates the
click; separate blocks are clean at a trial cost.

**On "will continuous find a 50/50?" (user Q):** the 50/50 is a *discrete-only* construct (the
PSE is by definition the 50%-CW marker angle). Continuous never seeks a crossing — its readout
is the mean click, full stop. For the discrete side a 50/50 crossing is *guaranteed to exist*
(responses are monotonic in marker angle, so they must cross 50% somewhere); what is *measured*
is where it sits and how sharp it is. Failure mode = a guessing participant → flat/shallow slope
→ unreliable PSE, which is diagnostic (catch via slope + catch trials), not silent. The PSE is
NOT forced between PA and PV — it lands at the percept, usually between, sometimes outside.
Continuous's real risk is not a missing 50/50 but motor/anchoring bias in the click — which is
exactly why the discrete measure is a useful cross-check.

**Why "calibrate-then-run-continuous" doesn't work (user's point 2).** If susceptibility *is*
the per-condition PSE, then once the discrimination block has measured it you already have the
answer — appending continuous trials adds nothing to *that* DV. Calibrating the boundary would
only help if the continuous trials were then *positioned relative to* the boundary (e.g.
adapting another parameter's difficulty along it), which is a different experiment. So don't
mix: pick the instrument whose DV you actually want. (If you later want *both* a PSE and a
graded response, that's the Gu dual-response design — one trial, discriminate then estimate —
and it comes with the decision-consistent-bias contamination flagged below, to be treated as
either a confound or the phenomenon.)
</response-mode-options>

<variables>
## The variables we can manipulate — and which does which job

Two roles must not be conflated: variables that are the **readout** (adapted to find the PSE)
vs variables that define the **condition** (a separate PSE is estimated at each level).

### The readout variable (staircased / swept)
- **φ — reference boundary angle (THE decision boundary).** Primary. Adapted (1-up/1-down
  staircase) or swept (constant stimuli) to trace the psychometric curve; its 50% point is the
  PSE. This is the susceptibility measurement itself.

### Condition variables (fixed levels; one interleaved PSE each)
- **egress_levels (PV−PA separation).** The most important condition axis — *does
  susceptibility scale with the size of the physics violation?* Each egress level gets its own
  staircase/curve and its own PSE.
- **N — post-collision visible frames (a.k.a. "collision frames" / occlusion onset).** How
  many frames the struck ball is seen travelling toward the rim before occlusion. Controls how
  much PV evidence is available. Occlusion onset = collision_frame + N, so this is the
  concrete lever behind the still-open `CONFIG.DISC.occlusion_ms` placeholder.
- **mass_ratio_k, speed_factor, distractor load / collision** — secondary condition axes,
  already per-trial cycles in the generator; each could carry its own PSE if you want them in
  the factorial.
- **feedback bias level** — only if biased feedback runs concurrently with the staircase
  (see interaction caution).

### φ vs N — "one or both?" (the user's question)
Adapting **both φ and N at once is confounded**: a PSE shift could be a change in the percept
*or* a change in available evidence, and you can't separate them. The clean split:
- **φ is the staircased readout.**
- **N is a condition** — estimate a PSE at each of a few N levels. That directly answers
  "how does susceptibility grow as we let people watch more of the artificial physics" —
  which is more informative than collapsing N into an adaptive difficulty knob.
- **Optional exception:** a *separate, earlier* N-staircase purely as **calibration** (find an
  N that yields a workable curve), then freeze N and staircase φ. This is a calibration front-
  end, not a susceptibility measure.

### Decision-boundary (reference marker) design details
- **Short inward radial tick, not a full diameter line, and not an arc along the rim (LOCKED,
  user).** A full chord/diameter lets participants "follow with their eyes" which side of the
  line the ball passed — turning a prediction into a visual-tracking task. The reference is a
  **short line jutting inward from the rim** at φ (a spot on the circumference), never a chord
  across the arena and not a thick arc segment riding the circumference.
- **Vary/jitter φ presentation** so a fixed motor response can't be cached (Gu's anti-readout
  principle; also our existing spawn-jitter ethos).
- **No feedback on the discrimination.** "Correct" is contested (PV vs PA), so scoring it is
  ill-posed. Give none — we are measuring the percept, not accuracy — which also sidesteps the
  two-truths problem. (The continuous click, in mixed modes, can still get the normal reward.)
</variables>

<manipulation-menu>
## What moves the PSE — the actual science (levers on susceptibility)

Once a per-person, per-condition PSE (+ slope) and continuous mean (+ distribution) are
**calibrated as a baseline**, every item below is a manipulation whose effect is read out as a
**shift (ΔPSE / Δmean)** and/or a **change in sharpness (Δslope / Δvariance)**. Manipulations
are shared across both measures; the right column notes where each shows up most cleanly.

### Stimulus / physics levers — mostly move the *balance* (PSE/mean)
- **Egress magnitude (PV−PA separation)** — headline stimulus lever. Does susceptibility stay a
  fixed *fraction* as the lie grows, or do people reject large violations (PSE curves back toward
  PA)? Distinguishes linear acceptance from a rejection threshold.
- **Mass ratio k, impact angle α, speed** — incongruent mass / harder-to-read collisions; speed
  mostly raises *uncertainty* (Δslope) rather than shifting balance.

### Timing / memory levers — move balance *and* sharpness
- **N (post-collision visible frames)** — more PV evidence → PSE slides toward PV, slope steepens.
  The evidence-accumulation lever; the concrete knob behind occlusion onset.
- **Occlusion / response delay** — makes Gu's attractor-drift testable: over a longer delay does
  the percept drift toward the Newtonian prior (PA) or the last-seen displayed exit (PV)? Direct
  test of prior-vs-stimulus dominance over time.

### Feedback / learning levers — longitudinal PSE = internalization (likely headline)
- **Feedback bias level** (reuse the built `bias_levels` / `reward_target` machinery): reward
  PV-consistent responses and watch the **PSE migrate toward PV across trials**. The slope of
  PSE-over-trials *is* a per-person **susceptibility-to-training rate** — the most direct
  operationalization of "some people are susceptible to the artificial physics."

### Attention / load levers — mostly move *sharpness*
- **Distractor load / collision** — under load, less scrutiny → shallower slope, possible PSE
  drift toward accepting the displayed lie.

### Individual-difference covariates — between-subject (not manipulated)
- **PDI / SPQ-BRU / CAPE** (already collected) — does baseline PSE, or the feedback-driven
  learning rate, correlate with psychosis-proneness? The clinical hook the paradigm targets.

### Which measure shows what
- **Change belief** (egress, feedback bias) → chiefly **PSE / mean**.
- **Change certainty** (N, occlusion, load, speed) → chiefly **slope / variance**, and in the
  discrete task also the **DDM drift rate** (evidence toward the artificial physics).
- **Metacognition** (does confidence track correctness) → **meta-d′ / m-ratio**, discrete only.
- (Mixture/bimodality would need continuous, but prior data is unimodal, so not a design driver.)
</manipulation-menu>

<staircase-mechanics>
## Procedure mechanics (OPEN: adaptive vs constant stimuli)

**Confirmed from their code** (`github.com/hyunwoogu/dynamic_bias`, inspected 2026-07-13):
Gu et al. used **method of constant stimuli** — a fixed set of relative reference offsets
`{-21, -4, 0, +4, +21}°` (near-only subset `{-4, 0, +4}`), full-factorial over stimulus ×
timing × reference (`utils/experiment.py::exp_ref_list/exp_structure`). **No staircase, QUEST,
or Psi anywhere.** PSE via a **custom cumulative-Gaussian MLE**
(`analyses/behavior/core/psychometric_function.py`): `p(x) = lam + Φ((x−m)/s)·(1−2·lam)` fit by
`scipy.optimize.minimize` on the Bernoulli NLL; `m` = PSE, `s` = spread, `lam` = symmetric lapse
(bounds `m∈[-20,20]`, `s∈[EPS,20]`, `lam∈[0,0.3]`); `slope = (1−2·lam)/(√(2π)·s)`. This is a
directly reusable fitting recipe — port it (or its JS equivalent) rather than reinventing.
⚠ Their **task-presentation code is NOT published** — the repo is analysis/modeling only — so
there is no reference-selection or trial-timing code to lift; we build presentation ourselves.

So this is a genuine choice, not a foregone conclusion:

- **Method of constant stimuli.** Pre-set reference offsets spanning PA→PV (and a bit beyond),
  each shown many times; fit the curve; PSE = 50% point, **slope = an uncertainty/vacillation
  measure for free.** Simpler, gives the full curve + slope, but wastes trials far from the PSE
  and needs the offset range placed near where PSEs will land (unknown a priori, and possibly
  anywhere between PA and PV).
- **Adaptive staircase (1-up/1-down → 50% PSE).** Homes on the PSE efficiently; no 2-down rule
  needed since the target is 50%. Interleave one staircase per condition cell. Step coarse →
  halve after k reversals → floor; terminate on ~8–10 reversals; PSE = mean of last ~6
  reversals. Efficient but yields less of the full curve (thus a noisier slope).
- **Hybrid (recommended to consider):** a short adaptive run to bracket each PSE, then constant
  stimuli placed around it to nail PSE *and* slope. Or Bayesian adaptive (QUEST/Psi) which
  optimizes both — deferred unless efficiency demands it.

**Operating range (user).** Most predicted exits fall **between PA and PV** (some spill either
side), so both procedures should be **centered on the PA↔PV midpoint** and mostly sample within
`[PA, PV]` with modest overshoot beyond each endpoint — not started at an endpoint. Start offset
= egress/2; constant-stimulus offsets span roughly `[PA − margin, PV + margin]`.

**Reproducibility contract (reuse Phase 5/6 pattern).** All stochastic elements —
interleaving order, φ jitter, any adaptive seeding — draw from `makeSeededRng` (bias-sampler).
A numeric seed replays the identical schedule for every participant; `null` = fresh per-
participant seed, still logged. Stamp `staircase_seed` + `staircase_source` on every row so the
schedule and the PSE are reconstructable from the CSV alone (parallels
`feedback_bias_seed`/`feedback_bias_source`).
</staircase-mechanics>

<interaction-caution>
## The Gu-et-al. caveat you must design around

Gu et al.'s central finding is that the **categorical choice warps the subsequent continuous
estimate** ("decision-consistent bias" / "reference repulsion"), and that this warping **grows
over the memory delay** via drift toward attractors. Our task has a delay too — occlusion →
go-cue → response. Consequences:

- **In dual-response mode (C1), the discrimination will contaminate the continuous click.**
  Order and timing matter. If you want a clean continuous DV, separate the two responses across
  trials (C2), or discriminate *after* the click.
- **Or embrace it.** "Commit to a categorical read of the artificial physics, then act on it,
  and watch the commitment pull the continuous prediction toward the artificial attractor over
  the occlusion delay" is a near-exact within-trial analogue of *susceptibility being
  internalized.* Gu's drift-diffusion machinery (their Eqs. 16–18) is almost a ready-made
  generative model for it. This could be a richer result than the PSE alone — flag as a
  possible primary analysis, not just a confound.
</interaction-caution>

<trial-budget>
## Trial budget (the main cost — size it before planning)

- **Adaptive:** ~30–40 trials per PSE. Total ≈ 30–40 × (#egress × #N × #other factors).
  Interleaving reduces wall-clock monotony but **not** the count.
- **Constant stimuli:** (#offsets, ~5–7) × (reps, ~15–20) × (#condition cells).
- **Continuous** (mixed modes) adds its own trials or shares them (dual-response).

A 2-egress × 2-N design already implies ~120–160 discrimination trials for adaptive PSEs before
any continuous/output trials. **Log any coverage cap** (conditions dropped, reversals not
reached) rather than silently truncating. Whether this fits one session is an open decision.
</trial-budget>

<data-schema>
## Data-schema additions (extends DISC_DATA_SCHEMA.md)

Per discrimination row (join key `task_trial`/`disc_trial_index` as today):
- `response_mode` — 'discrimination' | 'estimation'
- `reference_angle` (φ, radians), `reference_tick_len`, `reference_jitter`
- `response_side` — 'cw' | 'ccw' (raw binary), **`choice_rt`** (for DDM), **`confidence`** (for
  meta-d′ — reuse the existing slider), `correct` (vs known displayed PV exit)
- `staircase_id` / `condition_cell`, `staircase_step`, `reversal_count`, `staircase_converged`
- `visible_post_collision_frames` (N), `occlusion_onset_frame` (= collision_frame + N)
- existing ground truth ride-along: `pv_exit_angle`, `pa_exit_angle`, `egress_deg`,
  `mass_ratio_k`, `speed_factor`, `distractor_collision_enabled`
- `staircase_seed`, `staircase_source`, `block_index`, `feedback_bias` (Block-2 continuous rows)
Post-hoc (analysis, not runtime): `pse_estimate`, `pse_slope` per cell; **DDM** drift/boundary/
non-decision-time from choice+RT; **meta-d′ / m-ratio** from choice+confidence; `susceptibility`.
</data-schema>

<config-surface>
## Config surface (sketch — refine in planning)

Everything below is a CONFIG value per the toolbox mandate — no literals in modules.
- `CONFIG.DISC.blocks = [...]` — ordered block list, each `{ mode: 'discrimination' |
  'estimation', trials, feedback, ... }`. Default reproduces existing continuous-only behavior
  (`response_mode` default keeps rect/disc untouched when the new mode is off).
- `CONFIG.STAIRCASE = { method: 'adaptive' | 'constant', rule, start_offset_deg, step_deg,
  step_halving_after, min_step_deg, max_reversals, pse_reversals, constant_offsets_deg,
  interleave, seed }`.
- `CONFIG.DISC.reference = { tick_len, color, jitter_deg }` (short inward radial tick).
- `CONFIG.DISC.visible_post_collision_frames = <levels or int>` (the N condition / calibration).
- Reuse `CONFIG.DISC.egress_levels` etc. as the condition factorial (level arrays,
  shuffled-cycle, single-element = rng-neutral).
</config-surface>

<open-decisions>
## Decision status

**RESOLVED (see Resolved design):**
- Response mode → **discrete primary + optional continuous**, **separate blocks, never
  same-trial**. Discrete unlocks DDM + meta-d′; prior data unimodal so continuous's mixture edge
  is moot; continuous kept only for the feedback learning-curve.
- Reference marker → **short inward radial tick** (not arc, not chord).
- Staircase operates **centered on the PA↔PV midpoint**, mostly within `[PA, PV]`.

**REMAINING — all carried as CONFIG (toolbox mandate), none a blocker to planning:**
1. **Procedure (discrete):** adaptive staircase vs constant-stimuli vs hybrid — build **both**,
   `CONFIG.STAIRCASE.method`. (Gu used constant stimuli near a known PSE; ours may sit anywhere
   on PA→PV, favoring an adaptive bracketing pass — so ship both, default hybrid.)
2. **φ readout vs N condition:** φ is the staircased readout; **N is a condition** (levels), not
   co-staircased. Config allows an optional N-only calibration pass.
3. **Feedback schedule:** none in the discrete baseline block; biased feedback in the continuous
   Block 2 — both config-driven per block.
4. **Trial budget / #conditions / one-session** — a config/deployment tuning, not a code choice.
5. **Timing:** default N; tune `occlusion_ms`/`go_cue_delay_ms` (Phase 6 placeholders) vs Long's
   ~0.87 s while wiring — a calibration task, config values.
</open-decisions>

<deferred>
## Deferred

- Bayesian adaptive (QUEST/Psi) for the PSE — start with 1-up/1-down or constant stimuli.
- Continuous-response staircase on *visibility* (occlude at collision+N, adapt N to 50%
  PV-choice) — superseded by PSE-per-condition, kept as an alternative difficulty-clamp.
- Rect-mode discrimination port.
- Multi-session / test–retest reliability of the susceptibility index.

---
*Prototype:* `jspsych/disc-staircase-demo.html` — self-contained interactive demo of the
discrete rim-bar discrimination + 1-up/1-down staircase (open directly in a browser; no build).
</deferred>

---
*Phase: 07-adaptive-staircase*
*Context gathered: 2026-07-13*
</content>
</invoke>
