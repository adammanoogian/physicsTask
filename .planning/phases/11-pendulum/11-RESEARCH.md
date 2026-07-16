# Phase 11: Pendulum / Oscillation - Research

**Researched:** 2026-07-16
**Domain:** Analytic closed-form SHM generator + reuse of a dormant precomputed-replay code path in `physics-trial.js`
**Confidence:** HIGH (all claims below are grounded in direct reads of this repo's own source — `constants.js`, `PhysicsEntity.js`, `physics-trial.js`, `registry.js`, `bounce.js`, `projectile.js`, `scenario-arena.js`, `experiment.js`, `feedback-trial.js`, `coordinates.js` — plus `.planning/research/PITFALLS.md` Pitfall 8 and `.planning/research/FEATURES.md`'s Pendulum section, which this document extends rather than repeats)

## Summary

Phase 11 has two genuinely hard parts, and this research resolves both concretely:

1. **The unit-conversion derivation** (PEND-02, success criterion 1). The engine's `mapGravity = realGravity/(100*fps)` convention (`constants.js:16`, `PhysicsEntity.js:62`) is a per-frame, pre-scaled velocity increment baked for Euler integration — it is **not usable, and not needed**, for an analytic closed-form generator. The correct move (confirmed against the codebase's own coordinate-system split, `coordinates.js`'s "PsychoPy height units" norm space vs. pixel space) is to **fully decouple physical time/frequency (SI units: seconds, m/s²) from display geometry (norm units, [-0.5, 0.5] height-space)**. Physical length `L` (meters) feeds `ω = √(g/L)` only; a separate, independent `L_norm` (height units) feeds the on-screen rod length. They are connected by nothing but an arbitrary rendering choice — never by the engine's `mapGravity`/100 scale factor. This sidesteps Pitfall 8 entirely rather than solving its stated "reconstruct the formula from mapGravity" trap.

2. **Reusing the "dormant precomputed path_data replay branch."** Direct code reading confirms this branch is real, currently exercised only by Michotte (rect arena, `mode: 'precomputed'`, `delegate: null`), and is architecturally independent of the `mode === 'live'` delegate branch bounce/projectile use. It is usable for a live-generated (not CSV-loaded) frame array with **zero changes** to its core read logic. However, direct code reading also found **two real, load-bearing gaps** in `physics-trial.js` that block combining this branch's array-replay with Bouncing/Projectile's `delegate` render/click mechanism (needed because Pendulum wants a custom rod+pivot render and a free-2D-click endpoint, not Michotte's two-ball-image + fixed bottom `CATCH_ZONE`). Both gaps are one-line, additive, zero-regression-risk fixes to `physics-trial.js`, detailed below with exact line numbers. This is the single biggest planning unknown the task asked to nail down, and it is now fully resolved: a small adapter patch is required, its shape is known, and its blast radius is proven to be nil for every existing scenario.

**Primary recommendation:** Build `scenarios/pendulum.js` as a pure function `computeThetaFrame(frame, params)` (single parameterized function per PEND-04) that always evaluates through the same pre/post-occlusion piecewise formula (never short-circuits at `period_mult=1`), write bob `(x,y)` into `path_data.ax/ay` (NOT `bx/by` — see Render/Click Architecture below), leave `bx/by` all-NaN, set `mode: 'precomputed'`, `arena_mode: 'rect'`, and give Pendulum its own `delegate = { render: renderPendulumFrame, isClickInArena }` reusing `isClickInArena` from `scenario-arena.js` unchanged and a new `renderPendulumFrame` (rod + pivot + bob). Apply the two `physics-trial.js` one-line fixes as a Plan 1 task before wiring the scenario in.

## Unit-Conversion Derivation

**This section is the literal artifact success criterion 1 requires: "A written unit-conversion derivation... documented before the generator is implemented."** It is written to be embedded directly into `scenarios/pendulum.js` as a header comment, mirroring the "show your unit conversion" discipline `PhysicsEntity.js:61-68` already models for `mapGravity`.

### Why `mapGravity` cannot be reused

```
// constants.js:14-16
REAL_GRAVITY = 9.8            // m/s²
fps = 60
MAP_GRAVITY = REAL_GRAVITY / (100 * fps)   // = 0.0016333... "world-units"/frame
```

`MAP_GRAVITY` is a **per-frame velocity increment** for Euler integration where velocity itself is already expressed in world-units/frame (`vy -= gravityY` each frame, `PhysicsEntity.js:109`). It has silently absorbed two unrelated scale factors at once: an implicit "1 world-unit ≈ 100 m" spatial scale, and the `1/fps` temporal discretization. Reverse-engineering "real seconds" and "real meters" back out of this constant is exactly the trap Pitfall 8 describes (off by `~100*fps` or `~√fps` depending which conversion is missed) — and reconstructing it correctly is unnecessary extra work with no benefit, because Pendulum's geometry does not need to share the engine's implicit spatial scale at all (Pendulum has no gravity-driven vertical fall to keep dimensionally consistent with Bouncing/Projectile's engine box — it is a standalone analytic function).

### The decoupled convention (recommended, and the only one this research found practicable)

Define **two independent length quantities that must never be conflated**:

| Symbol | Units | Role | Typical value |
|---|---|---|---|
| `L` | meters (real-world SI) | Feeds `ω = √(g/L)` — the physics | 0.5 – 2.0 m (plausible desk/room pendulum) |
| `L_norm` | height units (norm space, `coordinates.js`) | Rod length on screen, feeds `(x,y) = pivot + L_norm·(sin θ, −cos θ)` | 0.25 – 0.35 (fits inside the ~1.0-tall canvas) |

They are connected by **nothing but an arbitrary rendering choice** — this is the deliberate fix for Pitfall 8's stated warning sign ("if the same numeric value is used for both a world-unit position offset... and the formula's `L`, that's a sign no conversion happened"): here they are *never* the same numeric value, and are never derived from one another. `g = 9.8` m/s² (real SI, matching `constants.js`'s own `REAL_GRAVITY` value — reuse the literal `9.8`, mirroring how `bounce.js`/`projectile.js`'s `base_gravity: 9.8` config default already duplicates `REAL_GRAVITY` as an independent config literal rather than importing it; same convention, not a new one).

### Formulas

```
ω_real   = √(g / L)                          [rad/s]
T_real   = 2π / ω_real  =  2π·√(L/g)          [s]
ω_frame  = ω_real / fps                       [rad/frame]   (fps = 60, engine/constants.js)
frames_per_period = 2π / ω_frame = fps · 2π · √(L/g)
```

`θ(frame) = θ₀ · cos(ω_frame · frame + φ)` — this is `θ(t) = θ₀cos(√(g/L)·t)` from PEND-01 with `t` substituted by `frame/fps` and the frequency pre-converted to rad/frame so the generator does zero per-frame division work.

**Bob position** (norm space, y+up per `coordinates.js:6-24`; θ=0 ⇒ bob hangs straight down from pivot):

```
x_norm(frame) = pivot_x + L_norm · sin(θ(frame))
y_norm(frame) = pivot_y − L_norm · cos(θ(frame))
```

### Hand-computed sanity vectors (the test oracle for success criterion 1)

| L (m) | ω_real (rad/s) | T_real (s) | frames_per_period = fps·2π·√(L/g) |
|---|---|---|---|
| 0.5 | 4.4272 | 1.4192 | **85.15** |
| 0.75 | 3.6148 | 1.7382 | **104.29** |
| 1.0 | 3.1305 | 2.0071 | **120.43** |
| 2.0 | 2.2136 | 2.8385 | **170.31** |

(Computed directly: `T = 2π√(L/g)`, `frames = 60·T`. Verified by script, not by hand-arithmetic transcription error — see Metadata.)

**Recommended generator default:** `L = 0.75 m` → `frames_per_period ≈ 104.3` frames. With `max_frames` in the 90–150 range (matching Bouncing's 90 and Projectile's 120, `config.js:424,455`), this shows roughly one full period per trial — long enough to be recognizably a pendulum, short enough to fit the platform's existing trial-length convention.

The test asserts the GENERATOR's own measured `frames_per_period` (e.g., counting frames between successive same-direction zero-crossings, or simply checking `θ(frame)` against the closed form at a few sampled frames) is within a stated tolerance (e.g. 1%, since this is an exact analytic formula, not an Euler-integrated approximation — tolerance only needs to absorb floating-point/frame-quantization, not integration error) of the hand-computed `frames_per_period` above.

## `period_mult` Direction — Resolved (and a documented source conflict)

**Conflict found:** `.planning/research/PITFALLS.md` Pitfall 8 states the formula as `ω' = period_mult⁻¹ · ω` (i.e. `period_mult=2` → ω halves → **period doubles**). `.planning/ROADMAP.md` Phase 11 success criterion 3 states literally: *"a test confirms `period_mult=2` **halves** the period while amplitude is unchanged."* These are opposite directions for the same knob. REQUIREMENTS.md's PEND-02 text ("applied to angular frequency, never to L or g directly") is directionally silent — it doesn't resolve the conflict, it only fixes which physical quantity the knob touches, not the sign.

**Resolution for planning:** ROADMAP's success criterion is the authoritative, testable acceptance gate for this phase (it is what a plan's verification step will literally assert against). This research adopts:

```
ω_V = period_mult · ω_G          (period_mult multiplies angular frequency directly)
⇒ T_V = T_G / period_mult        (period_mult=2 → period HALVES; period_mult=0.5 → period DOUBLES)
```

This is still "applying period_mult to the angular frequency, never to L or g" (satisfies PEND-02's literal wording and Pitfall 8's stated intent) — only the multiplicative direction differs from Pitfall 8's specific worked formula. **Flag this explicitly to the user/planner as a ratified-but-conflicting-source decision**, not a silent override: PITFALLS.md's own worked formula is inverted relative to what ROADMAP's own success criterion demands, and this research is choosing ROADMAP over PITFALLS.md because ROADMAP's phrasing is the literal PASS/FAIL test text.

**Test vector** (L=1.0m baseline, `frames_per_period ≈ 120.43`):
- `period_mult = 1` (neutral): frames_per_period ≈ 120.43
- `period_mult = 2`: frames_per_period ≈ **60.2** (halved)
- `period_mult = 0.5`: frames_per_period ≈ **240.9** (doubled)

## Piecewise Splice Construction (G/V paired rollout)

**The problem this section solves:** if G and V each independently evaluate `θ(t) = θ₀cos(ω_G t)` / `θ₀cos(ω_V t)` from `t=0`, they diverge from frame 1 onward — **visible before occlusion**, which breaks the registry's occlusion convention (`registry.js:15-29`: "the physics simulation runs to completion first... occlusion only decides what the participant is ALLOWED TO SEE of an already-determined trajectory" — an already-visibly-different trajectory pre-occlusion is exactly the failure mode Projectile's own research flagged for `drift_accel`, and the identical failure mode applies here for `period_mult`).

**Construction:** let `k = occlusion_onset_frame`, `t_k = k/fps`. G is the single, unbroken formula for its entire rollout (`ω_G` never changes):

```
θ_G(frame) = θ₀ · cos(ω_G · frame/fps)          for all frame in [0, end_frame]
```

V is **identical to G** for `frame ≤ k` (shared prefix — literally evaluate the same closed form with the same inputs; this is not "should numerically agree," it's the same deterministic expression called twice, which is bit-identical in IEEE-754 with no accumulated iterative drift, unlike Euler stepping). At `frame = k`, compute G's instantaneous angle and angular velocity:

```
θ_k  = θ₀ · cos(ω_G · t_k)
θ'_k = −θ₀ · ω_G · sin(ω_G · t_k)        (continuous-time dθ/dt, rad/s)
```

For `frame > k`, V evolves at the NEW angular frequency `ω_V = period_mult · ω_G`, using the general solution of `θ'' = −ω_V²θ` matched to `(θ_k, θ'_k)` at the splice (standard SHM position+velocity matching — no `sqrt`/`atan2` needed):

```
τ = (frame − k)/fps
θ_V(frame) = θ_k · cos(ω_V · τ)  +  (θ'_k / ω_V) · sin(ω_V · τ)          for frame > k
```

**Why this guarantees θ=0 (period_mult=1) bit-exactness (PEND-04) without float-fragility:** do **not** special-case `period_mult=1` to skip the splice arithmetic. Implement ONE pure function, e.g. `pendulumTheta(frame, {theta0, omegaG, k, periodMult, fps})`, that always runs the two-branch (`frame ≤ k` / `frame > k`) computation above, including the `sin`/`cos` splice re-derivation for `frame > k`, **for both G and V**. G is generated by calling this function with `periodMult = 1`; V is generated by calling it with `periodMult = actualTheta.period_mult`. When a trial's drawn `period_mult` happens to be `1` (the θ=0 control condition), V's call has **exactly the same arguments** as G's call — same pure function, same inputs, same IEEE-754 output, guaranteed bit-identical by determinism, not by algebraic cancellation. (The algebra *does* independently confirm `θ_V(frame) ≡ θ_G(frame)` when `ω_V=ω_G` via the cosine angle-addition identity — useful as a correctness check on the formula's derivation — but bit-exactness for the test should be argued from same-function/same-input determinism, exactly how `bounce.js`/`projectile.js` already achieve their own θ=0 bit-exactness by calling `simulateBounceTrial`/`simulateProjectileTrial` with `neutralTheta` for G and `actualTheta` for V through the identical code path.)

```js
// scenarios/pendulum.js sketch (single parameterized function, PEND-04)
function pendulumTheta(frame, { theta0, omegaG, occlusionOnsetFrame: k, periodMult, fps }) {
  const t = frame / fps;
  if (frame <= k) {
    return theta0 * Math.cos(omegaG * t);
  }
  const tk = k / fps;
  const thetaK  = theta0 * Math.cos(omegaG * tk);
  const dThetaK = -theta0 * omegaG * Math.sin(omegaG * tk); // rad/s
  const omegaV = periodMult * omegaG;
  const tau = t - tk;
  return thetaK * Math.cos(omegaV * tau) + (dThetaK / omegaV) * Math.sin(omegaV * tau);
}
// G = frames.map(f => pendulumTheta(f, { ...params, periodMult: 1 }))
// V = frames.map(f => pendulumTheta(f, { ...params, periodMult: actualPeriodMult }))
```

## Occlusion / Endpoint / Reveal Semantics

- **NaN convention, not a separate onset-frame runtime check.** Unlike Bouncing/Projectile (which use `occlusion_onset_frame`/`end_frame` trial params consumed live by the delegate stepping loop, `physics-trial.js:939-973`), the truly-precomputed branch Pendulum reuses (`physics-trial.js:1039-1075`) has **no** live occlusion logic at all — visibility is baked directly into the array via `NaN` (per the plugin's own doc comment, `physics-trial.js:68`: "NaN values indicate occlusion"). The generator must therefore write `path_data.ax[frame] = NaN` for every `frame` in `(occlusion_onset_frame, end_frame)`, leaving frames `[0, occlusion_onset_frame]` as real coordinates.
- **Array length = `end_frame`.** `totalFrames = trial.path_data.ax.length` (`physics-trial.js:391`) drives the ANIMATING→PREDICTING auto-transition (`physics-trial.js:1047-1069`). Build the array with exactly `end_frame` entries (valid indices `0..end_frame-1`) so the last array entry is itself `NaN` — this avoids a one-frame "flash" of the bob becoming visible again right before PREDICTING starts.
- **"Reveal" is not a literal re-appearance during the trial.** Confirmed by reading Bouncing's identical pattern (`physics-trial.js:952-963`): the ball stays hidden through OCCLUDED and PREDICTING; the "true" position is captured *internally* and only shown later as a ghost-ball on the separate feedback screen (`feedback-trial.js`, already scenario-agnostic via `createScenarioFeedbackTrial`). Pendulum should follow this exactly: no visual reveal inside `physics-trial.js` itself.
- **`pv_endpoint`/`pa_endpoint` must come from the generator, not from `physics-trial.js`'s built-in NaN backward-scan.** The precomputed branch's own `trueEndpointX/Y` capture (`physics-trial.js:1057-1064`) scans backward through `path_data.bx` specifically, for the *last non-NaN* value — which, for Pendulum, would be the bob's **last visible pre-occlusion position** (θ at `occlusion_onset_frame`), not the position at `end_frame`/reveal. This is a real semantic mismatch, but it is **not a bug that needs fixing**, because `feedback-trial.js`'s `createScenarioFeedbackTrial` consumes `pv_endpoint_x/y`/`pa_endpoint_x/y` from the jsPsych trial-node `data:` field (generator-supplied), exactly as `experiment.js` already threads `{ pv_endpoint: bt.pv_endpoint, pa_endpoint: bt.pa_endpoint }` for Bouncing/Projectile (`experiment.js:774,789` / `860,875`) — bypassing `physics-trial.js`'s own scan entirely. Pendulum's generator should compute `G`'s and `V`'s bob `(x,y)` at `end_frame` directly (via `pendulumTheta(end_frame, {...})` → the `(x,y)` conversion) and pass those as `pa_endpoint`/`pv_endpoint` the same way. The plain `true_endpoint_x/y` column `physics-trial.js` emits on its own (`physics-trial.js:718-719`) is a legacy/informational field only — leave it as whatever the NaN-scan produces; nothing downstream depends on it for Pendulum.
- **Response geometry:** free 2D click anywhere in the arena, reusing `isClickInArena` from `scenario-arena.js` **unchanged** (it is generic rectangle-hit-test math, not ball-specific) — exactly the mechanism Bouncing/Projectile already use for their continuous-endpoint DV, confirmed consistent with the LOCKED continuous-endpoint decision (Pittenger's rating DV deferred). Scoring reuses the existing Euclidean pv/pa-endpoint feedback machinery unchanged.

## Render/Click Architecture — The Central Planning Unknown, Resolved

Direct reading of `physics-trial.js`'s three per-frame dispatch sites (position computation, render, click hit-test) shows they are **not uniformly gated the same way**, and this asymmetry is exactly what makes "delegate + precomputed-mode" a new (currently unexercised) combination:

| Site | Line(s) | Gate | Behavior |
|---|---|---|---|
| Position computation | 927 (`else if (trial.mode === 'live' && liveEntities)`) | `mode==='live'` (delegate branch nested inside, 928) | Pendulum (`mode:'precomputed'`) never enters here — falls to the `else` precomputed-array-read branch (1039) regardless of `delegate`. **This is correct and needs no change.** |
| Render | 498 (`if (delegate != null) { delegate.renderBounceFrame(...) }`) | `delegate != null` **only** — mode-agnostic | Fires for Pendulum too (delegate will be non-null). **Two bugs here, see below.** |
| Click hit-test (`getClickedName`) | 548 (`if (delegate != null) { delegate.isClickInArena(...) }`) | `delegate != null` **only** — mode-agnostic | Fires for Pendulum too. **No bug** — `isClickInArena` takes only click coords, never touches `liveEntities`. |
| Click → endTrial | 1145 (`if (delegate != null) { ... }`) | `delegate != null` **only** — mode-agnostic | Same as above — **no bug**. |
| WAITING→ANIMATING launch-click radius | 1107-1109 | `(trial.arena_mode === 'disc' \|\| delegate != null) ? liveEntities[0].radius : radiusA` | **Bug** — dereferences `liveEntities[0]` when `delegate != null` regardless of whether `liveEntities` was ever built. |

Because render/click dispatch is keyed on `delegate != null` alone (not on `mode`), a scenario **can** have a custom delegate render/click surface while using `mode: 'precomputed'` position data — this is the key finding that resolves the task's central unknown. It has just never been exercised before (Bouncing and Projectile are both `mode:'live'`, so `liveEntities` has always been non-null whenever `delegate != null`, masking these two gaps).

### The two concrete gaps and their minimal fixes

**Gap 1 — `physics-trial.js:502-508`, render's delegate branch:**
```js
// Current (breaks when liveEntities is null, i.e. mode !== 'live'):
delegate.renderBounceFrame(ctx, cw, ch, {
  showBall: showBalls,
  ballNormX: axNorm,
  ballNormY: ayNorm,
  ballDiameter: liveEntities[0].diameter,   // <-- throws: liveEntities is null
  ballImage: imgA,
});
```
Two changes needed, both additive/backward-compatible:
1. Rename the hardcoded call from `delegate.renderBounceFrame` to a generic `delegate.render` (a property-key rename in the descriptor object, zero behavior change for Bouncing/Projectile — `bounce.js`/`projectile.js`'s `delegate: { buildBounceEntities, renderBounceFrame, isClickInArena }` becomes `delegate: { buildBounceEntities, render: renderBounceFrame, isClickInArena }`). Needed because Pendulum's renderer is a *different* function (rod+pivot+bob, not a single ball) — the call site must not be hardcoded to `renderBounceFrame`'s name.
2. Guard `ballDiameter`: `liveEntities ? liveEntities[0].diameter : trial.cue_size_a` (falls back to the already-existing generic `cue_size_a` trial param, used by the plain rect path for exactly this purpose today). Zero regression: `liveEntities` is always truthy for every existing delegate consumer (Bouncing/Projectile, both `mode:'live'`).
3. Widen the passed state object to include pivot coordinates so `renderPendulumFrame` can draw the rod — additive extra keys (`pivotNormX`, `pivotNormY`), silently ignored by `renderBounceFrame` since it destructures only the keys it needs.

**Gap 2 — `physics-trial.js:1107-1109`, WAITING launch-click radius:**
```js
// Current:
const launcherRadius = (trial.arena_mode === 'disc' || delegate != null)
  ? liveEntities[0].radius
  : radiusA;
// Fix (strictly narrower condition, same result for every existing caller):
const launcherRadius = liveEntities ? liveEntities[0].radius : radiusA;
```
`liveEntities` is truthy for disc mode (always built) and for `mode==='live'` delegate scenarios (Bouncing/Projectile) — identical behavior preserved for both. Only the previously-impossible `delegate != null && liveEntities === null` combination (Pendulum) changes, from a guaranteed crash to a correct `radiusA`-based hit-test against the precomputed-array bob position (`trial.cue_size_a`/2, already used for the plain rect path's Ball A hit-test) — this is dead code today (unreachable), so this is a strict bugfix with zero regression surface, not a behavior change to any shipped path.

**Both fixes are one-line-each, additive, and provably zero-risk for Bouncing/Projectile/Michotte/disc** because the new branch they enable was previously unreachable. Recommend landing this as an early Plan-1 task, verified by a small physics-trial-plugin-level test asserting the fix doesn't alter Bouncing/Projectile behavior (rerun their existing `bounce-timeline.test.mjs`/`projectile-timeline.test.mjs`) plus a new Pendulum-specific smoke test exercising exactly this combination.

### Path-array slot mapping — A/B choice matters and is easy to get backwards

`render()`'s delegate branch reads `ballNormX: axNorm, ballNormY: ayNorm` — **Ball A's slot, not B's.** But the precomputed branch's own `trueEndpointX/Y` NaN-backward-scan (line 1058) is hardcoded to `trial.path_data.bx`/`by` — **Ball B's slot.** These are two different slots read by two different pieces of logic. Since Pendulum's render path depends on the A slot (per the render call site above) and does NOT depend on physics-trial.js's own B-slot NaN-scan (per the Occlusion/Endpoint section above — `pv_endpoint`/`pa_endpoint` come from the generator via `data:`, not from this scan):

**Put the bob trajectory in `path_data.ax/ay`. Leave `path_data.bx/by` entirely `NaN` for the trial's whole length** (harmless — never read by the delegate render/click paths, and its only consumer, the legacy `true_endpoint_x/y` column, is informational-only for Pendulum). `path_data.bx`/`by` must still be arrays of the same length as `ax`/`ay` (all-NaN) since nothing currently guards against a length mismatch.

### New render function needed — `renderBounceFrame` cannot be reused as-is

`scenario-arena.js`'s `renderBounceFrame` (lines 69-88) draws exactly one image at one position — no rod, no pivot. Pendulum needs a **new** function (e.g. `renderPendulumFrame`, placed alongside `renderBounceFrame` in `scenario-arena.js`, or a new sibling module — either is fine architecturally, `scenario-arena.js` is not scenario-name-specific despite the file/function naming, per its own header comment: "despite the 'Bounce' names, generic") that additionally draws a line from `pivotNormX/Y` to `ballNormX/Y` before drawing the bob image, using the same `normToPixel` conversion `renderBounceFrame` already uses. `isClickInArena` needs **no changes** — reuse verbatim.

```js
// New: renderPendulumFrame(ctx, cw, ch, state)
// state: { showBall, ballNormX, ballNormY, ballDiameter, ballImage, pivotNormX, pivotNormY }
export function renderPendulumFrame(ctx, cw, ch, state) {
  const { showBall, ballNormX, ballNormY, ballDiameter, ballImage, pivotNormX, pivotNormY } = state;
  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, cw, ch);
  if (!showBall) return;
  if (ballNormX == null || isNaN(ballNormX) || ballNormY == null || isNaN(ballNormY)) return;
  const pivotPx = normToPixel(pivotNormX, pivotNormY, cw, ch);
  const bobPx = normToPixel(ballNormX, ballNormY, cw, ch);
  ctx.strokeStyle = '#888888';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(pivotPx.px, pivotPx.py);
  ctx.lineTo(bobPx.px, bobPx.py);
  ctx.stroke();
  const sizePx = normSizeToPixel(ballDiameter, ch);
  ctx.drawImage(ballImage, bobPx.px - sizePx / 2, bobPx.py - sizePx / 2, sizePx, sizePx);
}
```

### Where pivot geometry rides along

`render()`'s delegate branch needs `pivotNormX/Y` in scope. Reuse the already-declared generic `entity_config` trial parameter (`physics-trial.js:112-115`, `OBJECT`, default `null`) purely as static per-trial render metadata for Pendulum — since `mode !== 'live'`, the `trial.mode === 'live' && trial.entity_config` gate (`physics-trial.js:353`) never fires, so `entity_config` is otherwise inert for a precomputed-mode trial. Shape: `entity_config: { pivot: { x, y }, bob_diameter }`. This mirrors exactly how Bouncing/Projectile already carry their own generator-computed metadata (`entity_config: bt.entity_config`) through the same trial-node `data:`-adjacent parameter, just repurposed as render-only rather than live-physics-building input.

## Registry Descriptor

```js
// scenarios/pendulum.js
export const pendulum = {
  generate,                                    // paired G/V rollout, PEND-04
  arena: 'rect',
  delegate: { render: renderPendulumFrame, isClickInArena },   // NOTE: no buildBounceEntities —
                                                                // never called (mode !== 'live')
  stepFrame: undefined,                        // never called (mode !== 'live'); safe to omit
  thetaKeys: ['period_mult'],
  neutralTheta: { period_mult: 1 },
  reject_wall_bounces: true,                   // inert for Pendulum (no walls involved at all);
                                                // true matches Michotte's precedent for non-bounce scenarios
};
```

`stepFrame` is only ever read (`physics-trial.js:329`) and only ever *called* inside the `trial.mode === 'live'` branch (line 943) — never reached for a `mode:'precomputed'` scenario, so it can be safely `undefined`.

## Experiment.js Wiring Pattern (to mirror, not invent)

Bouncing/Projectile's timeline-construction blocks (`experiment.js:762-807`, `848-889`) are the template. Pendulum's block should be structurally identical except: `mode: 'precomputed'` (not `'live'`), `path_data: pt.path_data` (generator-produced `{ax, ay, bx, by}`) instead of `entity_config: pt.entity_config` (a live-physics build input) for the trial's motion data, but reuse `entity_config: pt.entity_config` for the pivot/bob-diameter render metadata described above (these are two different roles that happen to reuse the same underlying trial parameter name — worth a planner note, not a naming collision in practice since only one is ever populated per scenario). `occlusion_onset_frame`/`end_frame` should still ride along via the trial-node `data:` field exactly like Bouncing/Projectile, purely for analysis logging (physics-trial.js's own precomputed-branch control flow does not consume them, per the Occlusion section above — but downstream analysis/schema-contract tests will want them present as columns, matching Pitfall 10's schema-widening discipline).

## θ=0 Bit-Exactness Test Pattern

Same pattern as `bounce.js`/`projectile.js`: call the single parameterized `generate()` (or its internal `pendulumTheta`) twice per trial — once with `neutralTheta = { period_mult: 1 }` for G, once with `actualTheta` for V — and for a trial whose drawn `period_mult` happens to equal `1`, assert G and V's full frame arrays are `===`-deep-equal (or byte-identical after JSON serialization), not merely "close." Do this as an explicit unit test independent of the θ-level cycling (force `period_mult_levels: [1]` for one dedicated test call), not by hoping a real trial happens to draw `period_mult=1`.

## Schema / Per-Trial Fields

Mirroring Bouncing/Projectile's established shape (`experiment.js:769-776`, `855-862`):

| Field | Source | Notes |
|---|---|---|
| `theta_period_mult` | auto-emitted from `scenario_theta: { period_mult }` (append-only widening, `physics-trial.js:730-735`) | Same mechanism as `theta_restitution_mult` etc. |
| `occlusion_onset_frame` | generator, threaded via trial-node `data:` | Logging only — not consumed by the precomputed render branch |
| `end_frame` | generator, threaded via trial-node `data:` | Same |
| `pv_endpoint_x/y`, `pa_endpoint_x/y` | generator's G/V bob `(x,y)` at `end_frame`, threaded to `createScenarioFeedbackTrial` exactly like Bouncing/Projectile | **Not** `physics-trial.js`'s own NaN-scan `true_endpoint_x/y` (see Occlusion section) |
| `catch_x`/`catch_y` | `physics-trial.js`'s own `predictionNormX/Y` (free-2D click) | Unchanged mechanism |
| `scenario_id` | auto (`trial.scenario`) | Unchanged mechanism |

Add a schema-contract test extension (Pitfall 10's recommended pattern) once Pendulum's exact CSV columns are finalized in the plan.

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---|---|---|---|
| Free-2D endpoint click | A new pendulum-specific "click near the arc" hit-test | `isClickInArena` (`scenario-arena.js`, unchanged) | Already generic rectangle-hit-test math; Bouncing/Projectile already validated it against the LOCKED continuous-endpoint decision |
| G/V paired rollout scaffolding | A bespoke two-pass generator | The single-parameterized-function pattern (`bounce.js`/`projectile.js`'s `generate()` shape: seeded `makeRng`/`shuffle`/`makeCycle` helpers, currently duplicated verbatim in both files) | Same duplication convention already established twice; a third copy for Pendulum is consistent with the codebase's own precedent (each generator owns its own decoupled RNG stream, Pitfall 4) |
| Feedback ghost-ball scoring | New Euclidean-distance feedback code | `createScenarioFeedbackTrial` (`feedback-trial.js`, already scenario-agnostic) | Confirmed scenario-agnostic by reading it — consumes `pv_endpoint_x/y`/`pa_endpoint_x/y` generically |
| Coordinate conversion | Ad hoc pixel math in the new render function | `normToPixel`/`normSizeToPixel` (`coordinates.js`, unchanged) | Already used by `renderBounceFrame`; the new `renderPendulumFrame` should use the same helpers, not reimplement |

**Key insight:** Every piece of Pendulum's plumbing except the analytic θ(t)/splice math and the rod-drawing function is a direct reuse of Phase 9/10-established patterns. The only genuinely new engineering is: (1) the closed-form generator itself, and (2) the two `physics-trial.js` one-line fixes that unlock the delegate+precomputed combination.

## Common Pitfalls

### Pitfall: Reconstructing the formula from `mapGravity` instead of using SI units directly
Already covered exhaustively in `.planning/research/PITFALLS.md` Pitfall 8 — this research's contribution is the concrete resolution (decoupled `L`/`L_norm`), not a restatement. See Unit-Conversion Derivation above.

### Pitfall: `period_mult` direction ambiguity (new finding, not in PITFALLS.md)
PITFALLS.md's own worked formula (`ω' = period_mult⁻¹·ω`) contradicts ROADMAP's success criterion (`period_mult=2` halves the period). Not flagging this explicitly risks a plan that satisfies one source's test and silently fails the other's. **Resolved above — planner must ratify the ROADMAP direction explicitly in the plan, not silently pick one.**

### Pitfall: Independently-evaluated G/V cosines diverge before occlusion
If each rollout is computed as a bare `θ₀cos(ωt)` from `t=0` with its own `ω`, G and V disagree from frame 1 — visible before occlusion, which both breaks the registry's occlusion convention and gives away the manipulation. **Resolved above via the piecewise splice construction** (shared prefix through `frame ≤ k`, phase/velocity-matched re-derivation for `frame > k`).

### Pitfall: `delegate != null` render/click dispatch silently assumes `liveEntities` exists
Two genuine null-dereference gaps exist in `physics-trial.js` today (dead code, never previously exercised because every existing `delegate`-consuming scenario is `mode:'live'`). **Resolved above with exact line numbers and minimal fixes.** Warning sign if skipped: Pendulum trials crash on the very first WAITING→click, or on the very first render call, with a `Cannot read properties of null` error referencing `liveEntities[0]`.

### Pitfall: Writing the bob into the wrong path_data slot (A vs B)
`render()`'s delegate branch reads slot A; the legacy NaN-backward-scan reads slot B. Writing the bob trajectory into B (matching the "struck ball" intuition from Michotte/Bouncing) silently renders **nothing** (all-NaN A slot) while B's data goes unused by the delegate render path. **Resolved above** — bob goes in A, B stays all-NaN.

## Open Questions

1. **Where should `renderPendulumFrame` physically live** — appended to `scenario-arena.js` (despite its "Bounce"-flavored file docstring, which already states it's generic) or a new sibling file (e.g. `pendulum-arena.js`)? Both are architecturally sound; this is a planner/executor style choice, not a correctness question. Recommendation: append to `scenario-arena.js` to keep one file per delegate-render/click implementation as the current convention, updating its header comment to note it now serves three scenarios, not just Bouncing.

2. **Exact physical `L`/pivot/`θ₀`/`period_mult_levels` values for the shipped config** — this research recommends `L=0.75m` (→ ≈104 frame period, fits existing 90-120 max_frames convention) and `θ₀` in the 20-40° range (large enough to be visually obvious, small enough that the SHM closed-form "looks like a real pendulum" per Pitfall 8's GIF-sanity-check warning sign) as defensible starting points, but final tuning (plus `period_mult_levels`, e.g. `[0.5, 0.75, 1, 1.5, 2]`) is a plan/config decision, not a research one — flag for the planner to pick concrete numbers and verify via `generate_gifs.py`-equivalent visual check per Pitfall 8's explicit acceptance-criteria recommendation.

3. **Does Pendulum need `reject_wall_bounces` at all?** It has no walls/boundary object whatsoever (fully analytic, no `Boundary` instance constructed). The registry field is currently required by the descriptor shape (`registry.js:72`'s JSDoc lists it as always present) — recommend setting it `true` (matching Michotte's non-bounce precedent) purely for shape-conformance, confirmed inert since nothing reads it for a scenario with no boundary/collision code path at all.

## Sources

### Primary (HIGH confidence — direct code reads, this session)
- `jspsych/src/engine/constants.js` — `MAP_GRAVITY`/`fps`/`REAL_GRAVITY` definitions
- `jspsych/src/engine/PhysicsEntity.js:1-129` — `mapGravity` derivation and per-frame gravity application, confirming it cannot be reused for an analytic formula
- `jspsych/src/plugins/physics-trial.js` (full read, all ~1250 lines) — position-dispatch, render, click-hit-test, endTrial/schema, WAITING→ANIMATING gating; source of both identified gaps and their line numbers
- `jspsych/src/scenarios/registry.js`, `bounce.js`, `projectile.js` — descriptor contract, `delegate`/`stepFrame`/`thetaKeys`/`neutralTheta` shape, G/V generation pattern to mirror
- `jspsych/src/utils/scenario-arena.js` — `renderBounceFrame`/`isClickInArena`/`buildBounceEntities`, confirming what's reusable vs. what needs a new function
- `jspsych/src/utils/coordinates.js` — norm-space (y+up) vs. pixel-space (y+down) conversion, confirming the `(x,y) = pivot + L_norm(sinθ, −cosθ)` sign convention
- `jspsych/src/experiment.js:740-889` — Bouncing/Projectile timeline-wiring pattern to mirror for Pendulum
- `jspsych/src/plugins/feedback-trial.js:60-90,290-330` — confirms `pv_endpoint_x/y`/`pa_endpoint_x/y` are consumed from trial-node `data:`, not from `physics-trial.js`'s own NaN-scan
- `.planning/ROADMAP.md` Phase 11 section — authoritative success criteria, source of the `period_mult` direction conflict
- `.planning/REQUIREMENTS.md` PEND-01..04 — exact requirement text
- Hand-computed sanity table verified via a short Node script (not hand arithmetic transcription) — see Metadata

### Secondary (MEDIUM confidence)
- `.planning/research/PITFALLS.md` Pitfall 8 — confirmed accurate on the *problem* (mapGravity unit mismatch), its own worked `period_mult` formula found to conflict with ROADMAP's success criterion (documented above, not silently resolved)
- `.planning/research/FEATURES.md` Pendulum section — confirmed the continuous-endpoint DV (not Pittenger's rating) is the locked v2.0 scope; this research does not reopen that decision

## Metadata

**Confidence breakdown:**
- Unit-conversion derivation: HIGH — algebra is elementary SHM/dimensional-analysis, formulas verified numerically via script, and the "why mapGravity doesn't apply" claim is grounded in a direct read of the actual constant definitions and their per-frame integration usage
- Render/click architecture (the delegate+precomputed gap): HIGH — both gaps found by direct line-by-line trace of every `delegate`/`liveEntities` reference in `physics-trial.js`, not inference; fixes are minimal and their zero-regression claim is provable from the gating conditions themselves (the new branch was previously unreachable)
- `period_mult` direction: MEDIUM — the resolution is a judgment call (ROADMAP over PITFALLS.md) made explicit for the planner to ratify, not a fact independently re-derivable from a third source
- Piecewise splice construction: HIGH — standard SHM position/velocity-matching, algebraically verified to reduce to the unspliced formula at `period_mult=1`, and bit-exactness argued from same-function/same-input determinism (the same argument `bounce.js`/`projectile.js` already rely on for their own θ=0 guarantee)

**Research date:** 2026-07-16
**Valid until:** No external dependency (no library/framework), so this is valid until the underlying source files change — re-verify line numbers (`physics-trial.js:502-508`, `1107-1109`) against the actual state of the file at plan/implementation time in case Phase 9/10 follow-up work has shifted them.
