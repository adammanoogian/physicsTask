# Phase 9: Bouncing - Research

**Researched:** 2026-07-16
**Domain:** Wall-reflection physics (rotated-normal derivation), sibling-stepper physics generalization, free-2D-click response delegate, scenario-generic feedback/rating wiring — physicsTask jsPsych v2.0 milestone
**Confidence:** HIGH for the wall-reflection derivation and existing-code mechanics (verified by direct read + hand-derivation against `OnBounce.js`/`CollisionDetector.js`/`Engine.js`/`solver.js`); HIGH for the registry/dispatch/schema substrate (verified against Phase 8's shipped code + its own regression test); MEDIUM for the Smith & Vul gravity-setup claim (WebSearch only, PDF text-extraction failed — see Open Questions); MEDIUM for the free-2D-click delegate's exact shape (no code exists yet, extrapolated from `disc-arena.js`'s precedent and `registry.js`'s own `delegate` field contract, which Bouncing is the first scenario to actually populate).

## Summary

Phase 9 has one genuinely new derivation (`reflection_deg`) and everything else is disciplined reuse of Phase 6-8 patterns. The wall-reflection formula was independently re-derived by hand against `OnBounce.js`'s exact existing output (not "reused from egress code," per Pitfall 6's explicit warning) and a clean, numerically-exact implementation strategy was found: express the correction as **reflect (unrotated) then reflect (rotated)** applied to `OnBounce`'s own post-restitution output, rather than trying to invert-and-reapply via division. This composition is mathematically the involution `F∘F = identity` at `reflection_deg = 0`, which is *exactly* bit-reproducible in IEEE754 (not just "close") because rotation-by-zero (`cos(0)=1, sin(0)=0`) introduces no rounding and every intermediate op (double, subtract, involution) is provably exact for this specific vector structure. This resolves BNCE-04's bit-for-bit requirement without any `if theta==0` branching (satisfying Pitfall 2's "one execution path" discipline) and without touching `engine/*.js` at all (satisfying BNCE-04's "zero engine diff").

A second, less obvious finding: **no entity in this codebase's JS live-mode path has ever been constructed with `types: 'dynamic'`** — Michotte's cubeA/cubeB and disc's movingBall/centerBall are all `'kinematic'`. `PhysicsEntity.gravity()` exists and is presumably exercised by Phase 2's Python-parity validation corpus, but `gravity_mult` (BNCE-03) will be the **first scenario generator** to actually pass `types: 'dynamic'` through the live JS entity-construction path. This is a real, previously-undocumented integration risk worth a dedicated smoke test, distinct from (and cheaper than) re-deriving the physics.

A third finding, load-bearing for BNCE-06: `physics-trial.js`'s own Phase 8 comment is explicit that scenario dispatch nests **one level inside** the existing `arena_mode` branches, never as a parallel top-level branch — so Bouncing should declare `arena: 'rect'` in its registry descriptor (reusing the rect canvas/black-background/state-machine) and supply a non-null `delegate` (the first scenario to do so) that `physics-trial.js` consults for rendering and free-2D-click hit-testing instead of the hardcoded `CATCH_ZONE` rect.

**Primary recommendation:** Implement `reflection_deg` as `reflectRotated(vOut, axisNormal, reflectionDeg) = reflect(reflect(vOut, axisNormal), rotate(axisNormal, reflectionDeg))` applied post-hoc to `OnBounce`'s actual output (keyed off `entity.collision_flag === 'side'|'vert'`, `axisNormal = (1,0)` for side / `(0,1)` for vert), in a new `utils/bounce-physics.js` that calls `Engine.step()` unmodified — this is provably theta=0-exact and needs no pre-capture of pre-bounce velocity.

## Reference Derivation

### Existing behavior (ground truth to reproduce at `reflection_deg = 0`)

From `jspsych/src/engine/OnBounce.js` (ported from `engine.py:251-282`) and `CollisionDetector.js`'s `collideBound` (which determines wall type via an if/elif chain: right → left → top → bottom, first match wins, single Boundary object represents the whole arena):

```js
// side wall (left or right hit; collideBound clamps player.x)
static side(player, entity) {
    player.vx = -player.vx * entity.restitution;
    player.vy =  player.vy * entity.restitution;   // tangential component IS scaled too
    OnBounce.check_sticky_x(player);
}

// vert wall (top or bottom hit; collideBound clamps player.y)
static vert(player, entity) {
    player.vx =  player.vx * entity.restitution;    // tangential component IS scaled too
    player.vy = -player.vy * entity.restitution;
    OnBounce.check_sticky_y(player);
}
```

Coordinate convention confirmed consistent throughout the engine: `PhysicsEntity.getTop() = y + radius`, `Boundary.heightLimit = Y_BOUND = 1`, `initial-conditions.js`'s header states "engine [0,1] space, origin bottom-left, y+ up" — i.e. **y increases upward in engine/norm space, matching the norm coordinate system used everywhere else in this codebase** (only the canvas-pixel layer in `coordinates.js` flips y for rendering). No sign-convention translation is needed between this derivation and the rest of the codebase.

### Step 1 — recognize `OnBounce` IS a reflection formula in disguise

Let `n = (1, 0)` for a side wall, `n = (0, 1)` for a vert wall (unit-length, axis-aligned; **sign is irrelevant** — see Step 4). Define the standard reflection operator:

```
F(v; n) = v − 2(v·n)n
```

**Claim:** `OnBounce.side(v) = restitution · F(v; (1,0))` and `OnBounce.vert(v) = restitution · F(v; (0,1))`, exactly, including in floating point.

*Proof for side wall, `n=(1,0)`:*
```
v·n = vx·1 + vy·0 = vx                     (exact: vy·0 = 0, vx+0 = vx)
2(v·n) = 2vx                                (exact: multiply-by-2 never rounds, no overflow)
2(v·n)n = (2vx, 0)                          (exact)
F(v;n) = (vx − 2vx, vy − 0) = (−vx, vy)     (exact: x − 2x = −x is exactly representable,
                                              and IEEE754 subtraction is exact whenever the
                                              true result is representable)
restitution · F(v;n) = (−vx·r, vy·r)
```
which is bit-for-bit `OnBounce.side`'s actual computation (`-player.vx * entity.restitution`, `player.vy * entity.restitution`) — same operand order, same operations. The analogous proof for `n=(0,1)` gives `(vx·r, −vy·r)`, matching `OnBounce.vert` exactly. ∎

This means **the existing wall-bounce code already IS "restitution × reflect about the wall's axis-aligned normal"** — it just wasn't written using an explicit normal vector. This is the correct foundation to generalize from (not the egress line-of-centers rotation — Pitfall 6's warning is correct: that rotates a *different* vector, the inter-entity relative-position vector, which has no wall-normal meaning at all).

### Step 2 — the generalized (violated) formula

Generalizing "reflect about the wall's normal" to "reflect about the wall's normal, rotated by `reflection_deg`" is:

```
n_rot(θ) = R(θ) · n            where R(θ) = [[cosθ, −sinθ], [sinθ, cosθ]], θ = reflection_deg · π/180
v'      = restitution · F(v_in; n_rot(θ))
        = restitution · (v_in − 2(v_in · n_rot(θ)) n_rot(θ))
```

where `v_in` is the entity's velocity **immediately before** the wall collision resolves (i.e., `OnBounce`'s actual input, post-gravity/post-move, pre-resolution).

**This is the physically correct generalization** (rotate the normal, then reflect) — **not** "reflect normally, then rotate the output" (Pitfall 6's explicitly warned-against bug; these are provably different operations for a linear reflection composed with a rotation, since reflection and rotation do not commute in general).

### Step 3 — the implementation problem: `v_in` is not directly recoverable after `Engine.step()`

BNCE-02 mandates `bounce-physics.js` calls the **unmodified** `Engine.step()`. Within one `Engine.step()` call, for a `DYNAMIC` entity, the sequence `gravity() → move → detect+resolve(OnBounce)` happens **atomically inside one function call** — there is no hook point between "gravity/move" and "OnBounce" that a caller can intercept. `Engine.js`'s own docstring forbids splitting this ("do NOT separate position updates from collision detection into two passes"), and `passthroughPairs` explicitly **cannot** skip boundary collisions ("Boundary collisions are NEVER skipped regardless of passthroughPairs" — `Engine.js:19`). So a caller cannot prevent `OnBounce` from running with the unrotated normal, and cannot capture `v_in` mid-step.

**Naive fix (rejected):** capture `v_out` (OnBounce's actual output, readable via `entity.vx/vy` after `Engine.step()` returns) and invert algebraically: `v_in = F(v_out)/restitution` (since `F` is its own inverse — an involution — this recovers `v_in` up to the restitution scalar). This requires a division by `restitution`, which is **not guaranteed bit-exact on the round trip** in IEEE754 (`x/r*r !== x` in general) — this would silently break BNCE-04's bit-for-bit theta=0 requirement. Also degenerates awkwardly at `restitution = 0`.

**Correct fix (recommended): exploit the involution property to avoid division entirely.**

Since `F(·; n)` is a linear involution (`F(F(v;n); n) = v` exactly, proven in Step 1's arithmetic — reflecting twice about the same normal returns the exact original vector), and reflection commutes with scalar multiplication, the following identity holds **exactly, symbolically, for any restitution `r`, without ever multiplying or dividing by `r`**:

```
v_new  =  restitution · F(v_in; n_rot(θ))
       =  F_rot( F( v_out ) )              — where v_out = restitution · F(v_in; n)  is OnBounce's ACTUAL output
```

Derivation: `F(v_out) = F(r·F(v_in;n); n) = r·F(F(v_in;n); n) = r·v_in` (involution cancels the unrotated `F`, `r` factors out because `F` is linear). Then `F_rot(r·v_in) = r·F_rot(v_in) = v_new` (linearity again). The `r`'s never appear as a multiply/divide operation in the actual code — they cancel algebraically before any arithmetic happens.

```js
// utils/bounce-physics.js — reference implementation sketch
function reflect(v, n) {
  const dot = v.vx * n.x + v.vy * n.y;
  return { vx: v.vx - 2 * dot * n.x, vy: v.vy - 2 * dot * n.y };
}
function rotate(n, thetaDeg) {
  const rad = thetaDeg * Math.PI / 180;
  const c = Math.cos(rad), s = Math.sin(rad);
  return { x: n.x * c - n.y * s, y: n.x * s + n.y * c };
}
const SIDE_NORMAL = { x: 1, y: 0 };
const VERT_NORMAL = { x: 0, y: 1 };

function applyReflectionDeg(entity, reflectionDeg) {
  if (entity.collision_flag === 'side' || entity.collision_flag === 'vert') {
    const axisNormal = entity.collision_flag === 'side' ? SIDE_NORMAL : VERT_NORMAL;
    const vOut = { vx: entity.vx, vy: entity.vy };          // OnBounce's actual output
    const undone = reflect(vOut, axisNormal);                 // F(v_out) = r * v_in  (exact)
    const nRot = rotate(axisNormal, reflectionDeg);
    const vNew = reflect(undone, nRot);                       // F_rot(r*v_in) = v_new
    entity.vx = vNew.vx;
    entity.vy = vNew.vy;
    // Re-apply the SAME single-axis sticky check OnBounce itself used —
    // never branch this on reflectionDeg (Pitfall 2 discipline).
    if (entity.collision_flag === 'side') OnBounce.check_sticky_x(entity);
    else OnBounce.check_sticky_y(entity);
  }
}
```

### Step 4 — proof that `reflection_deg = 0` reproduces `OnBounce`'s output bit-for-bit

At `θ=0`: `Math.cos(0) === 1` and `Math.sin(0) === 0` **exactly** in IEEE754 (0 is exactly representable and `cos`/`sin` at exactly 0 have no rounding error). So `rotate(axisNormal, 0)` returns `{x: axisNormal.x*1 - axisNormal.y*0, y: axisNormal.x*0 + axisNormal.y*1}` = `axisNormal` **exactly** (multiply-by-1 and add-0 are lossless). Therefore `nRot === axisNormal` bit-for-bit, and:

```
vNew = reflect(reflect(vOut, axisNormal), axisNormal) = F(F(v_out)) = v_out    (exact, involution)
```

`entity.vx/vy` end up unchanged from what `OnBounce` already wrote — **the correction is a true no-op at θ=0, verified algebraically exact, not merely "close."** The subsequent sticky-check call is *also* identical to what `OnBounce.side`/`vert` already invoked (same function, same input value), so the full frame is bit-identical whether or not `applyReflectionDeg` runs. This satisfies BNCE-04 ("θ=0 reproduces existing OnBounce output exactly") **and** Pitfall 2's "one execution path, never `if theta==0`" discipline simultaneously — `applyReflectionDeg` is always called, unconditionally, for every frame with a wall collision, regardless of `reflectionDeg`'s value.

### Step 5 — sign-invariance (why left/right and top/bottom don't need separate normals)

`F(v; n) = F(v; −n)` always, because `(−n)·v)(−n) = (n·v)n` — the sign of `n` cancels in the reflection formula. `collideBound` only ever reports `'side'` or `'vert'` (not which specific wall of the pair), so `axisNormal = (1,0)` (not `(±1,0)`) is correct and complete for **both** left and right walls; likewise `(0,1)` for **both** top and bottom. No per-wall branching is needed beyond the `side`/`vert` distinction `Engine.step()` already provides via `entity.collision_flag`.

### Step 6 — what this does NOT need to handle, and why

- **Double-bounce-in-one-frame (corner hit):** `collideBound`'s if/elif chain (right → left → top → bottom) fires **at most one branch per boundary-collider pair per frame** — this is pre-existing, unmodified `Engine.step()`/`CollisionDetector.js` behavior, unaffected by this derivation. A trial with `restitution`/`gravity_mult`/`reflection_deg` still resolves at most one wall per entity per frame, exactly as today's Michotte/disc trials do. Multiple bounces (Smith & Vul's 0/1/2 count) occur across *different frames*, which the frame-by-frame loop naturally accumulates.
- **The disc-mode "grind-through" pass-through bug does NOT apply here.** `disc-physics.js`'s one-shot latch exists because `resolve_circle` is a **velocity-only** exchange (no positional correction), so at low speed the same overlapping contact re-resolves every frame and the algebra cancels. `collideBound`, by contrast, **directly clamps position** to the boundary edge in the same call that flips velocity (`collider.x = collidee.getRight() - collider.radius`, etc.) — geometrically resolving the overlap unconditionally, every time, regardless of speed. `bounce-physics.js` does not need a latch/state machine for wall bounces; it only needs to run `applyReflectionDeg` once, post-`Engine.step()`, every frame.

## θ Knobs — Application Points

| Knob | neutral | Where applied | Mechanism |
|---|---|---|---|
| `restitution_mult` | `1` | `Boundary` constructor (`restitution` param, default `0.75`) | `boundary.restitution = BASE_RESTITUTION * restitution_mult` at entity-construction time, in `bounce.js`'s generator. Exact at `×1` (multiply-by-1 lossless). |
| `gravity_mult` | `1` | `PhysicsEntity` constructor (`realGravity` param, default `9.8`) | `ball.realGravity = BASE_GRAVITY * gravity_mult` at entity-construction time. **Requires `types: 'dynamic'`** (see Pitfall below — `'kinematic'` entities never call `.gravity()`, so `gravity_mult` would otherwise be inert). Exact at `×1`. |
| `reflection_deg` | `0` | `utils/bounce-physics.js`, post-`Engine.step()`, per frame | See Reference Derivation above. Proven exact at `0`. |

`entity_config` shape (mirrors `{cubeA, cubeB, boundary}` / `{movingBall, centerBall}` precedent): `{ ball: {...PhysicsEntity params, types: 'dynamic'}, boundary: {...Boundary params, catch_side: null} }` — `catch_side: null` (the constructor default) is required so **all four** walls resolve as `'side'`/`'vert'` bounces, never `'catch'` (a catch wall stops the entity dead via `resolve_catch`, which is the opposite of Bouncing's premise).

## Critical Finding: `types: 'dynamic'` (gravity) is untested integration surface

Grepping the entire live JS codebase (`jspsych/src/**`) for `types: 'dynamic'` / `types: DYNAMIC` returns **zero matches**. `initial-conditions.js`'s `buildEntityConfig` (Michotte) and `disc-trial-generator.js` (disc) both hardcode `types: 'kinematic'` for every entity. The Python source (`physicsTask/core/engine.py`, `physicsTask/experiment/runner.py`) shows the same pattern — `DYNAMIC` is defined but never assigned to `entity.types` anywhere in the current codebase, Python or JS.

`PhysicsEntity.gravity()` (`PhysicsEntity.js:100-128`) is real, ported code, and `Engine.step()`'s `if (entity.types.includes(DYNAMIC)) { entity.gravity(); ... }` branch is real — but it has **never been exercised by a live-mode scenario generator** in this codebase's history. `tests/verify-live-vs-csv.mjs` has its own **inline reimplementation** of gravity for validating precomputed reference trajectories (a separate, duplicated harness — consistent with this codebase's "duplicate small engine snippets for hermetic Node tests" convention already seen in `disc-trial-generator.js`'s `makeRng`), which is evidence gravity trajectories exist in the reference corpus, but is **not** evidence that `engine/PhysicsEntity.js`'s actual `types:'dynamic'` branch has been exercised via a JS-constructed live entity.

**Implication for planning:** Bouncing is the first scenario to construct a `types: 'dynamic'` `PhysicsEntity` through the real (non-test-duplicated) engine module in live-mode JS. This is lower risk than a genuinely new derivation (the code is ported/plausible, and `gravity_mult` is "reuse an existing constructor param" per BNCE-03 in letter), but it is **new integration surface**, not risk-free reuse. Recommend a small, dedicated smoke test in Phase 9 (a `dynamic`-type `PhysicsEntity` falls under gravity, respects `stickyThreshold`, and interacts correctly with a `Boundary` bounce) *before* building the full Bounce generator on top of it — cheap insurance against discovering a gravity-integration surprise deep inside a reflection_deg unit test failure.

## Smith & Vul (2013) Design Mapping

**Verified (HIGH confidence, WebSearch cross-checked across 2 queries):** Subjects predicted where a ball would arrive by positioning a paddle; overall catch rate 43.8% (chance ~11%); accuracy was highest in the shortest, no-bounce condition (69%) and decreased with more/longer occlusion; the underlying generative model used a stochastic bounce-angle distribution (noise added to the bounce reflection angle) plus velocity-direction noise, matching the "occluded-distance × #bounces" difficulty framing already in FEATURES.md.

**MEDIUM confidence, not independently confirmed (PDF text extraction failed; no `pdftoppm`/poppler installed in this environment, and WebFetch on the raw PDF returned only encoded stream data):** whether the original task was strictly gravity-free (a top-down "ball on a table with obstacles" framing surfaced by WebSearch, consistent with a billiard-style 2D setup) or included a vertical drop component. **Do not treat "gravity-free" as settled fact** — flag as an Open Question below. Given BNCE-03 requires `gravity_mult` to have a real trajectory effect (which mandates `types:'dynamic'`), Phase 9's Bouncing scenario is, at minimum, a **deliberate generalization** beyond a strictly gravity-free replication — directly analogous to Phase 6's disc arena, which is documented as "a deliberate, sanctioned divergence" from strict paradigm replication, gated by config rather than silently altering existing behavior. The same framing applies here: cite it explicitly in the plan rather than asserting fidelity to Smith & Vul that hasn't been verified.

**Controlling bounce count (0/1/2) deterministically:** since bounce count is an *emergent* property of (start position, start velocity, gravity, restitution, arena size, occlusion window) rather than a directly-drawable parameter, the generator must **simulate first, then classify** — run the full paired rollout (exactly as `disc-trial-generator.js` already does via `simulateDiscTrial`), count frames where `entity.collision_flag ∈ {'side','vert'}` within the trial's occlusion window, and either (a) accept/reject-and-resample trials whose bounce count doesn't match a target level (mirroring `disc-trial-generator.js`'s `collision_only` reject-and-resample guard loop, `guard < 1000`), or (b) treat bounce count as an *emitted, logged* outcome rather than a directly-controlled level, if resampling proves too costly. This should be an explicit generator-design decision in the plan, not left implicit — recommend (a), reject-and-resample, since Smith & Vul's own difficulty design treats 0/1/2 as **discrete, controlled levels** (per FEATURES.md's own Anti-Features table: "Free-form multi-bounce Bouncing trials with unbounded/unlogged bounce count" is explicitly listed as NOT to build).

## BNCE-05: Occluded-Distance × #Bounces Logging

Both quantities are computed **post-hoc from the already-simulated rollout** (frame-indexed, per the registry's occlusion-convention doc block — never a live "am I occluded" flag):

- **`num_bounces`**: count of frames within `[occlusion_onset_frame, end_frame]` where `entity.collision_flag` was `'side'` or `'vert'` that frame (each bounce resolves within exactly one frame per Step 6 above — no multi-frame contact to de-duplicate, unlike disc mode's circle-circle case).
- **`occluded_distance`**: sum of per-frame Euclidean step lengths (`sqrt(dx²+dy²)`) between consecutive `(x,y)` positions across the same `[occlusion_onset_frame, end_frame]` window — a straight path-length integral over the occluded segment, not a straight-line chord distance (bounces make the path non-straight, and path length is what's perceptually relevant per Smith & Vul's framing).

`occlusion_onset_frame` itself must be a frame-index condition derived from the trial's own kinematic events (e.g., "N frames after the trial starts" or "N frames after the Nth bounce"), verified post-hoc `>= ` whatever cutoff the design settles on — per Pitfall 3's established convention (`CONFIG.DISC.occlusion_trigger: 'post_collision_frames'` is the direct precedent to mirror, generalized from "N frames after collision" to "N frames after [bounce K]" for Bouncing).

## Paired Rollout / θ=0 Shadow-Sim Pattern (BNCE-01)

Mirror `disc-trial-generator.js`'s `pvSim`/`paSim` pattern exactly: one function, `simulateBounceTrial(entityConfigBase, theta)`, that (a) constructs fresh `PhysicsEntity`/`Boundary` instances with `restitution = BASE * theta.restitution_mult` and `realGravity = BASE * theta.gravity_mult` baked in at construction time, then (b) runs the frame loop calling `Engine.step()` + `applyReflectionDeg(entity, theta.reflection_deg)` every frame. Call it twice per trial:

```js
const G = simulateBounceTrial(entityConfigBase, neutralTheta);   // {restitution_mult:1, gravity_mult:1, reflection_deg:0}
const V = simulateBounceTrial(entityConfigBase, actualTheta);
```

Because `×1` is lossless for both multiplicative knobs and `reflection_deg=0` is proven exact (Step 4), `G` reproduces what an entirely-unmodified rollout would produce, bit-for-bit — satisfying BNCE-01 without a disc-style `theta===0 ? reuse-pointer : resimulate` shortcut (that shortcut is an optimization disc mode uses for its single-knob case; Bouncing has three knobs baked in at different points — construction vs per-frame — so always resimulating via the same function is simpler and equally exact here).

## scenario-arena.js Shape (BNCE-06)

`registry.js`'s own contract already anticipates this: `{generate, arena, delegate, thetaKeys, neutralTheta, reject_wall_bounces}` where `delegate` is `(object|null)` — both existing scenarios (`michotte`, `disc_launch`) set `delegate: null` and rely on `physics-trial.js`'s hardcoded rect/disc branches. **Bouncing is the first scenario to populate `delegate`.**

`physics-trial.js`'s own Phase 8 comment (line ~288-293) states the intended dispatch shape explicitly: *"Phases 9+ will nest `if (trial.scenario !== 'michotte') { ... }` dispatch ONE LEVEL INSIDE each arena_mode branch here, never as a parallel top-level branch."* This means:

- `bounce.js`'s registry descriptor: `arena: 'rect'` (reuse the rect canvas/black-background/state-machine top-level branch — Bouncing is visually a rect-arena scenario, not circular), `delegate: <scenario-arena module or object>`.
- Inside `physics-trial.js`'s existing `render()`/`getClickedName()` functions' rect (`else`) branches, add a nested check (`trial.scenario !== 'michotte'` or equivalently `delegate != null`) that calls into `scenario-arena.js` instead of the hardcoded `drawBall`/`CATCH_ZONE`/`hitTestRect` logic — mirroring exactly how `disc-arena.js` is consulted today inside the top-level `arena_mode==='disc'` branch, just one nesting level deeper.

**Free-2D-click semantics:** "free-2D-click" (vs the existing `CATCH_ZONE` bottom-strip click) means the hit-test accepts a click **anywhere within the arena bounds**, not constrained to a fixed rectangle — because a bounced ball's final resting/reveal position could be anywhere in the `[0,1]×[0,1]` engine box (mapped to norm space), not just the bottom edge. Recommended `scenario-arena.js` exports (mirroring `disc-arena.js`'s existing export shape):

```js
export function buildBounceEntities(entity_config) { /* new PhysicsEntity(ball), new Boundary(boundary) */ }
export function renderBounceFrame(ctx, cw, ch, state) { /* black bg + ball (reuse drawBall-style image render) */ }
export function isClickInArena(mNormX, mNormY, arenaBoundsNorm) { /* true for any (x,y) inside the [0,1]-mapped norm rect — X_BOUND/Y_BOUND=1 engine units converted to norm via the SAME coordinate convention initial-conditions.js already documents */ }
```

`X_BOUND`/`Y_BOUND` are both `1` (engine constants.js) — the arena is the full engine coordinate box; converting that fixed box to norm-space bounds is a one-time constant computation, not a per-trial parameter (unlike disc mode's `arena_radius`, which is genuinely per-trial/DVA-scaled).

`isClickInArena` should reuse `hitTestRect`-style logic (or a bare bounding-box check) from `coordinates.js` directly rather than reinventing rectangle hit-testing — `hitTestRect` is already scenario-agnostic (pure math over norm coordinates), so `scenario-arena.js` can import it unmodified, only supplying different bounds than `CATCH_ZONE`.

## XDV-01: Optional Plausibility Rating

`createConfidenceSlider(trialIndex, blockIndex=0)` already exists as an exported function in `physics-trial.js` (used identically for both rect and disc blocks today via `experiment.js`'s `timeline.push(createConfidenceSlider(i, blockIndex))`, both inside and outside the instruction loop). It is **already scenario/arena-agnostic** in its call signature. XDV-01 ("config-gated plausibility rating... off by default... existing trials unaffected when disabled") is satisfied by:

1. A new CONFIG flag (e.g. `CONFIG.XDV.plausibility_rating_enabled = false`, or scoped under `CONFIG.SCENARIOS.bounce` if it should be scenario-specific rather than global — needs a plan-time decision, see Open Questions) gating whether an additional slider trial is pushed to the timeline.
2. Timeline placement: **after the feedback trial**, i.e., after `createScenarioFeedbackTrial()` in the per-trial sequence, exactly where `createConfidenceSlider` is already pushed after `createFeedbackTrial`/`createDiscFeedbackTrial` in today's rect/disc timelines (`experiment.js:677-718` pattern) — reuse the existing "physics trial → feedback trial → confidence slider" chain shape, just make the slider step conditionally included per the new flag, and retarget its wording for "naturalness/plausibility" per Pittenger-style framing (FEATURES.md's Pendulum section already established this reuse pattern for a different scenario; Bouncing can reuse the identical mechanism, just wired in earlier since it's the first scenario phase to actually need it live).
3. No new plugin needed — `createConfidenceSlider` accepts a `prompt_template`-driven config already (`CONFIG.CONFIDENCE_SLIDER.prompt_template` uses `{mover}/{struck}` interpolation); a plausibility-specific prompt variant may need its own config key or template parameter rather than overloading the causality-judgment wording, since "did A cause B's motion" and "was this bounce's angle plausible" are different questions — flag as a small scoping decision for the plan, not a research gap.

## Registry Descriptor Sketch (bounce.js)

Following `michotte.js`/`disc_launch.js`'s exact shape:

```js
export const bounce = {
  generate,                              // (numTrials, seed, bounceConfig) -> trials[]
  arena: 'rect',
  delegate: scenarioArenaDelegate,        // { render, hitTest, buildEntities } from utils/scenario-arena.js
  thetaKeys: ['restitution_mult', 'reflection_deg', 'gravity_mult'],
  neutralTheta: { restitution_mult: 1, reflection_deg: 0, gravity_mult: 1 },
  reject_wall_bounces: false,             // Bouncing's whole premise is wall bounces (Pitfall 5)
};
```

`CONFIG.SCENARIOS.bounce = { ... }` (per `config.js`'s existing "per-scenario theta-knob level/config blocks" comment, keyed by scenario id) should carry: seeded RNG (`seed`, own field, decoupled per Pitfall 4 — never reuse `CONFIG.DISC.seed`), `*_levels` arrays for each theta knob (mirroring `egress_levels`/`overlap_levels` shuffled-cycle convention), a `bounce_count_levels: [0,1,2]` design factor, base `restitution`/`realGravity` values, and arena/ball-size constants.

## Common Pitfalls (specific to this phase, beyond PITFALLS.md's general catalogue)

### Pitfall A: Confusing "reflect then rotate" with "rotate then reflect"
**What goes wrong:** A naive port of the egress rotation snippet (`solver.js`'s `resolve_circle`, which rotates the *already-computed delta*, i.e. `d_egress = rotate(d_player, angle)` then subtracts) applied to wall bounces would compute `rotate(OnBounce_output, reflectionDeg)` — rotating the OUTPUT velocity in world coordinates, not reflecting about a rotated normal. This is exactly Pitfall 6's warned-against bug and produces a reflection angle that depends on the incoming approach angle in a way real "rotated wall normal" reflection does not.
**How to avoid:** Use the `reflect(reflect(v_out, axisNormal), rotate(axisNormal, θ))` composition derived above — never `rotate(v_out, θ)` directly.
**Verification:** unit test with a ball hitting a side wall dead-on (`vy=0`) and `reflection_deg=10` — the outgoing velocity must have a nonzero `vy` component (bounces off at 10° from straight-back), not `vy=0` preserved (Pitfall 6's own stated hand-check).

### Pitfall B: `gravity_mult` silently inert if the ball entity stays `'kinematic'`
**What goes wrong:** Copy-pasting Michotte/disc's `types: 'kinematic'` convention (the only precedent in this codebase) would make `gravity_mult` a no-op — `Engine.step()` never calls `.gravity()` for kinematic entities regardless of `realGravity`'s value — silently failing BNCE-03 without any error or crash (the trial would just run, gravity-free, looking "fine").
**How to avoid:** Bounce's ball entity_config MUST set `types: 'dynamic'`. Add an explicit unit test asserting a nonzero `gravity_mult` actually changes the y-trajectory relative to `gravity_mult=0`.

### Pitfall C: `catch_side` left at a truthy value accidentally caps bounces
**What goes wrong:** If `boundary.catch_side` is copy-pasted from a Michotte-style config (which uses a catch zone on one edge) instead of explicitly set to `null`, one wall would resolve as `'catch'` (freezing the ball dead, `resolve_catch`) instead of `'side'`/`'vert'` — silently truncating every trial's bounce count on whichever wall happens to be the catch side, and `applyReflectionDeg` would never fire for that wall (it only checks `'side'`/`'vert'`).
**How to avoid:** Explicit `catch_side: null` in Bounce's boundary config, with a comment citing this file's rationale; add a generator-level assertion/test that no trial's rollout ever produces a `'catch'` collision_flag.

## Open Questions

1. **Was Smith & Vul (2013)'s original task gravity-free?**
   - What we know: WebSearch (2 independent queries) surfaces a "ball on a table with obstacles" framing suggesting a top-down, gravity-free billiard-style setup; PDF text extraction failed in this environment (no poppler/pdftoppm), so the primary source's exact methods section was not directly read.
   - What's unclear: whether any vertical/parabolic component existed in the original stimulus.
   - Recommendation: treat Phase 9's `gravity_mult`-bearing, `types:'dynamic'` design as a **deliberate, documented generalization** beyond (not a literal replication of) Smith & Vul, following the Phase 6 disc-arena precedent of explicitly flagging sanctioned paradigm divergences rather than asserting unverified fidelity. If exact replication becomes a requirement later, `gravity_mult`'s neutral/base value can simply be configured near-zero for a Smith-&-Vul-faithful sub-condition without any code change (it is already a pure CONFIG-level knob).

2. **Reject-and-resample vs emit-and-log for bounce count (0/1/2)?**
   - What we know: `disc-trial-generator.js` has a directly reusable reject-and-resample pattern (`collision_only`'s `guard < 1000` loop) for exactly this class of "trial doesn't meet a structural per-simulation requirement" problem.
   - What's unclear: whether reject-and-resample against `restitution_mult`/`reflection_deg`-perturbed rollouts could interact badly with the "one parameterized function, no branching" discipline (BNCE-01) — i.e., does resampling need to happen against G, V, or both, and does a resample invalidate the theta-pairing?
   - Recommendation: resample based on **G's** bounce count only (the neutral/ground-truth rollout), since that's the trial's "designed" difficulty level; V's bounce count is then whatever the violation knobs produce (itself worth logging as a secondary column) — this keeps the difficulty *design* factor (G's bounce count) decoupled from the *emergent* effect of the violation (V's bounce count may differ from G's, which is scientifically interesting, not a bug).

3. **Does XDV-01's rating apply per-scenario or globally?**
   - What we know: `CONFIG.SCENARIOS.{scenario}` is the established per-scenario config pattern (Phase 8); `CONFIG.CONFIDENCE_SLIDER` is currently a single global block.
   - What's unclear: whether Phase 10/11 will also want XDV-01, and whether its wording/prompt needs to vary per-scenario (a "plausibility" question for Bouncing's angle-of-reflection is worded differently than Pendulum's period-naturalness).
   - Recommendation: gate at `CONFIG.XDV.enabled` (global on/off, per the roadmap's "off by default" framing) but allow the prompt template to be scenario-supplied (e.g., via the registry descriptor or `CONFIG.SCENARIOS.<id>.plausibility_prompt`), matching the existing `{mover}/{struck}` per-arena-mode interpolation precedent in `CONFIG.CONFIDENCE_SLIDER.prompt_template`.

## Sources

### Primary (HIGH confidence — direct code read + hand-derivation)
- `jspsych/src/engine/OnBounce.js` — exact existing wall-bounce formula (ported from `engine.py:251-282`)
- `jspsych/src/engine/CollisionDetector.js` — `collideBound`'s if/elif wall-priority chain, position-clamping-on-detection behavior
- `jspsych/src/engine/Boundary.js`, `PhysicsEntity.js` — constructor params (`restitution`, `realGravity`, `catch_side`, `types`) confirmed to already exist and be reusable without engine-file edits
- `jspsych/src/engine/solver.js`, `Engine.js` — egress rotation's actual target vector (relative-position delta, confirming Pitfall 6), atomic per-entity step sequence, `passthroughPairs` boundary-collision exemption
- `jspsych/src/utils/disc-physics.js`, `disc-trial-generator.js` — sibling-stepper pattern, paSim/pvSim shadow-sim pattern, mulberry32 seeded-generator convention, reject-and-resample precedent
- `jspsych/src/scenarios/registry.js`, `michotte.js`, `disc_launch.js` — registry descriptor contract, `delegate` field (unused-until-now), occlusion-convention doc block
- `jspsych/src/plugins/physics-trial.js` — scenario/scenario_theta param widening, rect/disc dispatch structure, explicit Phase-8 comment on where Phase 9+ nests its dispatch, `endTrial()`'s append-only `theta_<key>` emission
- `jspsych/src/plugins/feedback-trial.js` — `createFeedbackTrial`/`createDiscFeedbackTrial`, `reward_target` dispatch, bias-interpolation formula (`PV + bias×(PA-PV)`)
- `jspsych/src/utils/coordinates.js` — `hitTestRect`/`hitTestCircle` (scenario-agnostic, directly reusable), norm-space y-up convention confirmation
- `jspsych/src/plugins/disc-arena.js` — the only existing precedent for an arena-delegate module's export shape (`buildXEntities`, `renderX`, `isClickInResponseZone`)
- `tests/scenario-regression.test.mjs` — the exact byte-diff/exact-equality test pattern (`assert.deepStrictEqual`, teeth-check convention) BNCE-01/04's tests must follow
- `jspsych/src/config.js` — `CONFIG.SCENARIO`/`SCENARIOS`/`SCENARIO_BLOCKS` surface, `CONFIG.FEEDBACK.reward_target`, `createConfidenceSlider` call sites in `experiment.js`
- `jspsych/src/utils/initial-conditions.js` — confirms `types:'kinematic'` is the only pattern used anywhere in this codebase to date (grep across `jspsych/src` and `physicsTask/` for `DYNAMIC`/`'dynamic'` returned zero live-entity assignments)
- `tests/verify-live-vs-csv.mjs` — confirms gravity's inline-reimplementation-for-testing convention exists, but is a separate duplicated harness, not evidence the real `PhysicsEntity.js` dynamic-type branch has been exercised via a live scenario generator
- `.planning/research/PITFALLS.md` (Pitfalls 1-6, 9) — consulted, not repeated in full; this document's findings extend Pitfall 6 (the reflection derivation) and Pitfall 2 (θ=0 exactness) with a concrete, provably-exact implementation strategy
- `.planning/research/FEATURES.md` (Bouncing section) — consulted; this document's Smith & Vul section extends it with a WebSearch-verified catch-rate/no-bounce-accuracy detail and flags the gravity-setup claim as unverified rather than assumed

### Secondary (MEDIUM confidence — WebSearch, cross-referenced across 2 independent queries)
- [Sources of Uncertainty in Intuitive Physics (Smith & Vul, 2013), MIT PDF](https://www.mit.edu/~k2smith/pdf/Smith_Vul_2013_Sources.pdf) — catch rate (43.8%, chance 11%), accuracy-vs-bounce-condition finding cross-checked against two independent WebSearch calls, consistent both times
- [Sources of Uncertainty in Intuitive Physics, Wiley Topics in Cognitive Science](https://onlinelibrary.wiley.com/doi/full/10.1111/tops.12009) — publication venue confirmation
- CogSci 2012 precursor PDF (`evullab.org/pdf/SV-CogSci-2012.pdf`) — attempted WebFetch failed (binary/stream content only); attempted local PDF render failed (poppler/pdftoppm not installed in this environment) — methods-section gravity detail NOT independently confirmed, downgraded to Open Question rather than asserted

## Metadata

**Confidence breakdown:**
- Wall-reflection derivation (Reference Derivation section): HIGH — hand-derived and algebraically verified against the actual existing code, including a floating-point-exactness proof, not just a plausible-looking formula
- Registry/dispatch/delegate architecture: HIGH — directly grounded in Phase 8's shipped code and its own explicit forward-looking comments
- Sibling-stepper / paired-rollout pattern: HIGH — direct structural mirror of `disc-physics.js`/`disc-trial-generator.js`, already proven in production
- Smith & Vul paradigm fidelity (gravity question): MEDIUM — WebSearch only, primary source text extraction failed in this environment; flagged as Open Question rather than asserted
- `types:'dynamic'` integration risk: MEDIUM — grounded in an exhaustive grep (zero hits) but the underlying `gravity()`/Engine.step DYNAMIC branch code itself was read and appears straightforward; risk is untested-integration, not incorrect-code

**Research date:** 2026-07-16
**Valid until:** Phase 9 planning/implementation (stable domain; re-verify the Smith & Vul gravity question if literal paradigm fidelity becomes a stated requirement, e.g., via a text-based PDF reader or the Wiley HTML version)
