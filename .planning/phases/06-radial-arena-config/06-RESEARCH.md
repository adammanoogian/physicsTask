# Phase 6: Radial Arena Configuration - Research

**Researched:** 2026-07-09
**Domain:** jsPsych/JS custom-plugin extension (canvas state machine, physics engine, psychophysics DVA/circular-stats math)
**Confidence:** HIGH for codebase integration points (read directly from source); MEDIUM for DVA-collection UX pattern (verified against jsPsych's official plugin docs); HIGH for the two math formulas (standard, well-established).

## Summary

This is a codebase-integration research task, not a library-selection task. The six locked decisions map onto four real code surfaces: `config.js` (trivial — additive keys), `physics-trial.js` (the hard one — a 582-line canvas state machine that is rect/`CATCH_ZONE`-specific end to end), `feedback-trial.js` (moderate — xy-Euclidean scoring needs an angular twin, with a wraparound gotcha in the bias formula), and the `engine/` module (good news — it needs **zero** changes).

The single most important finding: **you do not need a circular boundary inside the physics engine.** `Boundary.js`/`CollisionDetector.js`/`Engine.js` are purely rectangular-edge-clamp machinery (`CollisionDetector.collideBound`, 4-way if/else with position-mutation side effects — CollisionDetector.js:28-43). Extending that to circles risks the rect-mode collision math the phase explicitly says must stay byte-for-byte identical. Instead: reuse `Engine.step()` unmodified for the ball-ball elastic collision (it already works for any two `CIRCLE` entities regardless of whether a `Boundary` is in the entities array — Engine.js:26-58, CollisionDetector.js:53-64), and implement the circular-arena-exit test as a small **application-level** geometric check run once per frame in the new disc code path, entirely outside the engine. This keeps `engine/` at zero diff.

Second key finding: **gravity is already off.** `PhysicsEntity`/`Engine.step` only apply `entity.gravity()` when `entity.types.includes(DYNAMIC)` (Engine.js:34-37). Every entity built today — Ball A, Ball B, and all distractors — is constructed with `types: 'kinematic'` (initial-conditions.js:160,173; distractor-generator.js:44). The `DYNAMIC`/gravity code path exists in the engine but is **dead code** in current usage. Disc-mode entities built the same way inherit gravity-off for free; no "disable gravity" work item exists.

Third: `physics-trial.js` render()/getClickedName()/animationLoop() unconditionally call rect/`CATCH_ZONE`-specific helpers (`drawCatchZone()` at line 277 runs on *every* frame regardless of mode; `getClickedName()` hit-tests `CATCH_ZONE` at line 306). The safest additive pattern is a top-level `if (trial.arena_mode === 'disc') { ...new code path... } else { ...existing code, untouched... }` branch at each of the ~6 junctures, ideally delegating disc-specific logic to a new sibling module so the rect `else` branches are trivially diffable as "no change."

**Primary recommendation:** Do not touch `engine/Boundary.js`, `engine/CollisionDetector.js`, or `engine/Engine.js` at all. Build disc-mode as a parallel code path in `physics-trial.js` (gated by a new `trial.arena_mode` param) that constructs `[movingBall, centerBall]` (no `Boundary` entity), calls the existing `Engine.step()` for collision physics, and adds a small new `checkDiscExit()` helper for the circular boundary test. Generate disc trials in a new `utils/disc-trial-generator.js` module mirroring `initial-conditions.js`'s shape.

## Decision-by-Decision Integration Map

### 1. Physics implementation — JS-only, no Python port

No file changes needed to *enforce* this — it's an absence-of-work item, not a code change. Just don't touch `physicsTask/` (Python engine) or the CSV-loading path (`csv-loader.js`, `PATHS_CSV_URL`/`METADATA_CSV_URL`/`FULL_PATHS_CSV_URL` in config.js:60-61,104-105). Disc trials never go through `loadPaths`/`loadMetadata`/`loadFullPaths`; they're generated at runtime (see decision 5).

**Gotcha:** `physics-trial.js`'s `PhysicsTrialPlugin.info.parameters` includes `path_data` with a non-null default shape (`{ ax: [], ay: [], bx: [], by: [] }`, line 58) and multiple functions reference `trial.path_data.ax.length` (line 198) even when `mode==='live'`. Confirm the disc-mode trial node still passes *some* `path_data` (can be the empty-array default) so `totalFrames` computation doesn't throw — or add an early guard.

### 2. Arena gating — `CONFIG.ARENA_MODE`, strictly additive

**Files:** `config.js` (new top-level key + new `DISC` config block, following the existing `MULTI_OBJECT`/`FEEDBACK` block pattern at config.js:69-102,108-116); `physics-trial.js` `static info.parameters` (new `arena_mode` param, default `'rect'`, mirroring how `mode` already defaults to `'precomputed'` at line 93); `experiment.js` (branch when building each trial node, mirroring the existing `if (CONFIG.PHYSICS_MODE === 'live')` branch at experiment.js:344-369).

**Cleanest approach:** `CONFIG.ARENA_MODE` is the single source of truth read once in `experiment.js` when building the timeline; it flows into each trial node as `trial.arena_mode`. Do **not** read `CONFIG.ARENA_MODE` from inside `physics-trial.js` directly — pass it as a parameter, consistent with how `trial.mode` (not `CONFIG.PHYSICS_MODE`) already drives the state machine's live-vs-precomputed branch. This keeps the plugin config-injectable/testable and matches the existing pattern exactly.

**Gotcha:** `render()` (physics-trial.js:271-286) unconditionally calls `drawCatchZone()` at line 277 with no mode check — this is the first thing that will silently draw a rectangular catch zone under a disc arena if not explicitly guarded.

### 3. Geometry — inward-collide-exit, 12 spawn positions + jitter, stationary center ball sized by k

**New module recommended:** `jspsych/src/utils/disc-trial-generator.js`, mirroring `initial-conditions.js`'s `buildEntityConfig(meta)` shape (initial-conditions.js:89-181) but producing disc-specific entity configs.

**Coordinate-space finding (important, non-obvious):** The engine operates in a `[0,1]` unit-square space (`X_BOUND = Y_BOUND = 1`, constants.js:28-29), converted to norm/height-units by a pure `-0.5` offset with **no rescaling** (`axNorm = liveEntities[0].x - 0.5`, physics-trial.js:396). Confirmed 1:1 scale: `CONFIG.BALL_DIAMETER = 0.125` (config.js:21) is passed straight through as `PhysicsEntity.diameter` (initial-conditions.js uses `cueSizeA`/`cueSizeB` directly, no conversion). So **1 engine-space unit == 1 norm/height-unit**; DVA-derived sizes computed in height-units can be used directly as `PhysicsEntity` diameter/radius/position deltas with no extra scale factor — only remember the `+0.5` offset when going from norm-centered coordinates to engine `[0,1]` coordinates (arena center = engine `(0.5, 0.5)` = norm `(0, 0)`, matching `CATCH_ZONE.x: 0` at config.js:29 which is already norm-centered).

**No ellipse distortion:** `normToPixel` scales *both* x and y by `canvasHeight` (coordinates.js:37-38) — only x gets an aspect-ratio offset, not a different scale. A circle defined with equal x/y radius in height-units renders as a true circle regardless of widescreen aspect ratio. Not a risk to flag as a gotcha; flag as a **non-issue confirmed**, so the planner doesn't spend time on it.

**Physics construction:**
- `movingBall` (index 0): `startX/startY` = `arenaCenter + R_arena*(cos θ, sin θ)` for spawn angle θ (base position + jitter + α); velocity aimed inward (`-cos θ, -sin θ` scaled by a config speed), analogous to `angleStartingCoordinates` in initial-conditions.js:28-40 but for a circle rather than a fixed launch strip.
- `centerBall` (index 1): stationary (`startVx=startVy=0`) at `arenaCenter`, `types: 'kinematic'` (constant-velocity code path never touches it since v=0).
- **No `Boundary` entity** in the `entities` array passed to `Engine.step()` — arena-exit is checked separately, outside `Engine.step`.
- Confirmed by tracing `Engine.step()` (Engine.js:26-58): if no `Boundary` is present, the `others` loop for each ball just contains the other ball; `CollisionDetector.detect()` dispatches to `collideCirc` for `CIRCLE`-vs-`CIRCLE` (CollisionDetector.js:53-64) regardless of whether a boundary exists elsewhere in the array. Confirmed the collision-or-miss case (α large enough to miss) requires **no special-casing**: a `KINEMATIC` entity just does `x += vx; y += vy` every frame unconditionally (Engine.js:38-40), so a non-colliding ball sails straight through and out the far side with zero extra code — this is exactly the existing behavior, reused for free.

**Mass ratio k → center-ball size (concrete formula):** `PhysicsEntity`'s constructor **overwrites** the `mass` param with `density * diameter**2` (PhysicsEntity.js:59) — mass is derived from diameter, not set independently, *unless* the caller manually overrides `.mass` post-construction (which is exactly what rect mode does at physics-trial.js:187-192, explicitly commented "constructor overwrites mass... Python runner sets mass to the condition ratio"). Since the locked decision requires the center ball's **size** (not just an internal mass number) to scale with k, the disc-mode path should do the *opposite* of rect mode: **do not override `.mass` post-construction** — instead set `centerBall.diameter = baseDiameter * Math.sqrt(k)` and let the constructor's built-in `density*diameter²` formula produce the correct *relative* mass ratio automatically (verified: `solver.resolve`'s `resolve_circle` only uses `player.mass`/`entity.mass` as a ratio in scale factors — CollisionDetector/solver.js:34-46 — so relative mass ratios computed via diameter² are physically equivalent to Long's literal mass-ratio manipulation). Default levels config-driven: `CONFIG.DISC.mass_ratio_levels = [3.375, 1, 0.422]` (retunable per CONTEXT).

**12 spawn positions + jitter:** `baseAngle = i * 30°` for `i in 0..11`; `jitteredAngle = baseAngle + jitter` where jitter magnitude/distribution is Claude's discretion per CONTEXT. Straightforward `Math.cos`/`Math.sin` application; no special utility needed beyond what a new generator module computes inline.

**α (relative-angle) 50%-collision calibration — recommend an analytic approach (not iterative simulation):** the collision/miss boundary is a pure geometry problem — impact parameter `b = R_spawn * sin(α)` for a straight radial-inward trajectory offset by angle α; collision occurs iff `b <= r_moving + r_center`. This closed-form lets you solve directly for the critical `α_threshold = asin((r_moving + r_center) / R_spawn)` and then invert a Gaussian CDF (`Φ(α_threshold/σ) - Φ(-α_threshold/σ) = target_rate`) to find the σ that yields the config-driven target collision rate, computed once at trial-generation time — no Monte Carlo search needed. This satisfies "config-driven target rate" cleanly and is cheap to implement with `Math.erf`-free Gaussian-quantile approximations already common in small utility libs, or a simple numeric root-find (bisection on σ) if an analytic inverse-CDF isn't wanted.

### 4. Response modality — click the rim, timed go-cue, keep confidence slider

**Rim-click / angle recovery — recommend simplification over a strict hit-test:** rather than building a new `hitTestRing`/annulus primitive in `coordinates.js` (analogous to `hitTestRect`/`hitTestCircle`, coordinates.js:123-149) that requires the click to land within a thin tolerance band of the circumference, recommend deriving the predicted exit angle directly from **any** click via `Math.atan2(clickNormY - centerY, clickNormX - centerX)` — this is robust to imprecise clicking (a participant clicking slightly inside or outside the rim still yields a well-defined angle) and avoids a finicky new geometry primitive. A minimal "was this in the response zone at all" gate (e.g., click must be farther than some small radius from center, to avoid degenerate atan2 near the origin) is enough; exact tolerance is Claude's discretion.

**Go-cue state machine — genuine PHASE enum extension needed, not just a config flag.** Current enum: `WAITING | ANIMATING | PREDICTING` (physics-trial.js:28). Rect mode's `PREDICTING`/`ANIMATING` phases both accept a catch-zone click immediately (comment at physics-trial.js:516-518: "the catch zone is active as soon as the animation starts... participants can respond at any time during or after the animation"). Long's paradigm requires the **opposite**: after occlusion, the rim must be shown red (non-responsive) for a delay, then flip green (go-cue) before clicks are accepted. This needs a **new phase** — e.g. `OCCLUDED` — inserted between "balls hidden" and "click accepted," with the click-acceptance check at physics-trial.js:519-528 gated by `phase === PHASE.PREDICTING` (post-go-cue) rather than accepting during `ANIMATING` as rect mode does. This is a real behavioral divergence from rect mode's state machine, not just a rendering difference — flag as the biggest single state-machine change (see Risks below).

**Confidence slider:** `createConfidenceSlider(trialIndex)` (physics-trial.js:560-582) reads only `CONFIG.CONFIDENCE_SLIDER` and `trialIndex` — arena-mode-agnostic already. No changes needed; call it identically after disc trials.

### 5. Manipulations — mass ratio k, 50% calibration, JS-runtime seeded generation

**PRNG reuse gotcha:** `distractor-generator.js`'s `makeRng(seed)` (mulberry32, lines 10-18) is **not exported** — only `generateDistractors` is (`export function generateDistractors`, line 36). "Reuse the mulberry32 pattern" therefore means either (a) duplicate the same ~8-line function verbatim into the new disc-trial-generator module (keeps Phase-4's file at zero diff, matches "strictly additive" ethos), or (b) refactor `distractor-generator.js` to `export function makeRng` and import it from the new module (slightly cleaner, but touches a Phase-4 validated file). Recommend (a) for this phase given the explicit byte-for-byte-unaffected requirement on existing behavior — the refactor in (b) is behavior-preserving but is still a diff to a file phase 6 doesn't need to touch.

**Runtime generation, no CSV:** the new generator function takes `(numTrials, seed, discConfig)` and returns an array of per-trial disc params (spawn index, jittered angle, α, mass ratio k, computed entity_config) — called once during `buildTimeline()` in experiment.js (same place `metadata`/`paths` are currently loaded, experiment.js:84-86), gated by `CONFIG.ARENA_MODE === 'disc'`.

### 6. Units & feedback — DVA scaling, circular error, adapted bias/reward_target machinery

**DVA metadata collection — no existing collection mechanism; browsers cannot auto-detect physical screen size.** `window.screen.width/height` are in CSS pixels, not physical mm — there is no reliable browser API for physical display size. Verified: jsPsych ships an official plugin (`@jspsych/plugin-virtual-chinrest`, not currently in `jspsych/package.json`) built exactly for this — Li, Joo, Yeatman & Reinecke's credit-card-calibration + blind-spot viewing-distance-estimation method. It returns `px2mm`, `px2deg`, `view_dist_mm` directly (MEDIUM confidence — verified via official jsPsych docs page, not tested in this repo). Two options for the planner:
  - **(A) Self-report (MVP-safe default):** add 1-2 new fields to the existing `demographics.json` SurveyJS file (surveys/demographics.json — currently `age`/`location`/`handedness`/`vision`/`gender`/`education`, no screen/distance fields) asking for screen diagonal size (inches) and typical viewing distance (cm), following the existing `comment`/`rating` element pattern (demographics.json:12-80). Lower engineering cost, lower measurement accuracy, zero new npm dependencies, fits "config-driven, retunable" project ethos best as a v1.
  - **(B) `@jspsych/plugin-virtual-chinrest` (higher rigor):** new npm dependency; needs a new `<script>` tag + CSS `<link>` in `jspsych/index.html` (following the exact pattern at index.html:9-11,33-37) and a new timeline trial in `experiment.js` before the main block. Higher measurement accuracy, more participant burden (credit-card resize + blind-spot task), consistent with the DVA discipline emphasized by the Eicke-Kanani reference.
  
  This is explicitly Claude's Discretion per CONTEXT ("Whether DVA scaling reuses/extends existing coordinate utils or adds a new module") but the collection-source choice (A vs B) is a genuinely open sub-question the planner must decide, since it determines new-dependency scope.

**DVA conversion util — new module recommended:** `jspsych/src/utils/dva.js` (or extend `coordinates.js`, since that module already documents the height-unit coordinate system, coordinates.js:1-24). Needs: `degToNorm(degrees, viewingDistanceMm, screenWidthMm, canvasHeightPx)` and inverse. Formula (see Domain Math below). `coordinates.js` currently has `normSizeToPixel` (line 66-68) but no size-only inverse (`pixelSizeToNorm`) — trivial one-liner if needed (`sizePx / canvasHeight`), can be added additively.

**Circular error metric — new code in `feedback-trial.js`, existing Euclidean path untouched.** Because both predicted and true/feedback exit points are angles on a common-radius circle, they can be converted to xy on the rim (`center + R*(cos θ, sin θ)`) and the *existing* ghost-ball/error-line/crosshair rendering machinery (feedback-trial.js:183-218) can be reused nearly as-is for **display**. But **scoring must use angular/circular distance, not Euclidean chord distance** — circular-statistics convention (von Mises framework, matches CONTEXT's explicit call-out) — computed directly in angle space, not derived from the xy chord. See Domain Math below for the formula.

**Bias-formula wraparound gotcha (real correctness bug if missed):** the Phase 5 formula `feedback_endpoint = PV + bias × (PA − PV)` (feedback-trial.js:14-16, computed at lines 356-371 for xy) is a **linear** interpolation. Applied naively to angles it breaks at the ±180° wrap (e.g. `pv_angle = 170°`, `pa_angle = -170°` → naive `pa - pv = -340°` instead of the correct short way around, `+20°`). The disc-mode adaptation needs a circular-safe interpolation: compute the wrapped difference first (`atan2(sin(pa-pv), cos(pa-pv))`), then `feedback_angle = pv_angle + bias * wrapped_diff`, re-wrapped to `(-π, π]`. Must be a distinct helper (e.g. `angleLerp(pv, pa, bias)`), not a copy-paste of the xy formula. Flag explicitly for the plan's task list and test cases (include a wrap-boundary test, e.g. pv/pa straddling ±180°).

**reward_target dispatch:** `CONFIG.FEEDBACK.reward_target` ('displayed'/'pv'/'pa', config.js:80-85; dispatch at feedback-trial.js:158-169) is arena-mode-agnostic in structure — the same three-way switch works for angular endpoints, just computing `scoringDistance` via the circular formula instead of `Math.sqrt(dx*dx+dy*dy)` (feedback-trial.js:172).

## Domain Math (verified)

### Circular (angular) error between two angles
Standard circular-statistics formula (von Mises / circular-data convention, e.g. Fisher's *Statistical Analysis of Circular Data*; also the `circ_dist` convention in the widely-used CircStat toolbox). For two angles `θ1, θ2` in radians:

```
signed_diff = atan2(sin(θ1 - θ2), cos(θ1 - θ2))   // wraps to (-π, π], numerically robust
angular_error = abs(signed_diff)                   // magnitude, in [0, π]
arc_length_error = R * angular_error               // if an arc-length metric is wanted instead
```

Prefer the `atan2(sin(d), cos(d))` form over a raw modulo (`((d + π) % 2π) - π`) — it avoids sign/edge-case bugs at exactly ±π and is the standard robust idiom. HIGH confidence — this is textbook, not something requiring further verification.

### Degrees of visual angle (DVA) conversion
Standard formula, confirmed via web search against multiple independent sources (OpenSesame docs, SR Research eye-tracking reference, PsychoPy community):

```
dva = 2 * atan(size / (2 * distance))        // size, distance in same physical units (e.g. mm)
size = 2 * distance * tan(dva / 2)           // inverse — what you need to size the disc
```

To turn a target `dva` (e.g. Long's 14.5°) into on-screen pixels/height-units:
```
size_mm  = 2 * viewingDistanceMm * tan(dva_deg * π/180 / 2)
px_per_mm = canvasWidthPx / screenWidthMm     // requires physical screenWidthMm (self-report or calibration — NOT auto-detectable, see decision 6)
size_px  = size_mm * px_per_mm
size_norm = size_px / canvasHeightPx           // per this repo's height-unit convention (coordinates.js:1-24)
```
HIGH confidence on the formula itself; MEDIUM confidence on the "browsers cannot auto-detect physical screen size" claim's implication for UX design (verified via jsPsych's own virtual-chinrest plugin existing specifically to solve this problem — if it were auto-detectable, that plugin's calibration flow would be unnecessary).

### Circle-boundary exit detection for a moving point/ball
For a ball at position `(x, y)` with radius `r`, arena center `C = (cx, cy)`, arena radius `R`:
```
distFromCenter = Math.sqrt((x-cx)**2 + (y-cy)**2)   // match existing CollisionDetector.collideCirc style (sqrt, not hypot — CollisionDetector.js:12,17 explicitly notes hypot has a different rounding path; match that convention for consistency if exactness matters)
exited = distFromCenter >= (R - r)
exitAngle = Math.atan2(y - cy, x - cx)               // world-coordinate angle, radians
```
Run this check once per frame in the new disc animation-loop branch, immediately after `Engine.step()` advances the moving ball's position — analogous to how rect-mode's `animationLoop` checks `liveEntities[0].collision_flag === 'catch'` after `Engine.step()` (physics-trial.js:412-431) to decide the WAITING→PREDICTING transition. HIGH confidence — straightforward geometry, consistent with the codebase's existing conventions.

## Biggest Integration Risks (ranked)

1. **`physics-trial.js` state machine — highest risk, highest line-count surface.** Six distinct junctures need arena-mode branches: `static info.parameters` (new params), live-entity construction (physics-trial.js:169-193 — cannot reuse the existing manual-2-ball branch since it unconditionally does `new Boundary(cfg.boundary)` at line 184), `render()` (line 271-286, unconditional `drawCatchZone()` at 277), `getClickedName()` (line 292-311, `hitTestRect` against `CATCH_ZONE` at 306), `animationLoop()`'s live-mode transition logic (line 391-449, keyed on `collision_flag === 'catch'` which has no disc analog), and `endTrial()`'s data schema (line 327-345). **Mitigation:** delegate disc-specific logic to a new sibling module (e.g. `plugins/disc-arena.js`) called only inside `if (trial.arena_mode === 'disc')` branches, so every existing rect-mode line of code stays in an untouched `else` — makes "rect mode is byte-for-byte unaffected" trivially verifiable by diff.

2. **True-endpoint tracking is semantically inverted between rect and disc modes — easy to copy-paste wrong.** Rect mode's instructions are "click the red ball (Ball A/cubeA) to launch it; predict where the blue ball (Ball B/cubeB) will land" — the *struck* ball (`liveEntities[1]`) is tracked for `true_endpoint_x/y` (physics-trial.js:432-434, 468-476). Disc mode's paradigm is the opposite: the **moving** ball (spawns on rim, travels inward, collides, continues, exits) is the one whose position is tracked — the **center** ball never moves at all. If disc code reuses the "track index 1" pattern by copy-paste, it will silently track the wrong (stationary) ball. Must explicitly track the moving ball's position at its arena-exit frame.

3. **Mass-ratio ≠ mass-override for disc mode — inverse of the rect-mode pattern.** Rect mode explicitly overrides `.mass` post-construction to decouple it from diameter (physics-trial.js:187-192, with an explanatory comment). Disc mode's requirement ("center ball SIZE scales with k") needs the *opposite*: do not override mass, instead scale `diameter` and let `PhysicsEntity`'s built-in `density*diameter²` formula (PhysicsEntity.js:59) produce the correct relative mass ratio. If a planner pattern-matches the rect-mode override code without noticing this inversion, the ball will change mass but not visual size (violating the locked decision).

4. **DVA metadata collection is a genuinely new UX flow with no existing precedent in this codebase**, and the underlying physical-screen-size input cannot be browser-detected — requires either a new survey question (self-report, low rigor) or a new npm dependency + new calibration trial (`@jspsych/plugin-virtual-chinrest`, higher rigor, more participant burden). This is a decision with UX and data-quality consequences beyond pure code risk; flag for explicit planner/user sign-off rather than defaulting silently.

5. **Angular bias-interpolation wraparound bug** — a linear `PV + bias*(PA-PV)` formula applied naively to angles breaks at ±180°. Must be a distinct `angleLerp`-style helper with wrap-safe difference computation, with an explicit wrap-boundary test case. Easy to miss since the xy version (feedback-trial.js:356-371) looks superficially identical to what a naive angular port would look like.

6. **mulberry32 PRNG (`makeRng`) is module-private in `distractor-generator.js`** (not exported) — "reuse the pattern" requires duplicating the ~8-line function into the new generator module, not importing it directly. Minor, but will cause an import error if assumed exportable.

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---|---|---|---|
| Physical viewing-distance / screen-size measurement | A custom on-screen ruler/ID-card calibration UI | `@jspsych/plugin-virtual-chinrest` (if rigor is chosen over self-report) | Peer-reviewed method (Li, Joo, Yeatman & Reinecke), already packaged as an official jsPsych plugin with the exact `px2mm`/`view_dist_mm`/`px2deg` outputs this phase needs — reinventing it is strictly worse for negligible savings. |
| Circular boundary / arena-exit collision math | A `Boundary`-subclass or `CollisionDetector.collideBound` extension for circles | A standalone per-frame geometric check (`dist(pos,center) >= R-r`) outside `Engine.step` | The existing `collideBound` is a fragile 4-way if/else with position-mutation side effects tuned exactly for rectangular edges (CollisionDetector.js:28-43); extending it for circles risks the explicit byte-for-byte rect-mode guarantee for zero benefit, since the two-ball collision physics (the only physics disc mode actually needs from the engine) works unmodified without any boundary entity at all. |
| Angle-difference / wraparound math | Ad hoc `if (diff > 180) diff -= 360` branching | `atan2(sin(d), cos(d))` | Standard, numerically robust idiom from circular statistics; branching versions are a common source of off-by-one/sign bugs at the exact wrap boundary. |

## Open Questions

1. **Self-report vs. `virtual-chinrest` for viewing-distance/screen-size collection (decision 6).**
   - What we know: browsers cannot auto-detect physical screen size; both approaches are viable; the official jsPsych plugin exists and is well-documented.
   - What's unclear: acceptable participant burden / measurement-error tolerance for this study; whether a new npm dependency is welcome mid-milestone.
   - Recommendation: default to self-report (survey field) as the phase-6 deliverable, structured so swapping in `virtual-chinrest` later only touches the metadata-acquisition step, not the DVA-conversion math or the disc-sizing consumer code.

2. **Exact response-zone tolerance for "click the rim" (decision 4).**
   - What we know: deriving the angle via `atan2` from any click works and is robust; CONTEXT leaves rendering/interaction details to discretion.
   - What's unclear: whether a minimum/maximum click-distance-from-center gate is needed to prevent degenerate near-center clicks, and whether that gate should be visually indicated (e.g. a thin ring UI) even if not strictly hit-tested.
   - Recommendation: implement the ungated `atan2` approach first; add a soft radius gate only if UAT reveals participants clicking near the center.

3. **Go-cue/occlusion timing values** — explicitly deferred per CONTEXT (Long's exact 0.87s/2.5s/1-min-preview timings are a later tuning task), but the phase still needs *some* config-driven placeholder duration for the new `OCCLUDED` phase to be testable. Recommend a `CONFIG.DISC.occlusion_ms` / `go_cue_delay_ms` knob with an arbitrary default (e.g. 1000ms) explicitly marked "needs tuning," rather than blocking phase 6 on picking the "right" number.

4. **α-calibration analytic-vs-simulation choice** — recommended analytic (closed-form impact-parameter + Gaussian-quantile inversion) above; flagged as Claude's discretion per CONTEXT, but the analytic route is strictly cheaper to implement and verify than a Monte-Carlo search, so unless there's a reason to expect the impact-parameter geometry to be inaccurate (e.g. non-radial actual trajectories after jitter interacting with occlusion timing), analytic is the recommended default.

## Sources

### Primary (HIGH confidence — read directly from this repo)
- `jspsych/src/config.js`, `jspsych/src/plugins/physics-trial.js`, `jspsych/src/plugins/feedback-trial.js`, `jspsych/src/engine/{Boundary,constants,Engine,CollisionDetector,PhysicsEntity,solver,OnBounce,EntityManager,index}.js`, `jspsych/src/utils/{coordinates,distractor-generator,initial-conditions,csv-loader,score-tracker}.js`, `jspsych/src/experiment.js`, `jspsych/src/surveys/survey-trials.js`, `jspsych/surveys/demographics.json`, `jspsych/index.html`, `jspsych/package.json`.
- `.planning/phases/06-radial-arena-config/06-CONTEXT.md` — locked decisions and discretion boundaries.

### Secondary (MEDIUM confidence — verified via official docs / cross-referenced web sources)
- jsPsych official docs, `plugin-virtual-chinrest` page (fetched) — plugin purpose, data fields (`px2mm`, `px2deg`, `view_dist_mm`), calibration method (Li, Joo, Yeatman & Reinecke).
- DVA formula cross-checked against OpenSesame's "Degrees of visual angle" documentation and SR Research's visual-angle reference page (both independently state `θ = 2*atan(size/(2*distance))`).

### Tertiary
- None used as load-bearing — circular-error and exit-detection formulas are standard/textbook and not sourced from a single web page.

## Metadata

**Confidence breakdown:**
- Codebase integration points (files/lines/functions): HIGH — read directly, cross-checked call sites.
- Engine "no circular boundary / gravity already off" findings: HIGH — traced through `Engine.step`/`PhysicsEntity`/`initial-conditions.js` construction paths explicitly.
- DVA collection UX pattern recommendation: MEDIUM — the plugin's existence/API is verified; the recommendation to default to self-report over it is a judgment call, not a verified fact.
- Circular-error and exit-detection formulas: HIGH — standard, uncontested math.

**Research date:** 2026-07-09
**Valid until:** No expiry concern — this research is tied to the current state of the repo (commit `4af84c4` / branch `feature/jspsych-phases-3-4-5`), not to external library versions that could drift. Re-verify file:line citations if substantial refactoring lands on `physics-trial.js`/`feedback-trial.js`/`engine/` before this phase is planned.
