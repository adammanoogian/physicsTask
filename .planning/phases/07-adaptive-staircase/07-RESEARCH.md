# Phase 7: Adaptive Susceptibility Measurement (Staircase / PSE) - Research

**Researched:** 2026-07-13
**Domain:** jsPsych canvas-plugin extension (discrete 2AFC response mode) + pure psychophysics utils (staircase, condition-cell interleaving) for the existing disc-arena codebase
**Confidence:** HIGH (all findings grounded in direct reads of this repo's code; one MEDIUM item on jsPsych dynamic-parameter mechanics, verified via official docs)

## Summary

The design is locked in `07-CONTEXT.md`; this research maps it onto exact files,
functions, and insertion points in the existing Phase 6 disc-arena code so the
planner can write config-gated, additive tasks rather than rediscovering the
codebase from scratch.

The codebase is already extremely well set up for this phase. Three facts drive
the whole plan:

1. **PA and PV exit angles already exist per trial** (`disc-trial-generator.js`
   computes `pv_exit_angle`/`pa_exit_angle`/`collision_frame`/`exit_frame` for
   every trial today, via `simulateDiscTrial` shadow sims). The staircase needs
   nothing new here — it just needs to be *centered* on `(pa+pv)/2` per trial
   (wrap-safe), which is a read of fields that already flow out of the generator.
2. **The RT metric the DDM needs is already computed and logged** —
   `choice_rt = discGoCueTime -> click` is an existing field in
   `physics-trial.js::endTrial()`'s disc branch. Wiring a keyboard response
   instead of a rim click reuses this line completely unchanged; it doesn't care
   *how* `endTrial()` was reached, only when.
3. **jsPsych 8.x supports function-valued trial parameters**, evaluated at trial
   start and able to read `jsPsych.data.get()` — this is the mechanism that lets
   an *adaptive* staircase (whose next φ depends on the previous trial's
   response) live inside a timeline that is otherwise built eagerly, array-first,
   exactly like the current disc block. No custom nested-timeline machinery is
   needed.

The single genuinely new *mechanical* requirement the CONTEXT doesn't already
have plumbing for is **N (post-collision visible frames) as a frame-counted
occlusion trigger** — today occlusion is a fixed **wall-clock** delay
(`CONFIG.DISC.occlusion_ms`) since animation start, not "N frames after the
collision resolves." These are different triggers and the plan must add the
frame-counted one as a config-gated alternative, not silently repurpose
`occlusion_ms`.

**Primary recommendation:** implement two new pure, Node-testable modules
(`utils/staircase.js` for the 1-up/1-down update + convergence + a lightweight
runtime PSE bracket, and `utils/staircase-bank.js` for per-condition-cell
interleaving + method-of-constant-stimuli offsets), wire them into
`experiment.js`/`physics-trial.js`/`disc-arena.js` as strictly additive,
`response_mode`-gated branches (mirroring exactly how `arena_mode === 'disc'`
guards Phase 6 code inside `physics-trial.js` today), and leave the
cumulative-Gaussian MLE fit, slope, meta-d', and DDM parameter recovery to
offline Python analysis — the runtime side only needs to run the staircase and
log raw choice/RT/confidence data.

## Standard Stack

No new third-party libraries. This phase is pure, hand-rolled psychophysics
machinery on top of the existing engine — which is correct: staircase update
rules and Bernoulli-MLE psychometric fits are exactly the kind of small,
well-specified math that this codebase already hand-rolls elsewhere
(`disc-geometry.js`'s `gaussianCdf`/`calibrateSigma`, `angular.js`'s wrap-safe
math) rather than pulling in a dependency. Continue that convention.

### Core (existing, reused verbatim)

| Module | Reused for |
|---|---|
| `jspsych/src/utils/angular.js` (`wrapAngle`, `angularError`, `angleLerp`) | wrap-safe PA/PV/φ arithmetic, midpoint centering |
| `jspsych/src/utils/bias-sampler.js` (`makeSeededRng`) | seeded rng for staircase/reference schedule, decoupled from `CONFIG.DISC.seed` |
| `jspsych/src/utils/disc-geometry.js` (`gaussianCdf`) | available if a lightweight in-JS sanity check on the psychometric curve is ever wanted; NOT needed for the runtime staircase itself |
| `jspsych/src/plugins/physics-trial.js` (`createConfidenceSlider`) | confidence logging, reused per resolved design (slider not touched) |

### Supporting (new, pure, config-injectable)

| Module (proposed) | Purpose |
|---|---|
| `jspsych/src/utils/staircase.js` | 1-up/1-down update, reversal tracking, step halving/floor, convergence check, lightweight (non-MLE) PSE bracket estimate |
| `jspsych/src/utils/staircase-bank.js` | per-condition-cell staircase registry + interleaving order; method-of-constant-stimuli offset cycles (reuses the shuffled-cycle idiom) |

### Alternatives considered

| Instead of | Could use | Tradeoff |
|---|---|---|
| Hand-rolled 1-up/1-down | QUEST/Psi (Bayesian adaptive) | Explicitly deferred in CONTEXT; more efficient but heavier and unnecessary for a 50%-target procedure |
| Hand-rolled Bernoulli-GLM PSE fit in JS | `scipy.optimize` in Python (Gu's exact recipe) | CONTEXT explicitly resolves this to offline Python; keep runtime JS minimal |

**Installation:** none — no new packages.

## Architecture Patterns

### The governing pattern: `arena_mode`-style additive gating, one level deeper

Phase 6 never lets rect-mode code observe disc-mode state: `physics-trial.js`
branches almost everything on `if (trial.arena_mode === 'disc') { ... } else {
/* untouched rect path */ }`, and disc-specific rendering/geometry lives in the
sibling module `disc-arena.js` so rect never even imports it conceptually.

Phase 7 must apply the **identical discipline one level deeper**: inside the
already-disc-gated branches, add a *second* gate on `trial.response_mode`
(`'estimation'` default vs `'discrimination'`), so:

- when `response_mode !== 'discrimination'` (the default), every new code path
  is inert and the existing continuous rim-click disc trial is unchanged in
  behavior;
- new discrimination-only code (keyboard capture, reference-tick render,
  staircase resolution) lives in new branches/functions that only run when
  `response_mode === 'discrimination'`.

This mirrors Phase 6's own framing verbatim ("Research Risk #1: rect
byte-for-byte diffability") — Phase 7's equivalent risk is "continuous
byte-for-byte diffability," and the fix is the same pattern at the next gate.

### Recommended file layout

```
jspsych/src/
├── plugins/
│   ├── physics-trial.js       # +response_mode gate inside existing arena_mode==='disc' branches
│   └── disc-arena.js          # +renderReferenceTick() (new export, additive)
├── utils/
│   ├── staircase.js           # NEW — pure 1-up/1-down + convergence + PSE bracket
│   ├── staircase-bank.js      # NEW — pure per-cell interleaving + constant-stimuli cycles
│   ├── disc-trial-generator.js # +visible_post_collision_frames_levels cycle (append-only)
│   ├── angular.js             # unchanged, reused
│   └── bias-sampler.js        # unchanged, reused (makeSeededRng)
└── experiment.js               # +CONFIG.DISC.blocks loop, +discrimination block wiring
tests/
├── staircase.test.mjs          # NEW
└── staircase-bank.test.mjs     # NEW
```

### Pattern 1: Dynamic per-trial reference angle via jsPsych function-parameters

**What:** jsPsych evaluates any trial parameter that is a *function* right
before that trial starts, and the function may read prior trial data via
`jsPsych.data.get()`. This is the standard, documented jsPsych mechanism for
adaptive designs (confirmed against jsPsych 8.x docs, "Dynamic Parameters").

**When to use:** exactly the staircase's chicken-and-egg problem — trial *t*'s
reference angle φ depends on trial *t-1*'s response in the same condition cell,
but the current disc block is built eagerly (`generateDiscTrials` produces the
whole array up front, then `discTrials.forEach` pushes static timeline nodes).
A dynamic parameter lets you keep that eager-array structure for everything
that's condition-driven (spawn, egress, N, mass, etc. — unchanged,
`generateDiscTrials` untouched) while making only `reference_angle` (and its
logging companions) resolve lazily against a runtime staircase-bank object held
in a closure in `experiment.js`.

**Example (sketch, following the existing disc block's own idiom):**
```javascript
// experiment.js — inside the disc-block builder, closured over `bank`
// (a staircase-bank instance created once before the forEach)
timeline.push({
  type: PhysicsTrialPlugin,
  arena_mode: 'disc',
  response_mode: 'discrimination',
  trial_index: i,
  disc_params: makeDiscParams(dt),           // unchanged — condition levels
  reference_angle: function () {
    // Resolve which cell this trial belongs to (dt already carries egress_deg
    // / N), fetch or advance that cell's staircase state, return its current
    // offset converted to an absolute rim angle via angleLerp/wrapAngle
    // around dt.pa_exit_angle/dt.pv_exit_angle. Recorded as trial.data via
    // on_finish, or read back from the bank object (which the plugin's
    // endTrial() logs verbatim — see Data Logging below).
    return bank.currentPhi(cellKeyFor(dt));
  },
  staircase_meta: function () { return bank.currentMeta(cellKeyFor(dt)); },
  data: { trial_part: 'physics_trial', trial_index: i, block_index: b },
});
```
The staircase bank's own `.update(cellKey, response)` call happens in the
trial's `on_finish` hook (jsPsych calls this with the finished trial's data,
including whatever `physics-trial.js` put in `finishTrial()`), which is where
`response_side` becomes available to advance that cell's staircase before the
*next* trial's dynamic `reference_angle` function runs.

**Caveat verified from jsPsych docs:** dynamic parameters only evaluate at
trial start when the parameter's *declared* `ParameterType` in the plugin's
`info` is NOT `FUNCTION`. `disc_params`/`reference_angle`/`staircase_meta`
should be declared as `OBJECT`/`FLOAT`/`OBJECT` respectively (not `FUNCTION`)
in `PhysicsTrialPlugin.info.parameters` so a function assigned to them is
evaluated pre-trial, not invoked mid-trial. (MEDIUM-HIGH confidence — verified
via official jsPsych docs fetch, not Context7, since jsPsych's Context7 entry
was not queried; the fetched text directly confirms the behavior and caveat.)

### Pattern 2: Staircase update as a pure, mutation-free reducer

**What:** `stepStaircase(state, responseSide) -> newState`. Extracted directly
from the working reference implementation in `jspsych/disc-staircase-demo.html`
(`respond()`, lines ~244-264 of that file), which already encodes the exact
1-up/1-down convergence rule this phase needs:

```javascript
// Source: jspsych/disc-staircase-demo.html (prototype, already spec-approved
// per 07-CONTEXT.md's <deferred> pointer) — port to a pure reducer.
// side: 'cw' | 'ccw' — participant's reported exit side relative to the marker.
// Convergence: marker moves TOWARD the reported percept.
//   says CW  -> exit is CW of marker  -> marker overshot -> step DOWN (dir=-1)
//   says CCW -> exit is CCW of marker -> marker undershot -> step UP  (dir=+1)
const dir = (side === 'ccw') ? +1 : -1;
if (state.lastDir !== 0 && dir !== state.lastDir) {          // reversal
  reversals.push(state.offsetDeg);
  stepDeg = Math.max(minStepDeg, state.stepDeg / 2);          // halve, floor
}
lastDir = dir;
offsetDeg = state.offsetDeg + dir * stepDeg;
```

PSE bracket (also lifted from the demo, `pseEstimate()`): mean of the last
`k` (default 6) reversals. **This is a cheap runtime estimate for centering a
follow-up constant-stimuli pass in the hybrid procedure — it is NOT the
authoritative PSE.** The authoritative PSE is the cumulative-Gaussian MLE fit
(Gu's recipe, `p(x)=lam+Phi((x-m)/s)(1-2 lam)`), which CONTEXT explicitly
assigns to offline Python analysis. Do not port the MLE fit into JS for this
phase — there is no runtime need for it (no in-experiment adaptive step
depends on the fitted slope/lapse, only on reversal-based bracketing).

**Testability:** 100% Node-testable — `stepStaircase` takes/returns plain
objects, no DOM/CONFIG/jsPsych dependency. Mirrors `disc-geometry.js`'s
existing pure-function convention exactly.

### Pattern 3: Condition-cell interleaving via the existing shuffled-cycle idiom

**What:** `disc-trial-generator.js` already has the exact idiom needed —
`makeCycle(levels)` returns a closure that reshuffles-and-drains an array,
guaranteeing full coverage per cycle, and is **rng-neutral for single-element
arrays** (Fisher-Yates on one element is a no-op) — which is precisely why
every existing `*_levels` default is `[singleValue]` and adding a new
manipulation dimension with a single-element default costs zero rng draws.

**Apply the same idiom one layer up**, over *condition cells* rather than
trials: a "cell" is a tuple of condition-variable levels (e.g. `{egress_deg,
visible_post_collision_frames}`); each interleaved discrimination block gets
one staircase per cell, and a `makeCycle`-style function decides which cell's
staircase is exercised on each discrimination trial (full coverage of cells
per cycle, seeded, reproducible).

**Don't duplicate `makeCycle`/`shuffle` a third time uncritically** — they
already exist inline (module-private) in `disc-trial-generator.js` and again,
independently, inside `bias-sampler.js` (its own Fisher-Yates in
`sampleBiasLevels`). This repo's stated convention (see `disc-trial-generator.js`'s
own doc comment: "duplicated verbatim... to keep that Phase-4 file at zero
diff") is to **duplicate small pure helpers rather than refactor a stable
file's exports**, specifically to avoid touching already-shipped/tested
modules. Recommendation for the planner: duplicate a small `shuffle`/`makeCycle`
pair locally inside the new `staircase-bank.js` (consistent with existing
convention) rather than exporting from `disc-trial-generator.js` — the latter
is a lower-risk one-line change but breaks the repo's established "verbatim
duplicate, never touch a stable file" pattern documented in three places
already (`disc-trial-generator.js`, `distractor-generator.js` references). Flag
this as a planner judgment call, not a hard blocker either way.

### Anti-Patterns to Avoid

- **Reusing `CONFIG.DISC.seed`'s rng stream for staircase interleaving/jitter.**
  The trial-generator's rng is consumed in a strict, order-dependent sequence
  (spawn index -> jitter -> mass ratio -> egress -> overlap -> temporal ->
  moving mass -> speed factor -> [new N cycle] -> alpha/Gaussian draw). Staircase
  order/jitter must draw from its **own** `makeSeededRng(CONFIG.STAIRCASE.seed)`
  stream (mirroring how disc distractors already get their own separate stream
  in `generateDiscDistractors`, precisely so toggling them never perturbs the
  main trial rng). Sharing streams would make enabling/disabling the staircase
  reshuffle every other condition draw — the exact bug class Phase 6 already
  designed around twice (distractors, feedback bias).
- **Occluding on wall-clock ms instead of frames-since-collision for the N
  manipulation.** See Pitfall 1 below — this is the one place where the
  existing mechanism (`occlusion_ms`) is the *wrong* trigger for what N means
  in the resolved design.
- **Fitting the cumulative-Gaussian PSE in the browser at runtime.** Not
  needed (see Pattern 2) and adds a maintenance burden of keeping a JS MLE
  optimizer in sync with the Python one — CONTEXT's own analysis intent avoids
  this by design.
- **Binarizing the continuous click via a "dead zone."** Explicitly dropped in
  CONTEXT (`<response-mode-options>`); do not resurrect it for the
  discrimination block either — the discrimination response is a genuine binary
  choice already, not a projected continuous one.

## Don't Hand-Roll

| Problem | Don't build | Use instead | Why |
|---|---|---|---|
| Wrap-safe angle math for φ/PA/PV | a new atan2-wrapping helper | `angular.js::wrapAngle`/`angularError`/`angleLerp` (already exist, already tested) | Exactly the "wraparound trap" `angular.test.mjs` already regression-tests; a second implementation risks diverging |
| Seeded reproducibility | ad hoc `Math.random()` with a manual seed store | `bias-sampler.js::makeSeededRng` (mulberry32, same generator used everywhere else in this repo) | The seed/source-stamping contract (`*_seed`, `*_source` columns) is already established convention (`feedback_bias_seed`/`feedback_bias_source`); staircase should follow the identical naming/logging shape (`staircase_seed`/`staircase_source`) so analysis code that already expects this pattern generalizes |
| Standard-normal CDF (if ever needed for an in-JS sanity check) | a new erf approximation | `disc-geometry.js::gaussianCdf` (Abramowitz-Stegun, already precision-checked to ~1e-7) | Already exists, already used for the alpha-Gaussian calibration; reuse rather than re-derive |
| RT measurement (go-cue -> response) | a new timestamp/RT calculation | the existing `discGoCueTime`/`choice_rt` fields in `physics-trial.js::endTrial()`'s disc branch | Already computed as `nowMs - discGoCueTime`, agnostic to *what* ended the trial (click vs keypress) — just call the existing `endTrial()` from the new keydown handler |

**Key insight:** almost nothing needs building "from geometry up." The novel
work is (a) the staircase update/bank state machine itself (genuinely new,
~2 small pure modules) and (b) the wiring glue that lets a per-trial value
depend on runtime response history inside an otherwise-eager timeline
(jsPsych's documented dynamic-parameter mechanism, not custom-built).

## Common Pitfalls

### Pitfall 1: N ("post-collision visible frames") is not the same thing as `occlusion_ms`

**What goes wrong:** treating `visible_post_collision_frames` as "just another
value written into `CONFIG.DISC.occlusion_ms`" silently changes *what is being
manipulated*. Today, `physics-trial.js` transitions ANIMATING -> OCCLUDED on
**elapsed wall-clock time since animation start**:
```javascript
if (phase === PHASE.ANIMATING && (performance.now() - discAnimStartTime) >= CONFIG.DISC.occlusion_ms) {
  phase = PHASE.OCCLUDED;
}
```
This has no relationship to *when the collision happened* — a trial with a
long pre-collision approach and a trial with a short one both occlude at the
same fixed ms mark, so "N frames of post-collision visible motion" is not
actually what `occlusion_ms` controls today.

**Why it happens:** `occlusion_ms` was designed (Phase 6) as a single global
timing placeholder ("PLACEHOLDER — needs tuning to Long's ~0.87s"), not as a
per-trial, per-collision-relative quantity. Phase 7's N is a *different*,
condition-varying, frame-counted trigger.

**How to avoid:** add a second, config-gated occlusion trigger mode, e.g.
`CONFIG.DISC.occlusion_trigger: 'time' | 'post_collision_frames'` (default
`'time'` reproduces existing behavior exactly). When `'post_collision_frames'`,
occlude `N` frames after `discCollisionState.collided` first becomes true
(needs a new frame counter, e.g. `framesSinceCollision`, incremented once per
ANIMATING-loop tick after collision, compared against
`trial.disc_params.visible_post_collision_frames`). `N` itself flows from a
new `visible_post_collision_frames_levels` cycle in `disc-trial-generator.js`
(appended after the existing cycles, single-element default `[someN]` to stay
rng-neutral) into `disc_params`, exactly like every other condition level.

**Warning signs:** if the planner's tasks only mention "wire N into
`occlusion_ms`," that's this pitfall; check for the frame-counter/trigger-mode
addition explicitly.

### Pitfall 2: `trial_index` vs `disc_trial_index`/`task_trial` — now with a second join dimension (block)

**What goes wrong:** jsPsych overwrites `trial_index` with its own
monotonically-increasing global counter across the *entire* timeline
(instructions, sliders, feedback, every block) — already a known trap the
disc schema solves via `disc_trial_index`/`task_trial` (explicitly documented
in `DISC_DATA_SCHEMA.md`). Phase 7 adds a **second axis** — with two blocks
(discrimination then continuous), `task_trial` values will *repeat* across
blocks (block 1 trial 0, block 2 trial 0) unless `block_index` is logged and
used as part of the join key.

**Why it happens:** the existing single-block disc code never needed a block
dimension; extending to `CONFIG.DISC.blocks` reintroduces exactly the
ambiguity `disc_trial_index` was invented to solve, one level up.

**How to avoid:** log `block_index` on every row (physics_trial, feedback [if
any], and confidence-slider rows) and treat the join key as
`(block_index, task_trial)`, not `task_trial` alone. `createConfidenceSlider`
currently takes only `trialIndex` — extend its signature (or the caller) to
merge in `block_index` via the existing `data: {...}` merge pattern already
used for `is_example` (`node.data = { ...node.data, is_example: true }`).

### Pitfall 3: reference-tick jitter must be schedule-time, not draw-time random

**What goes wrong:** the demo prototype only needs to *look* natural; a
production implementation that calls `Math.random()` inside the render loop
for jitter breaks reproducibility (a fixed seed would no longer replay an
identical schedule, violating the CONTEXT's reproducibility contract).

**Why it happens:** it's tempting to add "a little visual jitter" directly in
`disc-arena.js`'s new tick-rendering function, since that's where the demo put
it conceptually (rendering code).

**How to avoid:** bake `reference_jitter` into the *schedule* (staircase-bank
or constant-stimuli generation, using the staircase's own `makeSeededRng`
stream) and pass the already-jittered final angle down to rendering as a plain
number. Log the jitter component (`reference_jitter`) separately per the
CONTEXT's data-schema section, purely for transparency/debugging.

### Pitfall 4: keyboard listener scope — don't let it leak into rect mode or the continuous disc path

**What goes wrong:** a naively-global `document.addEventListener('keydown',
...)` for CW/CCW response would fire during rect trials, continuous disc
trials, instructions, or the confidence slider (which itself has no keyboard
handler currently, only the slider's pointer/keyboard-drag) — polluting
`e.key` handling or double-firing.

**Why it happens:** `physics-trial.js` currently only wires **canvas**
mouse listeners (`canvas.addEventListener(...)`), scoped naturally to this
trial's own element and torn down in `endTrial()`. A keyboard listener has no
such natural DOM scoping since keyboard events don't target the canvas.

**How to avoid:** attach the keydown listener only when
`trial.arena_mode === 'disc' && trial.response_mode === 'discrimination'`
(same gating condition as everywhere else in this phase), attached in the same
place the mouse listeners are attached and explicitly removed in `endTrial()`
alongside `canvas.removeEventListener(...)` — do not rely on canvas focus.

### Pitfall 5: no feedback on discrimination trials must not silently break the existing feedback-trial wiring

**What goes wrong:** `experiment.js`'s current per-trial loop
unconditionally calls `createDiscFeedbackTrial(...)` whenever
`CONFIG.FEEDBACK.enabled`. The resolved design says discrimination trials get
**no feedback** ("Correct" is contested; scoring is ill-posed). If the block
loop is generalized without branching on block mode, discrimination trials
would get a feedback node anyway.

**How to avoid:** gate the `createDiscFeedbackTrial(...)` push on
`blockConfig.mode !== 'discrimination'` (or an explicit `blockConfig.feedback`
boolean per the CONTEXT's config sketch), not solely on
`CONFIG.FEEDBACK.enabled`. The confidence slider still runs on both block
types per the resolved design.

## Code Examples

### Existing choice_rt computation (reuse verbatim, disc branch of `endTrial()`)
```javascript
// Source: jspsych/src/plugins/physics-trial.js (existing, unmodified)
choice_rt: discGoCueTime === null ? null : nowMs - discGoCueTime,
```
This line already computes exactly the RT metric the DDM needs, and does not
care whether the response that triggered `endTrial()` was a rim click or a
keypress — the discrimination path only needs to call the same `endTrial()`.

### Existing PA/PV availability at generation time (reuse verbatim)
```javascript
// Source: jspsych/src/utils/disc-trial-generator.js (existing, unmodified)
trials.push({
  // ...
  pv_exit_angle: pvSim.exit_angle,
  pa_exit_angle: paSim.exit_angle,
  collision_frame: pvSim.collision_frame,
  exit_frame: pvSim.exit_frame,
  // ...
});
```
The staircase's "centered on the PA<->PV midpoint" requirement is a read of
`(dt.pa_exit_angle, dt.pv_exit_angle)` via `angleLerp`/`wrapAngle`, no new
simulation needed.

### Existing shuffled-cycle idiom to mirror for condition cells
```javascript
// Source: jspsych/src/utils/disc-trial-generator.js (existing, unmodified)
// single-element level array = rng-neutral no-op (Fisher-Yates on 1 element)
function makeCycle(levels) {
  let order = [];
  let pos = 0;
  return function next() {
    if (pos >= order.length) {
      order = shuffle([...levels], rng);
      pos = 0;
    }
    return order[pos++];
  };
}
```

### Reference-tick rendering geometry (port from the prototype)
```javascript
// Source: jspsych/disc-staircase-demo.html, drawRimBar() (prototype; port
// into disc-arena.js as an exported, norm-unit function using
// normToPixel/normSizeToPixel like renderDisc does, rather than raw px math)
function drawRimBar(phi) {
  const len = +els.arc.value;              // tick length
  const a = toPx(phi, R - 1), b = toPx(phi, R - len);  // inward from rim
  // stroke a short line from a to b — NOT a full diameter, NOT an arc
}
```

## State of the Art

| Old approach | Current approach | When changed | Impact |
|---|---|---|---|
| Single-block disc timeline, one implicit response mode (continuous rim click) | `CONFIG.DISC.blocks` ordered list, per-block `mode` | This phase | `experiment.js`'s disc-block builder must be factored into a per-block helper; default `blocks` config must reproduce today's single continuous block exactly |
| Occlusion trigger = fixed ms since animation start | + a frame-counted, post-collision trigger mode | This phase | New state (`framesSinceCollision`) in `physics-trial.js`'s disc branch; existing `'time'` mode stays default and byte-identical |

**Deprecated/outdated:** nothing existing is deprecated — Phase 7 is purely
additive on top of Phase 6, per the standing constraint.

## Open Questions

1. **Should discrimination response be keyboard-only, or also support two
   large invisible click zones (CW half / CCW half of the arena)?**
   - What we know: CONTEXT and the demo both use keyboard/button (`ArrowLeft`/
     `ArrowRight` or on-screen buttons); the existing rim-click path is
     mouse-based, so a click-based binary response would reuse
     `isClickInResponseZone`-style geometry instead of a new keydown listener.
   - What's unclear: CONTEXT doesn't lock the input modality, only that it's
     binary CW/CCW.
   - Recommendation: default to keyboard (simplest, avoids any accidental
     overlap with the rim-click geometry used by the continuous mode, and
     matches the working prototype); make the two response keys
     (`CONFIG.STAIRCASE.response_keys`) config-driven per the toolbox mandate,
     and leave a two-zone click alternative as a documented but unbuilt option.

2. **Exact shape of `staircase_meta` / condition-cell key.**
   - What we know: the condition axes are `egress_levels` (existing) and
     `visible_post_collision_frames_levels` (new); CONTEXT also lists
     mass_ratio_k/speed_factor/distractor load as optional secondary axes each
     could carry its own PSE.
   - What's unclear: whether the MVP factorial is just `{egress, N}` or needs
     to admit an arbitrary subset per the toolbox mandate ("any subset of the
     manipulation menu as the condition factorial, via level arrays").
   - Recommendation: design `staircase-bank.js`'s cell-key function generically
     over a config-supplied list of axis names (e.g.
     `CONFIG.STAIRCASE.condition_axes = ['egress_deg',
     'visible_post_collision_frames']`), reading those fields off each
     generated trial rather than hardcoding exactly two axes — this is what the
     "no plan may hardcode a stimulus set... condition list" mandate requires.

3. **Hybrid procedure (bracket-then-constant-stimuli) trigger condition.**
   - What we know: CONTEXT recommends "a short adaptive run to bracket each
     PSE, then constant stimuli placed around it," selectable via
     `CONFIG.STAIRCASE.method`.
   - What's unclear: the exact reversal-count or trial-count threshold at
     which a cell switches from adaptive to constant-stimuli sampling within
     a single block.
   - Recommendation: expose it as `CONFIG.STAIRCASE.hybrid_switch_reversals`
     (or `_trials`), defaulting to a value that reproduces "pure adaptive"
     when set very high — keep the switch logic inside `staircase-bank.js` so
     it's testable independent of jsPsych wiring.

## Sources

### Primary (HIGH confidence)

- `jspsych/src/plugins/physics-trial.js` — full read; PHASE state machine,
  disc-mode branch, `endTrial()` disc schema, `choice_rt`/`discGoCueTime`,
  mouse-listener attach/detach pattern, `createConfidenceSlider`
- `jspsych/src/plugins/disc-arena.js` — full read; `renderDisc`,
  `clickToExitAngle`, `isClickInResponseZone`, response-zone gating
- `jspsych/src/utils/disc-trial-generator.js` — full read; `generateDiscTrials`,
  `makeCycle`/`shuffle`, PA/PV shadow-sim fields, rng-stream ordering
- `jspsych/src/utils/disc-geometry.js` — full read; `spawnAngle`,
  `checkDiscExit`, `exitAngle`, `criticalAlpha`, `gaussianCdf`,
  `calibrateSigma`
- `jspsych/src/utils/disc-physics.js` — full read; `stepDiscFrame`,
  `simulateDiscTrial`, one-shot collision latch, distractor stepping
- `jspsych/src/utils/angular.js` — full read; `wrapAngle`, `angularError`,
  `angleLerp`
- `jspsych/src/utils/bias-sampler.js` — full read; `makeSeededRng`,
  `sampleFeedbackBias`, `sampleBiasLevels`, seed/source logging convention
- `jspsych/src/config.js` — full read; `CONFIG.DISC`, `CONFIG.FEEDBACK`,
  `CONFIG.TRIAL_START`, `CONFIG.DVA`
- `jspsych/src/experiment.js` (lines 330-565, plus `resolveRuntimeBias`) —
  disc-block timeline assembly, instruction loop, `makeDiscParams`,
  `discFeedbackGeometry`
- `jspsych/DISC_DATA_SCHEMA.md` — full read; row schemas, join-key
  (`task_trial`/`disc_trial_index`) trap, porting checklist
- `jspsych/disc-staircase-demo.html` — full read; working prototype of the
  discrete rim-bar discrimination + 1-up/1-down staircase (source of the
  ported update-rule and rendering geometry)
- `.planning/phases/07-adaptive-staircase/07-CONTEXT.md` — full read; locked
  design, toolbox mandate, resolved design, data-schema additions
- `tests/angular.test.mjs`, `.planning/phases/06-radial-arena-config/06-02-PLAN.md`,
  `06-02-SUMMARY.md`, `06-03-SUMMARY.md` — Node test conventions (`node --test`
  bare-invocation quirk on this Windows/Node v22.14.0 environment; `*.test.mjs`
  naming; pure-module testability pattern)

### Secondary (MEDIUM confidence)

- jsPsych 8.x official docs, "Dynamic Parameters" page (WebFetch) — confirmed
  function-valued trial parameters evaluate at trial start and can read
  `jsPsych.data.get()`; confirmed the `ParameterType.FUNCTION` caveat. Not
  cross-checked against a second source, but this is a stable, long-documented
  jsPsych feature and the local `package.json` pins `jspsych: ^8.2.3`, matching
  the docs version fetched.

### Tertiary (LOW confidence)

- None used as a basis for any recommendation above; all findings trace to
  either this repo's own code or the jsPsych official docs.

## Metadata

**Confidence breakdown:**
- Codebase touchpoints / insertion points: HIGH — every claim traces to a
  direct file read in this repo.
- Staircase/psychometric machinery scope (runtime vs offline split): HIGH —
  directly follows CONTEXT's explicit resolution, cross-checked against the
  working demo prototype's own (intentionally lightweight) PSE estimate.
- jsPsych dynamic-parameter mechanism: MEDIUM-HIGH — verified against official
  docs via WebFetch (not Context7); single source, but matches the pinned
  jsPsych major version and is a long-stable, widely-used feature.
- N/occlusion-trigger pitfall: HIGH — derived directly from reading the exact
  occlusion-transition conditional in `physics-trial.js`.

**Research date:** 2026-07-13
**Valid until:** ~30 days (stable, internal-codebase-grounded research; not
tied to a fast-moving external dependency) — but should be re-checked if
`physics-trial.js`'s disc branch or `disc-trial-generator.js` are modified by
any phase landing between now and planning.
