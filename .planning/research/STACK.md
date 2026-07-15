# Stack Research

**Domain:** Scenario-generic psychophysics platform + single-body physics tier (jsPsych/Python hybrid) — milestone v2.0
**Researched:** 2026-07-15
**Confidence:** HIGH for "what already exists / suffices" (verified by direct source read of this repo); MEDIUM for external version currency (verified by WebSearch/WebFetch, no Context7 access in this session)

## Bottom line

**Zero new runtime dependencies are required for v2.0.** Every piece of the design spec's Part 2.1 rows 1–3 (Bouncing, Projectile, Pendulum) and the cross-scenario psychometric layer is reachable by adding small, focused modules on top of the existing jsPsych 8 / Python (numpy+pandas+scipy) stack — not by installing anything new. The one **optional** addition (`statsmodels`, for formal CIs on psychometric thresholds) is called out below and is not required to hit the milestone goal.

## Recommended Stack

### Core Technologies (unchanged — reuse verbatim)

| Technology | Version (pinned) | Purpose | Why Recommended |
|------------|---------|---------|-----------------|
| jsPsych | ^8.2.3 (`jspsych/package.json`) | Trial/timeline runtime | Already the whole front end; v2.0 adds scenario generators and a new plugin/param branch, not a new runtime. No version bump needed — 8.x is current major. |
| @jspsych/plugin-preload, -html-keyboard-response, -html-slider-response, -survey, -fullscreen | ^2.1.0 / ^4.0.0 | Preload assets, confidence slider, survey, fullscreen gate | Already used by `physics-trial.js` / `feedback-trial.js`; no new plugin needed for single-body scenarios (they reuse the same canvas-plugin pattern, just a new `scenario_type` branch). |
| PapaParse | ^5.5.3 | CSV parsing (`csv-loader.js`) | Already loaded via `<script>` tag (no-bundler project, see `csv-loader.js` header comment); the schema-widening plan below is additive columns only — zero PapaParse code change required. |
| numpy | >=1.24 (`pyproject.toml`) | Array math, `.npy` I/O | `experiment/runner.py::save_results` already does `np.save(..., allow_pickle=True)` for per-trial dicts — the exact pattern the scenario-generic schema reuses. |
| pandas | >=2.0 (`pyproject.toml`) | CSV/Excel I/O, `ExperimentDesign` | `conditions.py::ExperimentDesign` already does full-factorial condition sweeps via `itertools.product` over a `dict[str, ConditionSet]` — `scenario_type` slots in as one more factor, no code change to the sweep machinery. |
| scipy | >=1.10 (`pyproject.toml`) | **Home of the new psychometric-fitting code** | Already a *core* (non-optional) dependency. Current stable is 1.18.0 (released mid-2026, per SciPy release notes/PyPI — confirmed via WebSearch). `scipy.optimize.curve_fit` and `scipy.stats.norm` have existed since well below the `>=1.10` floor, so **the psychometric layer needs a zero-version-bump, zero-new-install path.** |

### Supporting Libraries (net-new modules, not new packages)

| Module (new) | Where it lives | Purpose | Built from |
|---------|---------|---------|-------------|
| `jspsych/src/utils/pendulum-kinematics.js` (new) | JS, pure functions, no CONFIG import | Closed-form θ(t)=θ₀·cos(ω·period_mult⁻¹·t) pendulum position, matching `disc-geometry.js`'s style (pure math, unit-testable via `node:test`) | Reuses only `Math.cos/sin/sqrt` — no library |
| `physicsTask/scenario/bounce.py`, `projectile.py`, `pendulum.py` (new) | Python, mirrors `scenario/` package the design spec calls for | Per-scenario trial generator returning the shared schema | Reuses `core/engine.py` (`PhysicsEntity`, `Boundary`, `Engine`), `experiment/conditions.py`, `experiment/runner.py` verbatim |
| `physicsTask/analysis/psychometric.py` (new, or extend `utils/analysis.py`) | Python | Fit cumulative-Gaussian psychometric functions (error/detection vs `\|θ\|`) comparable across scenarios; representational-momentum/gravity baseline | `scipy.optimize.curve_fit` + `scipy.stats.norm.cdf` (both already available at the pinned scipy floor) + plain `numpy` arithmetic for the baseline offsets |
| `makeSeededRng` (existing, `jspsych/src/utils/bias-sampler.js`) | JS | Canonical exported mulberry32 RNG for any new live-JS scenario generator that needs seeded randomness | **Reuse this export**, not the module-private `makeRng` duplicated in `disc-trial-generator.js` — it is the one mulberry32 copy already exported for cross-module reuse; `staircase-bank.js` already imports it for exactly this reason. |

### Development Tools (unchanged)

| Tool | Purpose | Notes |
|------|---------|-------|
| `node:test` | JS unit tests | Already used by all 10 existing `tests/*.test.mjs` files at repo root (`staircase.test.mjs`, `disc-geometry.test.mjs`, etc.) despite `package.json`'s placeholder `"test"` script — continue this pattern for `pendulum-kinematics.test.mjs`, `bounce-reflection.test.mjs`, etc. No new JS test framework. |
| `pytest` / `pytest-cov` | Python tests | Already a `dev` extra in `pyproject.toml`; `tests/` dir exists at repo root. Add `tests/scenario/test_bounce.py` etc. following the existing layout. |
| `ruff` / `mypy` | Python lint/type-check | Already configured (`[tool.ruff]`, `[tool.mypy]` in `pyproject.toml`, target-version py39, line-length 88) — new scenario/analysis modules must follow the CLAUDE.md math-code conventions (NumPy docstrings, `from __future__ import annotations`, `list[float]`/`str \| None` syntax, three-layer naming, trailing-underscore fitted attributes e.g. `mu_`, `sigma_` for the fit result). |

## Installation

```bash
# No new installs required for the core v2.0 milestone (JS or Python).
# jsPsych/npm side — unchanged from current lockfile:
cd jspsych && npm install

# Python side — unchanged from current pyproject.toml:
pip install -e ".[dev]"

# OPTIONAL — only if the team wants formal Wald/profile-likelihood CIs on
# psychometric thresholds/slopes (GLM(Binomial(link=probit))) in addition to
# the scipy.optimize.curve_fit point estimate:
pip install "statsmodels>=0.14"
```

## Alternatives Considered

| Recommended | Alternative | When to Use Alternative |
|-------------|-------------|--------------------------|
| `scipy.optimize.curve_fit` + `scipy.stats.norm.cdf` for the cumulative-Gaussian psychometric fit | `python-psignifit` (wichmann-lab, rewritten 2024, actively maintained, itself built on scipy) | If the team later wants a proper Bayesian psychometric fit with lapse-rate/guess-rate priors, credible intervals, and goodness-of-fit diagnostics out of the box — genuinely good software, just heavier than a 2–4 parameter MLE fit needs for v2.0's "comparable detection thresholds across scenarios" goal. Revisit as a v2.1+ upgrade, not a v2.0 blocker. |
| `scipy.optimize.curve_fit` (point estimate) | `statsmodels.GLM(family=Binomial(link=probit))` | If you need formal standard errors / significance tests on threshold or slope differences *between* scenarios (a specific cross-scenario hypothesis test), not just the point estimate. Optional add, see Installation above. |
| Analytic closed-form pendulum (θ(t)=θ₀cos(ωt)) | `scipy.integrate.solve_ivp` numeric ODE integration, or a `pymunk`/PhysicsEntity pivot-joint constraint | Only if a future milestone needs a nonlinear/large-angle pendulum, energy-conserving anti-damping that isn't a simple per-frame amplitude multiplier, or a coupled multi-pendulum system. The design spec itself flags the analytic form as sufficient for a single pivot ("θ(t)=θ₀cos(√(g/L)·t) suffices") — this is the cheaper of the two options it lists, and there's no reason to reach for the numeric-integrator branch for v2.0. |
| Live JS simulation (`PhysicsEntity`/`Engine.step()`/`Boundary`) for Bounce | Python-precompute → CSV/npy playback (existing `precomputed` mode) | Per the jsPsych-first rule in the milestone context: simulate live if faithful. Bounce's wall-restitution + `reflection_deg` rotation is a deterministic, already-ported computation (Python `engine.py`/JS `engine/*.js` are line-for-line parity today) — no reason to fall back to precompute. Projectile is the same (gravity/drag already live). Reserve precompute-and-playback for scenarios the live engine genuinely can't do faithfully (none of the three single-body scenarios need it). |

## What NOT to Use

| Avoid (for v2.0) | Why | Use Instead |
|-------|-----|--------------|
| A new 2D physics engine/library (matter.js, planck.js/Box2D-JS, p2.js) | The existing hand-rolled `PhysicsEntity`/`CollisionDetector`/`solver`/`Engine` already implements everything Bounce and Projectile need (gravity, drag, restitution, wall/boundary bounce with `catch_side` in any of 4 directions) — Python and JS are kept in exact numeric parity today (`Math.sqrt` not `Math.hypot`, identical epsilon constants, etc.). Swapping engines would break that parity and buys nothing for single-body scenarios. | The existing `PhysicsEntity` + `Boundary` + `Engine.step()`, extended with the `reflection_deg` rotation hook (see below). |
| `pymunk` (or any Python physics-engine backend) | The design spec explicitly scopes pymunk as an *optional, evaluate-later* backend for **Phase 4 (Containment/cradle/dominoes)** — stacked/chained contacts the current resolver may not handle well. None of that applies to single-body Bounce/Projectile/Pendulum. Pulling it in now is scope creep against this milestone's own "Single-Body Tier" boundary. | Nothing — current engine suffices for all of v2.0. Revisit at Phase 11/12 (containment) if the resolver proves fragile there. |
| A particle/fluid solver (taichi PBF/SPH, or a dense-particle-stream engine) | Explicitly Phase 5 in the design spec ("Fluids... first new subsystem"), which the milestone context places *outside* v2.0's scope. | Nothing for v2.0; flag as a v2.1+ research item. |
| A realistic 3D simulator (ThreeDWorld/TDW, Unity+PhysX) | Design spec Part 3 frames Physion/TDW as an *optional Tier-2* add "if photorealism... becomes a research goal" — explicitly "a deliberate later add, not a dependency." Nothing in the single-body tier needs 3D. | Nothing for v2.0. |
| A JS bundler (webpack/vite/rollup/esbuild) | This is deliberately a no-bundler project — jsPsych and PapaParse are loaded via `<script>` tag in `index.html` (see `csv-loader.js`'s explicit "no-bundler project" comment), and ES modules handle the rest. A new scenario-generator module is just another `.js` file under `src/`. | Continue plain ES modules + `<script>` tags. |
| A new JS test framework (Jest, Vitest, Mocha) | `node:test` (Node's built-in runner) is already used by all 10 existing `tests/*.test.mjs` files. Introducing a second test runner would fragment the suite for no benefit. | `node:test` + `node:assert`, same as `tests/staircase.test.mjs`, `tests/disc-geometry.test.mjs`, etc. |
| A schema-validation library (`pydantic`, `zod`, `ajv`, `jsonschema`) | The repo's existing convention for both the JS trial objects and the Python `batch_data.npy` dicts is duck-typed dicts/DataFrames documented by docstrings and defensive `??`/`.get(..., default)` coercion (see `csv-loader.js::loadMetadata`'s `feedback_bias` parsing, `runner.py::apply_physics_conditions`'s `math.isnan` guards) — not a schema library. Adding one for v2.0's additive `scenario_id` + θ-vector widening would be inconsistent with everything else in the codebase and is unnecessary for a purely additive schema change. | The same safe-coercion-with-default pattern already used for `feedback_bias`, `overlap`, `egress`, etc. — apply it to each new θ column. Revisit only if Phase 4's N-entity schema (out of scope here) makes duck-typing genuinely painful. |
| A generic ODE/rigid-body integrator (`scipy.integrate.solve_ivp`, `sympy.physics.mechanics`) for the pendulum | Overkill — the analytic closed-form solution the design spec itself proposes is exact for a simple pivot and needs no numerical integration. | The closed-form `pendulum-kinematics.js` / `scenario/pendulum.py` functions described above. |
| A dedicated Python psychophysics-fitting package as the *default* choice (`python-psignifit`, `quickpsy`-equivalent) | Not because it's bad (it's actively maintained, see Alternatives table) but because it is heavier than what "a psychometric function per scenario + comparable detection thresholds" requires for v2.0, and `scipy` is already a pinned dependency — zero-install beats a well-maintained-but-new install when the simpler tool covers the need. | `scipy.optimize.curve_fit` (see Core Technologies). |

## Stack Patterns by Variant

**If a new single-body scenario needs a genuinely new θ knob that's just a scalar multiplier on an existing `PhysicsEntity` constructor param** (e.g. `restitution_mult`, `gravity_mult`):
- Do NOT touch `engine/*.js` or `core/engine.py` at all.
- Compute the scaled value at trial-generation time (in the new `scenario/*.py` generator or its JS mirror) and pass it straight into the existing `restitution=`/`realGravity=` constructor args — exactly how `disc-trial-generator.js` already handles `speed_levels` (`launchSpeed = ballSpeed * speedFactor`) and `mass_levels` (post-construction override). This is the cheapest possible knob and needs zero engine code.

**If a new single-body scenario needs a genuinely new *behavior* at collision/reflection time** (e.g. `reflection_deg`):
- DO touch `OnBounce.js`/`OnBounce` (Python) and mirror the change in both languages in the same commit (per the existing "faithful port" discipline — `PhysicsEntity.js`/`engine.py`'s `PhysicsEntity` are still line-for-line parity today).
- Reuse the *exact* rotation pattern already proven in `solver.js::resolve_circle`'s egress branch (`cos_a`/`sin_a` construction, rotate the delta-vector) rather than inventing a new rotation utility — add a `reflectionDeg` param to `Boundary` (parallel to its existing `restitution` param), and in `OnBounce.side`/`OnBounce.vert`, rotate the post-restitution `(vx, vy)` by `entity.reflectionDeg` using that identical math. This is ~15–20 new lines per language, not a new module.

**If a new single-body scenario's motion is fully deterministic and closed-form** (Pendulum):
- Skip `PhysicsEntity`/`Engine.step()` entirely — write a pure kinematics function (position as a function of `t`) the same way `disc-geometry.js` computes `spawnAngle`/`exitAngle` as pure math with no engine dependency. Cheapest of the three scenarios, exactly as the design spec anticipates.

**If a scenario needs a landing/endpoint capture on the ground (not the top "catch zone")**:
- The existing `Boundary`'s `catch_side` already accepts `'left' | 'right' | 'top' | 'down'` (see `CollisionDetector.collideBound` — note the Python-parity quirk: bottom is named `'down'`, not `'bottom'`). Projectile's "landing-x on ground plane" needs `Boundary({ catch_side: 'down', ... })`, not a new boundary type.

## Version Compatibility

| Package A | Compatible With | Notes |
|-----------|-----------------|-------|
| jsPsych ^8.2.3 | @jspsych/plugin-* ^2.1.0 / ^4.0.0, papaparse ^5.5.3 | Existing pinned lockfile — no version changes needed for v2.0; no new plugin package required (scenario branching happens inside the existing `physics-trial.js` plugin's `mode`/`scenario_type` parameter, the same way `arena_mode`/`response_mode` branch today). |
| numpy >=1.24 | pandas >=2.0, scipy >=1.10 | Existing pinned floor in `pyproject.toml`; all three already interoperate today in `runner.py`/`analysis.py`/`conditions.py`. |
| scipy >=1.10 | `scipy.optimize.curve_fit`, `scipy.stats.norm` | Both APIs have existed since well below scipy 1.0 for the basic usage this milestone needs (`curve_fit`'s core signature predates 0.17; `nan_policy`/`full_output` kwargs, if ever used, need >=1.11/1.9 respectively — not required for a basic 2-parameter fit). Current stable scipy is 1.18.0 (released 2026) per SciPy's own release notes — the `>=1.10` floor is comfortably satisfied by any environment the team is likely running. |
| statsmodels >=0.14 (OPTIONAL) | scipy >=1.8, pandas >=1.4 | Both floors are already satisfied by the existing numpy/pandas/scipy pins — adding statsmodels later requires no other version bumps. |
| Node.js (for `node:test`) | — | `node:test` requires Node >=18 for the stable API (or >=16.17 experimental); the repo already relies on it for its 10 existing test files, so this is an existing constraint, not a new one introduced by v2.0. |

## Sources

- Direct source read (HIGH confidence, ground truth for "what already exists"): `jspsych/src/engine/{PhysicsEntity,Boundary,CollisionDetector,OnBounce,solver,Engine,constants}.js`, `jspsych/src/utils/{disc-trial-generator,disc-geometry,angular,dva,coordinates,bias-sampler,staircase,staircase-bank,csv-loader,initial-conditions}.js`, `jspsych/src/plugins/{physics-trial,feedback-trial}.js`, `jspsych/src/config.js`, `jspsych/package.json`, `physicsTask/core/engine.py`, `physicsTask/experiment/{conditions,runner}.py`, `physicsTask/utils/analysis.py`, `pyproject.toml`.
- Design spec (authoritative for scope/ordering): `C:\Users\aman0087\Downloads\physicsTask_scaling_design.md`, Parts 1–2.
- [SciPy Release Notes / News](https://scipy.org/news/) and [scipy · PyPI](https://pypi.org/project/scipy/) — MEDIUM confidence, WebSearch-verified: current stable scipy is 1.18.0 (2026), comfortably above the repo's `>=1.10` floor.
- [scipy.optimize.curve_fit documentation](https://docs.scipy.org/doc/scipy/reference/generated/scipy.optimize.curve_fit.html) — MEDIUM confidence, WebFetch-verified: stable, current API, no version bump needed for basic usage.
- [python-psignifit (wichmann-lab) on GitHub](https://github.com/wichmann-lab/python-psignifit) — MEDIUM confidence, WebSearch-verified: rewritten and actively maintained as of 2024, scipy-based; documented here as a considered-and-declined-for-now alternative, not a claim that it's unmaintained (correcting an initial assumption during research).
- No Context7 MCP tool was available in this research session — external-library version claims above are WebSearch/WebFetch-verified (MEDIUM), not Context7-verified (would be HIGH). Flagging per the "verify before asserting" discipline.

---
*Stack research for: physicsTask v2.0 (Scenario-Generic Platform + Single-Body Tier)*
*Researched: 2026-07-15*
