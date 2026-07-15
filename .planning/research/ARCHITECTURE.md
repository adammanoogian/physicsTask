# Architecture Research: Scenario-Generic Platform + Single-Body Tier (v2.0)

**Domain:** jsPsych psychophysics experiment platform — physics-prediction task family
**Researched:** 2026-07-15
**Confidence:** HIGH (current-codebase mapping, based on direct file reads) / MEDIUM (new-module design proposal — internal architecture decision, not externally verifiable against docs)

**Scope note:** This document targets the **jsPsych codebase** (`jspsych/src/`) as the primary build surface, per the jsPsych-first rule. The Python precompute pipeline (`physicsTask/`) is treated as legacy/reference — `CONFIG.PHYSICS_MODE = 'live'` already bypasses it for rect and disc trials, and this document recommends the new single-body scenarios do the same (see "Scope decision: Python side" below). The design spec (`~/Downloads/physicsTask_scaling_design.md`) Section 2.0 proposes edits to `core/engine.py` / `experiment/conditions.py` / `experiment/runner.py` / `scripts/` — every recommendation below is the JS-codebase translation of that same intent, not a literal port.

---

## Standard Architecture

### System Overview — current (v1.0, as-built)

```
┌──────────────────────────────────────────────────────────────────────────┐
│ experiment.js  (timeline builder)                                         │
│   CONFIG.ARENA_MODE gate: 'rect' branch | 'disc' branch (buildDiscBlock)  │
└───────────────┬─────────────────────────────────┬────────────────────────┘
                │ rect                             │ disc
                ▼                                  ▼
┌───────────────────────────┐        ┌─────────────────────────────────────┐
│ utils/initial-conditions.js│        │ utils/disc-trial-generator.js       │
│  buildEntityConfig(meta)  │        │  generateDiscTrials(n, seed, cfg)   │
│  (metadata-row -> config) │        │  (seeded, θ-knob shuffled cycles,   │
│                            │        │   PV/PA shadow-sim via              │
│                            │        │   utils/disc-physics.js)            │
└───────────────┬───────────┘        └───────────────┬─────────────────────┘
                │ entity_config                        │ entity_config + θ
                ▼                                       ▼
┌──────────────────────────────────────────────────────────────────────────┐
│ plugins/physics-trial.js   (PHASE state machine: WAITING/ANIMATING/       │
│                              OCCLUDED/PREDICTING)                         │
│   arena_mode==='disc' ? delegate to plugins/disc-arena.js                 │
│                        : inline rect Michotte logic (CATCH_ZONE rect)     │
│   response_mode==='discrimination' nests ONE level inside arena_mode      │
│   ==='disc' (Phase 7 pattern)                                             │
└───────────────┬─────────────────────────────────┬────────────────────────┘
                │ Engine.step() (rect, unmodified) │ stepDiscFrame() (disc,
                │                                    │ engine.js untouched —
                │                                    │ manipulation layered in
                │                                    │ utils/disc-physics.js)
                ▼                                    ▼
┌──────────────────────────────────────────────────────────────────────────┐
│ engine/  (Engine.js, PhysicsEntity.js, Boundary.js, CollisionDetector.js, │
│           OnBounce.js, solver.js) — ported bit-identical from             │
│           physicsTask/core/engine.py. NEVER modified by disc mode.       │
└──────────────────────────────────────────────────────────────────────────┘
                │
                ▼
┌──────────────────────────────────────────────────────────────────────────┐
│ endTrial() -> jsPsych data row (rect schema | disc schema)                │
│ plugins/feedback-trial.js -> PV/PA bias-interpolated ghost + score        │
│ on_finish -> CSV download (jsPsych.data.get().csv())                      │
└──────────────────────────────────────────────────────────────────────────┘
```

**The load-bearing precedent this whole v2.0 design rests on:** disc mode (Phase 6/7) already solved "add a new physics paradigm without touching the validated engine" by inventing a **sibling stepper** (`utils/disc-physics.js::stepDiscFrame`) that calls the untouched `Engine.step()` for ballistic integration and layers its own manipulation math (egress rotation, one-shot collision latch, temporal-gap freeze) *around* it, in a module Engine.js/solver.js never import. `engine/*.js` has **zero disc-specific code**. This is precisely the pattern the design spec's Python "Phase 0" section asks for (`core/engine.py` edits) — in the JS codebase, the equivalent move is "don't edit `engine/*.js` at all; add another sibling stepper," and it is *already proven* by disc mode's shipped, tested code. Section 2.0 of this document treats that as the primary architectural finding.

### System Overview — target (v2.0, Phases 8-12)

```
┌──────────────────────────────────────────────────────────────────────────┐
│ config.js                                                                 │
│   CONFIG.ARENA_MODE  (unchanged: 'rect' | 'disc' — render/response       │
│                        SURFACE: free canvas vs radial rim)               │
│   CONFIG.SCENARIO    (NEW, orthogonal axis — WHICH physics generator:    │
│                        'michotte' (default) | 'disc_launch' | 'bounce' | │
│                        'projectile' | 'pendulum')                        │
│   CONFIG.SCENARIOS.<id>  (NEW, per-scenario θ-knob levels/config block,  │
│                        same shape convention as CONFIG.DISC)             │
└───────────────┬────────────────────────────────────────────────────────┘
                │
                ▼
┌──────────────────────────────────────────────────────────────────────────┐
│ scenarios/registry.js  (NEW) — getScenario(id) -> {generate, arena,      │
│   delegate, thetaKeys, neutralTheta}. Single source of truth; no          │
│   scenario name hardcoded anywhere else.                                  │
└───────────────┬────────────────────────────────────────────────────────┘
                │
    ┌───────────┼───────────┬───────────────┬───────────────┐
    ▼           ▼           ▼               ▼               ▼
michotte.js  disc_launch.js  bounce.js   projectile.js   pendulum.js
(thin wrap   (thin wrap      (NEW,       (NEW,           (NEW, analytic
 of existing  of existing     Phase 9)    Phase 10)        θ(t), Phase 11
 initial-     disc-trial-                                 — no Engine.step
 conditions)  generator)                                   at all)
    │           │               │               │               │
    │           │          sibling stepper  sibling stepper      │ (precomputed
    │           │          step<Id>Frame()  step<Id>Frame()      │  path_data,
    │           │          (Engine.step +   (Engine.step +       │  reuses the
    │           │           reflection_deg   drift_accel          │  ORIGINAL
    │           │           post-bounce      occlusion-phase      │  Phase-1
    │           │           rotation)        nudge)                │  replay path)
    └───────────┴───────────────┴───────────────┴──────────────────┘
                                    │
                                    ▼
┌──────────────────────────────────────────────────────────────────────────┐
│ engine/*.js — Engine.js, PhysicsEntity.js, Boundary.js, OnBounce.js,      │
│   solver.js, CollisionDetector.js — TARGET: ZERO modifications across    │
│   Phases 8-11 (see "Engine hooks" below — everything is either an        │
│   already-exposed constructor param or a sibling-stepper addition).      │
└──────────────────────────────────────────────────────────────────────────┘
                                    │
                                    ▼
┌──────────────────────────────────────────────────────────────────────────┐
│ plugins/physics-trial.js — gains a `scenario` param (default 'michotte') │
│   nested INSIDE the existing arena_mode branch (same nesting discipline  │
│   Phase 7 used for response_mode). rect+michotte path is BYTE-FOR-BYTE   │
│   unchanged (untouched else-branch).                                     │
│ utils/scenario-arena.js (NEW) — free-2D-click render/response delegate   │
│   for rect-canvas scenarios (parallel to disc-arena.js).                 │
└───────────────┬────────────────────────────────────────────────────────┘
                │
                ▼
┌──────────────────────────────────────────────────────────────────────────┐
│ endTrial() row: base schema (rect|disc, UNCHANGED) + Object.assign(       │
│   trialData, { scenario_id, <theta-knob columns>, ground_truth_endpoint_* │
│   violation_endpoint_* }) — additive, same "extend not replace" idiom    │
│   Phase 7 used for the discrimination schema.                            │
│ plugins/feedback-trial.js — createScenarioFeedbackTrial() generalizes    │
│   the PV/PA -> ground_truth/violation naming; bias-interpolation reuses  │
│   angleLerp (angular endpoints) / linear lerp (xy endpoints) unchanged.  │
└───────────────┬────────────────────────────────────────────────────────┘
                │
                ▼
┌──────────────────────────────────────────────────────────────────────────┐
│ [Phase 12] physicsTask/analysis/ (NEW, Python, offline) — reads the      │
│   widened jsPsych CSV export; per-scenario psychometric functions,       │
│   shared comparison axes (|θ|, occluded-duration×hidden-events,          │
│   endpoint entropy, representational-momentum baseline).                 │
└──────────────────────────────────────────────────────────────────────────┘
```

### Component Responsibilities

| Component | Status | Responsibility |
|-----------|--------|-----------------|
| `jspsych/src/config.js` | **MODIFY (additive)** | Add `CONFIG.SCENARIO` (default `'michotte'`) and `CONFIG.SCENARIOS.{bounce,projectile,pendulum}` blocks, following the `CONFIG.DISC` shape convention (θ-knob `*_levels` arrays, shuffled-cycle idiom). `CONFIG.ARENA_MODE`/`CONFIG.DISC` untouched. |
| `jspsych/src/scenarios/registry.js` | **NEW** | Single dispatch table: `scenario_id -> {generate, arena, delegate, thetaKeys, neutralTheta}`. Enforced single source of truth (toolbox mandate precedent from `CONFIG.STAIRCASE.condition_axes`: no scenario list hardcoded in two places). |
| `jspsych/src/scenarios/michotte.js` | **NEW (thin wrapper)** | Wraps `utils/initial-conditions.js::buildEntityConfig` unchanged. Zero new logic — exists only so the registry has one entry per `arena==='rect'` scenario. |
| `jspsych/src/scenarios/disc_launch.js` | **NEW (thin wrapper)** | Wraps `utils/disc-trial-generator.js::generateDiscTrials` unchanged. Registers the *existing* disc paradigm as `scenario_id: 'disc_launch'` so it participates in the same registry/schema without behavior change. |
| `jspsych/src/scenarios/bounce.js` | **NEW (Phase 9)** | Seeded generator, mirrors `disc-trial-generator.js`'s shape: θ knobs `restitution_mult`, `reflection_deg`, `gravity_mult`; ground-truth/violation shadow-sim pair; endpoint = apex-y or landing-x of the nth bounce. |
| `jspsych/src/scenarios/projectile.js` | **NEW (Phase 10)** | Seeded generator; θ knobs `gravity_mult`, `drift_accel`, `drag_mult`; endpoint = landing-x on ground plane. |
| `jspsych/src/scenarios/pendulum.js` | **NEW (Phase 11)** | Analytic generator (closed-form `θ(t) = θ0·cos(√(g/L)·t)`), **no Engine.step at all**; θ knobs `period_mult`, `phase_inversion`, `anti_damping_gain`; endpoint = angle/position at a future phase. Emits `path_data`-shaped frame arrays, reusing the original Phase-1 precomputed-replay branch of `physics-trial.js`. |
| `jspsych/src/utils/scenario-arena.js` | **NEW** | Render/response delegate for rect-canvas non-Michotte scenarios: free-2D-click response zone (not the fixed `CONFIG.CATCH_ZONE` rectangle), ball/trajectory rendering, endpoint extraction. Parallel in shape to `plugins/disc-arena.js`. |
| `jspsych/src/utils/bounce-physics.js` | **NEW (Phase 9)** | Sibling stepper `stepBounceFrame(entities, state)`: calls `Engine.step()` unmodified, then — only when `entity.collision_flag === 'side'\|'vert'` and `reflection_deg !== 0` — rotates the post-bounce velocity vector using a **new, local** `rotateVector()` helper (duplicated, not shared, per the repo's established mulberry32-duplication convention — see Pitfall below). |
| `jspsych/src/utils/projectile-physics.js` | **NEW (Phase 10)** | Sibling stepper `stepProjectileFrame(entities, state, opts)`: calls `Engine.step()`, then applies `drift_accel` to `vx` **only for frames at/after occlusion onset** and **only on the violation rollout** — a direct generalization of `disc-physics.js`'s "manipulation lives outside `Engine.step`" pattern. |
| `jspsych/src/engine/*.js` | **DO NOT MODIFY** (target: zero diff, Phases 8-11) | `Engine.js`, `PhysicsEntity.js`, `Boundary.js`, `OnBounce.js`, `solver.js`, `CollisionDetector.js` stay byte-for-byte unchanged. `gravity_mult`/`restitution_mult` are **already** exposed as constructor params (`realGravity`, `restitution`) — no new engine field needed. `reflection_deg`/`drift_accel` live entirely in the new sibling-stepper modules above. |
| `jspsych/src/plugins/physics-trial.js` | **MODIFY (additive)** | Add `scenario` param (default `'michotte'`, parallel to `arena_mode`/`response_mode`). Dispatch nests inside the existing `arena_mode` branches (Pattern 3 below); the untouched `else` branch keeps rect+Michotte byte-for-byte identical. `endTrial()` row gains `scenario_id` + θ columns via `Object.assign` (extend-not-replace, Phase 7 precedent). |
| `jspsych/src/experiment.js` | **MODIFY (additive)** | Generalize `buildDiscBlock` into `buildScenarioBlock(blockConfig, blockIndex)` driven by `CONFIG.SCENARIO_BLOCKS` (new, parallel to `CONFIG.DISC.blocks`; `null` default = exactly today's single rect-Michotte block, byte-for-byte). |
| `jspsych/src/plugins/feedback-trial.js` | **MODIFY (additive)** | Add `createScenarioFeedbackTrial()` generalizing `createFeedbackTrial`/`createDiscFeedbackTrial`'s PV/PA bias-interpolation to `ground_truth`/`violation` naming for the new scenarios; existing two builders untouched. |
| `jspsych/src/utils/csv-loader.js` | **DO NOT MODIFY** | Bounce/Projectile run entirely in seeded-live mode (no CSV). Pendulum's `path_data` shape is identical to what `loadPaths`/`extractTrueEndpoints` already consume — reused verbatim, zero change, if a precomputed variant is ever wanted. |
| `physicsTask/` (Python: `core/engine.py`, `experiment/runner.py`, `experiment/conditions.py`) | **OUT OF SCOPE for Phases 8-11** | Legacy precompute path, already superseded by `PHYSICS_MODE='live'` for rect+disc. See "Scope decision" below. Only Phase 12 (analysis) touches Python, and only as a new, separate `physicsTask/analysis/` reader of the jsPsych CSV export — it does not modify `core/engine.py`/`runner.py`/`conditions.py`. |

---

## Recommended Project Structure

```
jspsych/src/
├── config.js                    # MODIFY: + CONFIG.SCENARIO, CONFIG.SCENARIOS.*, CONFIG.SCENARIO_BLOCKS
├── experiment.js                # MODIFY: buildDiscBlock -> buildScenarioBlock generalization
├── scenarios/                   # NEW package
│   ├── registry.js              # NEW: scenario_id -> {generate, arena, delegate, thetaKeys, neutralTheta}
│   ├── michotte.js               # NEW: thin wrapper of utils/initial-conditions.js
│   ├── disc_launch.js            # NEW: thin wrapper of utils/disc-trial-generator.js
│   ├── bounce.js                 # NEW (Phase 9): generateBounceTrials()
│   ├── projectile.js             # NEW (Phase 10): generateProjectileTrials()
│   └── pendulum.js                # NEW (Phase 11): generatePendulumTrials() (analytic)
├── engine/                      # UNCHANGED — zero diff target, Phases 8-11
│   ├── Engine.js
│   ├── PhysicsEntity.js
│   ├── Boundary.js
│   ├── OnBounce.js
│   ├── solver.js
│   └── CollisionDetector.js
├── utils/
│   ├── disc-physics.js           # UNCHANGED (existing sibling stepper — the template)
│   ├── bounce-physics.js         # NEW (Phase 9): stepBounceFrame(), simulateBounceTrial()
│   ├── projectile-physics.js     # NEW (Phase 10): stepProjectileFrame(), simulateProjectileTrial()
│   ├── scenario-arena.js         # NEW: free-2D-click render/response delegate (rect, non-Michotte)
│   └── initial-conditions.js     # UNCHANGED (wrapped by scenarios/michotte.js)
├── plugins/
│   ├── physics-trial.js          # MODIFY (additive): + scenario param, nested dispatch
│   ├── disc-arena.js             # UNCHANGED
│   └── feedback-trial.js         # MODIFY (additive): + createScenarioFeedbackTrial()
└── ...

physicsTask/                     # Python — legacy/reference only for Phases 8-11
└── analysis/                    # NEW (Phase 12 only): offline reader of jsPsych CSV export
    └── cross_scenario.py         # per-scenario psychometric functions, shared comparison axes
```

### Structure Rationale

- **`scenarios/` is generator-only** (seeded trial construction: initial conditions, θ draws, ground-truth/violation shadow-sim pair). It never touches rendering or DOM — matches the existing separation between `utils/disc-trial-generator.js` (pure generation) and `plugins/disc-arena.js` (render/response).
- **One sibling-stepper file per scenario that needs live Engine.step()** (`bounce-physics.js`, `projectile-physics.js`), mirroring `disc-physics.js` exactly. Pendulum gets none — it is analytic, so it never imports `engine/*.js`.
- **`registry.js` is the only place a scenario name is spelled as a literal string outside `config.js`/tests.** This directly extends the toolbox-mandate discipline already established for `CONFIG.STAIRCASE.condition_axes` ("config-supplied list, NOT hardcoded axes" — STATE.md decision log) to the scenario axis itself.

---

## Architectural Patterns

### Pattern 1: Sibling Stepper (the load-bearing precedent)

**What:** A new physics paradigm gets its **own** per-frame stepping function (`step<Id>Frame(entities, state, opts)`) that (a) calls the unmodified `Engine.step()` for ballistic integration/collision resolution, then (b) applies scenario-specific manipulation math *after* that call returns, using the entity's post-step state (position, velocity, `collision_flag`) as its trigger. `engine/*.js` is never imported-and-modified — only imported-and-called.

**When to use:** Any new scenario whose violation (θ) needs to change behavior at a *specific physical event* (a wall bounce, a ball-ball collision, an occlusion-boundary crossing) rather than as a constant global engine parameter.

**Already proven by:** `utils/disc-physics.js::stepDiscFrame` — disables Engine-internal resolution for the moving/center pair via `passthroughPairs`, then applies the elastic exchange (with `egress` rotation) exactly once via `resolveDiscCollision`, latched by caller-owned state. Zero lines changed in `engine/Engine.js`/`solver.js` to ship Phase 6.

**Trade-offs:** Duplicates small math (e.g. the `cos_a/sin_a` rotation block already exists in `solver.js`'s egress code AND in `disc-physics.js::resolveDiscCollision`) rather than extracting a shared helper. This is a **deliberate, already-documented repo convention** — `disc-trial-generator.js`'s `makeRng` docstring says explicitly: "duplicated verbatim from distractor-generator.js ... to keep that Phase-4 file at zero diff." The new `bounce-physics.js`'s `rotateVector` helper should be duplicated locally, not extracted into a shared `engine/` or `utils/vector.js` module that `solver.js` would then also need to import — importing it into `solver.js` is itself a diff to a byte-for-byte-parity-critical file, which is the thing to avoid.

**Example (bounce reflection_deg, Phase 9 concrete plan):**
```js
// utils/bounce-physics.js
import Engine from '../engine/Engine.js';

function rotateVector(vx, vy, deg) {
  const rad = deg * Math.PI / 180;
  const c = Math.cos(rad), s = Math.sin(rad);
  return [vx * c - vy * s, vx * s + vy * c];
}

export function stepBounceFrame(entities, state, opts) {
  const ball = entities[0];
  Engine.step(entities, 0); // unmodified — restitution_mult already baked
                            // into Boundary({restitution}) at construction
  if ((ball.collision_flag === 'side' || ball.collision_flag === 'vert')
      && opts.reflectionDeg !== 0 && opts.violation) {
    [ball.vx, ball.vy] = rotateVector(ball.vx, ball.vy, opts.reflectionDeg);
  }
}
```

### Pattern 2: Scenario Registry + Delegate Module

**What:** `scenarios/registry.js` maps a `scenario_id` string to `{generate, arena, delegate, thetaKeys, neutralTheta}`. `delegate` is a module implementing the same 4-function shape `plugins/disc-arena.js` already implements for disc mode: `buildEntities(entity_config)`, `render(ctx, cw, ch, params, state)`, `isClickInResponseZone(...)`, `clickToEndpoint(...)`.

**When to use:** Whenever `physics-trial.js` needs to branch on "which scenario is this," it calls `getScenario(trial.scenario).delegate.X(...)` instead of adding another `if (trial.scenario === '...')` chain inline. Keeps `physics-trial.js`'s growth additive (one new `else if` block per *arena type*, not per scenario).

**When NOT to use:** Michotte and Disc-launch don't need new delegates — their existing inline logic and `disc-arena.js` already satisfy the shape; `scenarios/michotte.js`/`disc_launch.js` register `delegate: null` and `physics-trial.js`'s pre-existing `else` branches stay as the literal fallback (zero new code path for the two behaviors that must remain byte-for-byte identical).

### Pattern 3: Nested-Gate Dispatch (Phase 7 precedent, reused for `scenario`)

**What:** New axes are added as a parameter nested **one level inside** an existing, already-gated branch, never as a new top-level `if` that could shadow existing logic paths.

**Already proven by (STATE.md decision, verbatim):** *"physics-trial.js's response_mode==='discrimination' gate nests ONE LEVEL INSIDE the existing arena_mode==='disc' gate — every Phase 7 discrimination addition ... lives behind this compound gate so the continuous rim-click estimation path stays byte-for-byte diffable."*

**Applied to `scenario`:** `arena_mode==='rect'` branch becomes: `if (trial.scenario !== 'michotte') { /* NEW: registry dispatch */ } else { /* UNCHANGED: rect Michotte inline logic */ }`. The disc branch is untouched (disc-launch's `arena_mode==='disc'` path stays exactly as-is; `scenario` is simply logged as `'disc_launch'` for schema consistency, never branched on inside the disc code).

### Pattern 4: θ=0 Paired Counterfactual via Shadow-Sim (generalizing PV/PA)

**What:** the "paired-rollout principle" the design spec calls "the heart" of the generalization (§1.2) is **already fully implemented** in this codebase under the names PV (physics-violating) / PA (physics-aligned):
- Python `runner.py::run_single_trial`: `cubeC = deepcopy(cubeA); cubeD = deepcopy(cubeB)` are simulated with `physics_conditions` **never applied** to them, while `apply_physics_conditions(cubeA, cubeB, conditions)` is applied only to A/B — an *identical-seed, θ-forced-to-neutral* second rollout.
- JS `disc-trial-generator.js`: `paSim = egressDeg === 0 ? pvSim : simulateDiscTrial(entity_config, {...simOpts, egressOverride: 0})` — same recipe, JS-native.

**Generalization for Phases 9-11:** every new `scenarios/<id>.js` generator must produce exactly this pair from ONE `entity_config` + world seed:
1. `ground_truth = simulate<Id>Trial(entity_config, {theta: NEUTRAL})` (θ forced to identity — `reflection_deg=0`, `drift_accel=0`, `period_mult=1`, etc.)
2. `violation = simulate<Id>Trial(entity_config, {theta: DRAWN})`

**The θ=0 identical-pre-occlusion-history requirement is satisfied by construction, not by extra bookkeeping**, because every proposed knob is gated to act only at/after the manipulation-relevant event:
- Bounce's `reflection_deg` only fires on a wall-bounce `collision_flag`, and trials are drawn so the first wall bounce occurs at/after the occlusion cutoff (mirrors `calculate_cutoff_index`'s existing "collision-to-catch midpoint" logic, generalized to "collision-to-Nth-bounce").
- Projectile's `drift_accel` is explicitly gated `frame >= occlusion_onset_frame` in the sibling stepper (Pattern 1's `opts.violation` flag) — visually identical trajectories before occlusion by construction.
- Pendulum's `period_mult`/`phase_inversion` only diverge the closed-form `θ(t)` after the occlusion timestamp (the analytic function is piecewise: veridical period before cutoff, manipulated period after).

**Trade-off vs. the design spec's proposed renaming (`ground_truth`/`violation` replacing `pv`/`pa`):** recommend **keeping the PV/PA field names as the physical/statistical columns** and introducing `ground_truth`/`violation` only as the new scenarios' column prefixes (e.g., `bounce` emits `violation_endpoint_x/y` + `ground_truth_endpoint_x/y` fresh, since it has no legacy PV/PA readers to break), while rect/disc's existing `true_endpoint_x/y` / `pv_exit_angle` / `pa_exit_angle` stay untouched. This avoids compounding the already-acknowledged Phase-5 schema break (STATE.md: *"any post-hoc analysis script keyed on the old endpoint_mode or error_distance columns will need to be updated"*) with a second one on the same release.

---

## Data Flow

### `(scenario_id, seed, θ)` → data row

```
CONFIG.SCENARIO + CONFIG.SCENARIOS.<id> (θ-knob *_levels arrays)
        │
        ▼
scenarios/registry.js :: getScenario(scenario_id)
        │
        ▼
scenarios/<id>.js :: generate<Id>Trials(numTrials, seed, scenarioConfig)
        │  mulberry32(seed) rng; shuffled-cycle θ draws — SAME idiom as
        │  disc-trial-generator.js's makeCycle() (single-element level array
        │  = zero rng draws = byte-for-byte neutral default, Phase 6/7 rule)
        │
        ├─ build ONE entity_config from the world seed (initial conditions)
        │
        ├─ ground_truth = simulate<Id>Trial(entity_config, θ=NEUTRAL)
        │     via step<Id>Frame() [Pattern 1] — headless, ~100s of frames,
        │     cheap enough to run at experiment-build time (disc-trial-
        │     generator.js's simulateDiscTrial precedent: ~600 frames/call)
        │
        ├─ violation  = simulate<Id>Trial(entity_config, θ=DRAWN)
        │     (Pattern 4 — identical entity_config + seed; only θ differs)
        │
        └─ per-trial record pushed: { entity_config, theta: {...},
             ground_truth: {endpoint, collision/event frame},
             violation:    {endpoint, collision/event frame},
             occlusion metadata }
        │
        ▼
experiment.js :: buildScenarioBlock(blockConfig, blockIndex)
        │  generalizes buildDiscBlock — CONFIG.SCENARIO_BLOCKS ?? [{scenario:
        │  CONFIG.SCENARIO, trials: N, feedback: CONFIG.FEEDBACK.enabled}]
        │  pushes PhysicsTrialPlugin nodes: {scenario: scenario_id, arena_mode,
        │  scenario_params: <one generated trial>, block_index, ...}
        ▼
plugins/physics-trial.js :: trial()
        │  dispatch: arena_mode (rect|disc) -> scenario (michotte|other)
        │  [Pattern 3, nested one level inside the existing arena_mode gate]
        │
        ├─ WAITING/ANIMATING: liveEntities stepped every rAF frame via
        │     step<Id>Frame() [Pattern 1] — physics keeps running through
        │     occlusion; only rendering is masked (see below)
        │
        ├─ OCCLUDED: showBalls=false; positions -> NaN for render() —
        │     "occlusion is a render-layer mask, never a physics operation"
        │     (design spec §1.5) — ALREADY the exact disc-mode behavior;
        │     new scenarios' render code reuses the identical NaN-gate idiom
        │
        └─ PREDICTING: response capture —
              rect+Michotte: CONFIG.CATCH_ZONE rectangle click (unchanged)
              disc:          rim click -> exit angle (unchanged)
              new scenarios: free 2D click anywhere on canvas, via
                              utils/scenario-arena.js::isClickInResponseZone
                              (always true) / clickToEndpoint (identity)
        │
        ▼
endTrial(): base row (rect|disc schema, UNCHANGED) +
    Object.assign(trialData, { scenario_id, <theta columns>,
    ground_truth_endpoint_x/y, violation_endpoint_x/y })
    [Pattern 3 / Phase-7 "extend not replace" idiom]
        │
        ▼
plugins/feedback-trial.js :: createScenarioFeedbackTrial()
    ground_truth <-> violation bias-interpolated ghost + score,
    generalizing createFeedbackTrial/createDiscFeedbackTrial verbatim
        │
        ▼
jsPsych.data -> on_finish -> CSV download (participant_<ts>.csv)
        │
        ▼
[Phase 12] physicsTask/analysis/cross_scenario.py (offline, Python)
    reads the widened CSV; per-scenario psychometric functions over |θ|;
    shared comparison axes (occluded-duration × hidden-events, endpoint
    entropy, representational-momentum/gravity baseline — design spec §1.7)
```

---

## The θ=0 Counterfactual Mechanism (generalized)

| Scenario | θ vector | Neutral (θ=0) reduction | Divergence point (post-occlusion by construction) |
|---|---|---|---|
| Michotte (existing) | `egress_deg`, `temporal`, `overlap`, `mass` | egress=0, temporal=0, overlap=1, mass=1 → PA≡PV | ball-ball collision (existing `cutoff_index` midpoint logic) |
| Disc-launch (existing) | `egress_deg` (struck-ball rotation) | egress=0 → `paSim === pvSim` (identity short-circuit already implemented) | ball-ball collision |
| **Bounce (Phase 9)** | `restitution_mult`, `reflection_deg`, `gravity_mult` | reflection_deg=0 → rotateVector is a no-op; restitution/gravity mult=1 → Boundary/PhysicsEntity constructor args reduce to today's defaults | first post-occlusion wall bounce |
| **Projectile (Phase 10)** | `gravity_mult`, `drift_accel` | drift_accel=0 → sibling stepper's post-step nudge is a no-op; gravity_mult=1 → `realGravity` unchanged | occlusion onset (drift gated to occluded frames only) |
| **Pendulum (Phase 11)** | `period_mult`, `phase_inversion`, `anti_damping_gain` | period_mult=1, no inversion, no damping growth → `θ(t)` is the single veridical closed form for all t | occlusion onset (piecewise analytic function) |

**Key implementation rule carried forward from Pattern 4:** every generator's `simulate<Id>Trial(entity_config, {theta})` function must be a **pure function of `(entity_config, theta)`** — no hidden RNG draws inside the simulate step itself (all randomness happens once, earlier, in the θ-*levels* shuffled-cycle draw). This is what makes `ground_truth`/`violation` calls with the same `entity_config` deterministically diverge **only** in θ, which is what the paired-counterfactual guarantee actually depends on. `disc-trial-generator.js` already follows this rule (`simulateDiscTrial` takes no rng).

---

## Component Boundaries — additive-only guarantee, file by file

| File | Change | Additive guarantee |
|---|---|---|
| `config.js` | + `CONFIG.SCENARIO`, `CONFIG.SCENARIOS.*`, `CONFIG.SCENARIO_BLOCKS` | New top-level keys only; `CONFIG.SCENARIO` default `'michotte'`; `CONFIG.SCENARIO_BLOCKS` default `null` (byte-for-byte old behavior, same as `CONFIG.DISC.blocks` precedent) |
| `experiment.js` | `buildDiscBlock` → generalized `buildScenarioBlock`, called for both rect-Michotte's implicit single block and disc's block array | `discBlocks ?? [...]` null-coalescing precedent (already in the file) extends directly to `scenarioBlocks ?? [{scenario: CONFIG.SCENARIO, ...}]`; existing rect `for (const i of testTrials)` loop is the literal fallback when `scenario==='michotte'` |
| `plugins/physics-trial.js` | + `scenario` param; nested dispatch inside `arena_mode` branches; `endTrial()` gains `Object.assign` block | Every new branch is an `if (trial.scenario !== 'michotte')`/`else` pair around **new** code; the `else` is the pre-existing code, untouched |
| `plugins/feedback-trial.js` | + `createScenarioFeedbackTrial()` | New export; `createFeedbackTrial`/`createDiscFeedbackTrial` untouched |
| `engine/*.js` | none | Zero diff — see Pattern 1 |
| `utils/csv-loader.js` | none | Zero diff — Pendulum reuses existing `loadPaths`/`extractTrueEndpoints` verbatim if it ever needs a precomputed variant |
| `utils/initial-conditions.js`, `utils/disc-trial-generator.js`, `utils/disc-physics.js`, `plugins/disc-arena.js` | none | Wrapped, not modified, by `scenarios/michotte.js`/`scenarios/disc_launch.js` |
| `physicsTask/core/engine.py`, `experiment/runner.py`, `experiment/conditions.py` | none (Phases 8-11) | Explicitly out of scope — see Scope decision below |

---

## Scope decision: Python side

The design spec's §2.0 literally proposes 4 Python edits (`core/engine.py`, `experiment/conditions.py`, `experiment/runner.py`, `scripts/`+`config/`) plus a new `physicsTask/scenario/` package. **Recommendation: do not execute that plan for Phases 8-11.**

Rationale:
1. `CONFIG.PHYSICS_MODE = 'live'` already means rect and disc trials run **entirely in JS**, generated at experiment-build time from a seed — the Python precompute pipeline (`runner.py::run_experiments` → `save_results` → `reduced_paths.csv`/`full_paths.csv`/`full_paths_aligned.csv`) is **not in the runtime loop** for either existing paradigm. It exists as (a) historical validation provenance (`ALL 13 validation scenarios achieve 0.0000e+0 error` — the JS engine's byte-parity proof) and (b) an optional fallback path (`PHYSICS_MODE='precomputed'`, unused by default).
2. Every new θ knob in Phases 9-11 (`reflection_deg`, `drift_accel`, `period_mult`, ...) is implementable entirely in JS sibling-steppers/analytic generators (Pattern 1, Pattern 4) with **no dependency on a Python-side `core/engine.py` change** — Bounce/Projectile/Pendulum's "engine hooks" (per the milestone brief) turn out to be either already-exposed `PhysicsEntity`/`Boundary` constructor params, or new JS-only sibling-stepper math.
3. Editing `physicsTask/experiment/conditions.py`'s `STANDARD_CONDITIONS`/`ConditionSet` machinery would only matter if a **Python-driven precompute path** were reintroduced for these scenarios — nothing in the milestone context requires that; the jsPsych-first rule points the other way.
4. Phase 12 (cross-scenario analysis) is the one place Python *is* the right tool (existing `physicsTask/utils/analysis.py::compute_trajectory_metrics`/`count_collisions` are natural building blocks) — but it is a **new, separate offline reader** (`physicsTask/analysis/cross_scenario.py`) of the jsPsych CSV export, not a modification of `core/engine.py`/`runner.py`/`conditions.py`.

If a future milestone needs Python-generated stimuli again (e.g., a realistic-3D Tier-2 TDW/Physion generator per the design spec's Part 3), that is a different, much later decision and does not affect Phases 8-11's architecture.

---

## Output Schema Widening

**Principle (already the codebase's convention, not new):** additive columns via `Object.assign(trialData, {...})` appended *after* the existing row-literal — the exact idiom Phase 7 used for the discrimination schema (STATE.md: *"Discrimination data schema columns are added via Object.assign(trialData, {...}) AFTER the existing disc row object literal — extend-not-replace"*).

**New columns, emitted only when `scenario !== 'michotte'`:**

| Column | Type | Source |
|---|---|---|
| `scenario_id` | string | `trial.scenario` — emitted on **every** row (rect-Michotte and disc-launch rows too, for consistent joins once mixed-scenario sessions exist) |
| `theta_<knob>` (e.g. `restitution_mult`, `reflection_deg`, `gravity_mult`, `drift_accel`, `period_mult`, `phase_inversion`) | number/bool | scenario's drawn θ vector — one column per `thetaKeys` entry in the registry, `null` for scenarios that don't use that knob (matches disc's existing pattern: `moving_mass: null` when `mass_levels` unset) |
| `ground_truth_endpoint_x` / `_y` (rect scenarios) or `ground_truth_endpoint_angle` (if a future disc-arena scenario) | number | `simulate<Id>Trial(theta=NEUTRAL)` result — the Pattern 4 pair |
| `violation_endpoint_x` / `_y` | number | `simulate<Id>Trial(theta=DRAWN)` result |
| `occlusion_onset_frame` | int | already exists for disc discrimination (`occlusion_onset_frame`); reused verbatim as the shared comparison-axis input (design spec §1.7: "occluded duration × number of hidden dynamic events") |

**Existing schema fields explicitly preserved, not renamed:** `true_endpoint_x/y`, `pv_exit_angle`, `pa_exit_angle`, `ground_truth_exit_angle` (disc), `feedback_bias`, `reward_target`, `displayed_distance`, `scoring_distance` — zero readers break.

---

## Suggested Build Order: Phases 8–12

### Phase 8 — Scenario abstraction ("Phase 0" refactor, JS-native)

**Scope:** `scenarios/registry.js` + `scenarios/michotte.js` + `scenarios/disc_launch.js` (thin wrappers only — zero new physics); `CONFIG.SCENARIO`/`CONFIG.SCENARIO_BLOCKS` additive config; `physics-trial.js`'s `scenario` param wired but dispatching only to the two wrapped existing behaviors; `endTrial()` gains `scenario_id` on every row (no new θ columns yet, since no new scenario exists). **Exit test (mirrors the design spec's Phase-0 exit test verbatim):** rect Michotte and disc-launch runs are byte-for-byte identical through the new registry-mediated path — a regression diff against pre-Phase-8 `git` state, the same discipline Phase 6/7 used throughout.

**Why first:** every later phase (9-12) depends on the registry/dispatch/schema shape existing. Doing it as a pure-wrapper phase (no new physics) isolates "did the abstraction break anything" from "did the new scenario's physics work" — the same incremental-risk logic the design spec itself argues for ("Phase 0 exit test: the existing Michotte task runs unchanged through the new generic path... before any new scenario is added").

### Phase 9 — Bouncing (single-body, *fastest validator*)

**Scope:** `scenarios/bounce.js`, `utils/bounce-physics.js`, `utils/scenario-arena.js` (first implementation — free-2D-click response, needed by Bounce and reused by Projectile/Pendulum), `plugins/physics-trial.js`'s first non-Michotte/non-disc dispatch branch, `createScenarioFeedbackTrial()` in `feedback-trial.js`.

**Why this order (per design spec + this codebase's specifics):** Bounce needs the *least* new machinery — `restitution_mult`/`gravity_mult` are already exposed `PhysicsEntity`/`Boundary` constructor params (zero new engine surface), and `reflection_deg` is a single `if` block in a new sibling stepper (Pattern 1, already proven safe by `disc-physics.js`). It is the cheapest possible end-to-end exercise of: registry dispatch → sibling stepper → free-2D-click response geometry → widened schema → bias-interpolated feedback. Every subsequent scenario reuses `scenario-arena.js` and the schema conventions Bounce establishes.

### Phase 10 — Projectile / Falling (single-body)

**Scope:** `scenarios/projectile.js`, `utils/projectile-physics.js` (reuses `scenario-arena.js` from Phase 9 unchanged).

**Why second:** validates the occlusion-gated force-field technique (`drift_accel` applied only post-occlusion-onset, only to the violation rollout) — a *new* sibling-stepper technique not exercised by Bounce (whose manipulation triggers on a discrete collision event, not a frame-range gate). Sequencing it right after Bounce means the registry/schema/response-zone plumbing is already trusted, so Phase 10 can focus entirely on this one new mechanic.

### Phase 11 — Pendulum / Oscillation (constrained body)

**Scope:** `scenarios/pendulum.js` only (analytic — no `utils/pendulum-physics.js`, no `Engine.step` calls).

**Why last of the three:** genuinely different code path (reuses the *original* Phase-1 precomputed `path_data` replay branch of `physics-trial.js` instead of live `Engine.step`) — sequencing it after Bounce/Projectile means the team has already validated the registry/schema/scenario-arena plumbing twice against the live-engine path, so Phase 11 can isolate whatever surprises come from exercising the long-dormant precomputed-replay branch instead. Lowest engine risk (literally zero `engine/*.js` involvement) but a different-shaped generator (closed-form kinematics, not seeded Engine rollouts) — worth de-risking last, not first, precisely because it's the outlier.

### Phase 12 — Cross-scenario analysis layer

**Scope:** `physicsTask/analysis/cross_scenario.py` (new Python package, offline, reads the jsPsych CSV export). Per-scenario psychometric functions over `|theta|`; shared comparison axes (design spec §1.7): violation magnitude, occluded-duration × hidden-dynamic-events, ground-truth endpoint entropy, representational-momentum/gravity baseline.

**Why last:** requires data from at least Bounce+Projectile+Pendulum to be meaningful as "cross-scenario" (a comparison layer over one scenario is just that scenario's analysis). Depends on the final, stable widened schema (Phases 8-11 all contribute columns) — building it earlier risks re-work every time a new scenario's schema lands.

### Dependency graph

```
Phase 8 (abstraction, wrapper-only)
   │  registry + schema + dispatch shape must exist first
   ▼
Phase 9 (Bounce) ──┐
   │  scenario-arena.js│  established here, reused verbatim
   ▼                    │
Phase 10 (Projectile) ◄─┘  reuses scenario-arena.js; new sibling-stepper technique
   │
   ▼
Phase 11 (Pendulum)   independent of Phase 9/10's sibling-stepper code,
   │                  but depends on Phase 8's registry/schema being stable
   ▼
Phase 12 (analysis)   depends on all of 9-11's columns existing
```

---

## Reconciling v1.0's outstanding 06-06 (disc timeline wiring + UAT)

**Situation:** Phase 6's `06-06` (disc timeline wiring + manual UAT) is the sole outstanding v1.0 plan. Phase 8 wraps that *exact* surface (`experiment.js`'s disc-block construction, `physics-trial.js`'s disc dispatch, `config.js`'s `CONFIG.DISC`) into `scenarios/disc_launch.js`.

**Recommendation: fold 06-06 into Phase 8's own verification step, rather than running it as an isolated plan first.**

Reasoning:
1. Phase 8's exit test is already "prove rect and disc-launch run byte-for-byte identical through the new registry path" — that is a **superset** of what 06-06's UAT was going to check (the disc timeline works end-to-end), plus the additional regression guarantee that wrapping it didn't change anything.
2. Running 06-06 as a fully separate plan *before* Phase 8 risks discovering UAT issues in code that Phase 8 is about to touch again (the disc block-building logic in `experiment.js`) — any manual-UAT-driven fix would then need to be re-verified after Phase 8's wrap, effectively doubling the UAT pass.
3. Concretely: Phase 8's plan should include a task that (a) executes 06-06's original UAT scenarios (`.planning/phases/06-radial-arena-config/`, once `scenarios/disc_launch.js` exists) against the registry-wrapped path, and (b) explicitly tunes the two still-placeholder values flagged since Phase 6 (`CONFIG.DISC.occlusion_ms`, `CONFIG.DISC.go_cue_delay_ms`, both `1000ms` "needs tuning to Long's ~0.87s") as part of that same pass, since both are read through the same `scenarios/disc_launch.js` wrapper Phase 8 introduces.
4. This does **not** mean deferring 06-06 indefinitely — it means sequencing it as "Phase 8's regression-and-UAT task," not "a separate plan slotted before Phase 8 starts." `/gsd:plan-phase 8` should treat 06-06's remaining scope as one of Phase 8's plans/tasks explicitly, not as a silently-dropped carryover.

---

## Anti-Patterns

### Anti-Pattern 1: Editing `engine/*.js`/`solver.js` to add a new θ knob

**What people might do:** Add `reflection_deg` as a new `OnBounce.side()`/`OnBounce.vert()` parameter directly in `engine/OnBounce.js`, since that's structurally "where wall bounces happen."

**Why it's wrong:** `engine/*.js` is the validated, bit-identical port of `physicsTask/core/engine.py` (STATE.md: *"All 13 validation scenarios achieve 0.0000e+0 error — JS engine is bit-for-bit identical to Python"*). Any edit to it is a diff against that parity guarantee and against every existing rect/disc trial that flows through `Engine.step()`. Disc mode (Phase 6) proved this isn't necessary — `disc-physics.js` shows the manipulation-outside-the-engine pattern works even for a change as structurally central as "does this collision resolve via the engine's built-in solver at all."

**Do this instead:** Sibling stepper (Pattern 1). Read `entity.collision_flag` after `Engine.step()` returns and layer the manipulation on top.

### Anti-Pattern 2: A second top-level `if (scenario === ...)` chain parallel to `arena_mode`

**What people might do:** Add scenario dispatch as a **new**, separately-gated top-level branch in `physics-trial.js::animationLoop()`, alongside (not nested inside) the existing `if (trial.arena_mode === 'disc') {...} else if (trial.mode === 'live' ...) {...} else {...}` chain.

**Why it's wrong:** Two independent top-level branch systems (`arena_mode` and `scenario`) create combinatorial cases that are easy to leave inconsistent (e.g., a disc-arena scenario that isn't `disc_launch`) and breaks the "nested one level inside an existing gate" discipline that has kept every phase since 6 diffable (Pattern 3).

**Do this instead:** Nest `scenario` dispatch inside the *existing* `arena_mode` branches, exactly as `response_mode` was nested inside `arena_mode==='disc'` in Phase 7.

### Anti-Pattern 3: Renaming PV/PA columns wholesale to match the design spec's `ground_truth`/`violation` terminology

**What people might do:** Rename `pv_exit_angle`→`violation_exit_angle`, `pa_exit_angle`→`ground_truth_exit_angle`, `true_endpoint_x/y`→`ground_truth_endpoint_x/y` across rect and disc to "match the new unified schema."

**Why it's wrong:** This is a second schema break on top of the one already acknowledged from Phase 5 (STATE.md: *"any post-hoc analysis script keyed on the old endpoint_mode or error_distance columns will need to be updated"*). It buys naming consistency at the cost of breaking every existing analysis script and CSV consumer for a purely cosmetic gain — the semantics (PV=violation, PA=ground-truth) are already 1:1.

**Do this instead:** Keep PV/PA field names for the existing scenarios; use `ground_truth`/`violation` prefixes only for genuinely new columns on genuinely new scenarios (Pattern 4's trade-off note).

---

## Integration Points

### Internal Boundaries

| Boundary | Communication | Notes |
|---|---|---|
| `scenarios/<id>.js` ↔ `engine/*.js` | direct function call (`Engine.step()`), read-only reliance on `entity.collision_flag`/`x`/`y`/`vx`/`vy` | never imports/modifies `engine/*.js`; Pattern 1 |
| `scenarios/registry.js` ↔ `experiment.js` | `getScenario(CONFIG.SCENARIO)` at timeline-build time | single dispatch point; `experiment.js` never spells a scenario name except via `CONFIG.SCENARIO`/`CONFIG.SCENARIO_BLOCKS` |
| `plugins/physics-trial.js` ↔ `utils/scenario-arena.js` | delegate calls (`render`, `isClickInResponseZone`, `clickToEndpoint`), closure-passed state — same calling convention `disc-arena.js` already uses | mirrors the existing `discArena.*` call sites in `physics-trial.js::render()`/`getClickedName()` |
| `plugins/physics-trial.js` ↔ `plugins/feedback-trial.js` | jsPsych data-store read (`jsPsych.data.get().filter(...)`), lazy closures | existing pattern (`createFeedbackTrial`/`createDiscFeedbackTrial`'s `lastPhysicsRow()`), reused verbatim for `createScenarioFeedbackTrial()` |
| jsPsych CSV export ↔ `physicsTask/analysis/` (Phase 12) | flat-file CSV read (`participant_<ts>.csv`), no live coupling | offline/asynchronous — no runtime dependency from JS to Python |

### External Services

None. This is a self-contained client-side jsPsych experiment; no new external service integration is introduced by Phases 8-12.

---

## Sources

- Direct reads of the current repository (2026-07-15): `jspsych/src/config.js`, `jspsych/src/experiment.js`, `jspsych/src/plugins/physics-trial.js`, `jspsych/src/plugins/disc-arena.js`, `jspsych/src/plugins/feedback-trial.js`, `jspsych/src/utils/disc-trial-generator.js`, `jspsych/src/utils/disc-physics.js`, `jspsych/src/utils/disc-geometry.js`, `jspsych/src/utils/distractor-generator.js`, `jspsych/src/utils/initial-conditions.js`, `jspsych/src/utils/csv-loader.js`, `jspsych/src/utils/angular.js`, `jspsych/src/engine/{Engine,PhysicsEntity,Boundary,OnBounce,solver,CollisionDetector,EntityManager,constants,index}.js`, `physicsTask/experiment/runner.py`, `physicsTask/experiment/conditions.py`.
- `~/Downloads/physicsTask_scaling_design.md` (Design spec v2, July 2026) — Part 1 (invariants) and Part 2 (task build order/spec), translated to the JS codebase per the jsPsych-first constraint.
- `.planning/STATE.md`, `.planning/MILESTONES.md` — decision log and phase-completion history used to identify already-established, load-bearing patterns (sibling stepper, nested-gate dispatch, extend-not-replace schema, shuffled-cycle rng-neutral defaults).

---
*Architecture research for: physicsTask jsPsych scenario-generic platform (v2.0 milestone, Phases 8-12)*
*Researched: 2026-07-15*
