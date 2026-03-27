# Phase 2: Live Physics Engine - Research

**Researched:** 2026-03-27
**Domain:** Python-to-JavaScript physics engine port, numerical equivalence validation, dual-mode experiment integration
**Confidence:** HIGH (based on direct source-code reading and live Python execution)

---

## Summary

Phase 2 ports `physicsTask/core/engine.py` to ES module JavaScript and validates numerical equivalence against Python-generated reference trajectories. The Python code was read in full and executed interactively to confirm exact constant values, iteration order, and edge-case behaviors.

The engine is a fixed-timestep 2D collision simulator. All entities share an internal coordinate system with origin at bottom-left (x in [0,1], y in [0,1], y-up). Gravity pulls in the negative-y direction. The display transformation (subtract 0.5) is applied by the runner, not the engine — the JS port should keep this separation.

The most important findings are: (1) Engine.step() processes entities in array index order, and the first entity to move and trigger a collision resolves it — entity order is semantically significant for temporal collision behavior. (2) Two distinct sticky thresholds exist: a global `STICKY_THRESHOLD = 0.004` used in OnBounce, and a per-entity `stickyThreshold = 0.99` used in PhysicsEntity.gravity(). (3) TV differs by 1 ULP depending on whether computed with global BOX_SIZE (0.2) or per-entity diameter (0.125). Reference trajectories must use the per-entity path.

**Primary recommendation:** Port Python class-for-class and line-for-line. Use Python-generated JSON fixtures at `tests/fixtures/reference_trajectories.json` as the validation ground truth. Implement dual-mode as a single plugin parameter (`mode: 'precomputed' | 'live'`).

---

## Standard Stack

No new libraries are needed. The port uses only what Phase 1 already has.

### Core (already installed)
| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| ES modules (native) | N/A | JS physics engine files | No bundler project |
| http-server | 14.x | Dev server | Already in devDependencies |

### Supporting (already installed)
| Library | Version | Purpose | When to Use |
|---------|---------|---------|-------------|
| jspsych | 8.2.3 | Experiment framework | Plugin integration for live mode |

### New CLI Entry Point (Python)
| Entry | Location | Purpose |
|-------|----------|---------|
| `physicstask-generate-refs` | `physicsTask/scripts/generate_refs.py` | Generate `tests/fixtures/reference_trajectories.json` |

Add to `pyproject.toml` `[project.scripts]`:
```
physicstask-generate-refs = "physicsTask.scripts.generate_refs:main"
```

**No npm packages to install.** The JS engine is plain ES modules.

---

## Engine Constants — Exact Values

These must be reproduced exactly in JS. Verified by running Python.

```javascript
// Source: physicsTask/core/engine.py (directly executed 2026-03-27)

// Entity type strings (used in Engine.step comparisons)
const KINEMATIC = 'kinematic';
const DYNAMIC   = 'dynamic';
const CATCH     = 'catch';
const CIRCLE    = 'circle';
const BOUND     = 'bound';

// Global sticky threshold (used in OnBounce, NOT in PhysicsEntity.gravity)
const STICKY_THRESHOLD = 0.004;

// Global gravity constants (used only by Boundary default or standalone references)
const fps           = 60;
const REAL_GRAVITY  = 9.8;
const MAP_GRAVITY   = REAL_GRAVITY / (100 * fps); // = 0.0016333333333333334
const GRAVITY_Y     = MAP_GRAVITY;                // = 0.0016333333333333334
const GRAVITY_X     = MAP_GRAVITY / 5;            // = 0.0003266666666666667
const DENSITY       = 1.74;
const DRAG          = 2.0;
const BOX_SIZE      = 0.2;
const MASS          = DENSITY * (BOX_SIZE ** 2);  // = 0.06960000000000001

// Global TV (BOX_SIZE based) — NOT used by PhysicsEntity instances
const TV = Math.sqrt((2 * MASS * MAP_GRAVITY) / (DENSITY * (BOX_SIZE ** 2) * DRAG));
// = 0.0404145188432738

const X_BOUND = 1;
const Y_BOUND = 1;
```

**CRITICAL:** PhysicsEntity computes its own `mapGravity`, `gravityX`, `gravityY`, `tv`, and `mass` using its own `diameter` (not BOX_SIZE). For the default entity (diameter=0.125):
- `mass = 1.74 * (0.125**2) = 0.0271875`
- `tv = 0.04041451884327381` (differs from global TV by 1 ULP at the 16th decimal place)

---

## Architecture Patterns

### Recommended Module Structure

```
jspsych/src/engine/
├── constants.js        # All constants (KINEMATIC, DYNAMIC, GRAVITY, etc.)
├── PhysicsEntity.js    # PhysicsEntity class
├── Boundary.js         # Boundary class
├── CollisionDetector.js # CollisionDetector (static methods)
├── OnBounce.js         # OnBounce (static methods)
├── solver.js           # solver class (static resolve)
├── Engine.js           # Engine class (static step)
└── index.js            # Re-exports all classes/constants
```

Each file is an ES module using `export`. `index.js` re-exports everything for convenience:
```javascript
export { KINEMATIC, DYNAMIC, CATCH, CIRCLE, BOUND, /* ... */ } from './constants.js';
export { default as PhysicsEntity } from './PhysicsEntity.js';
// etc.
```

### Reference Trajectory Format

```json
{
  "generated": "2026-03-27",
  "engine_version": "1.0.0",
  "scenarios": {
    "michotte_baseline": {
      "description": "Kinematic A (vx=0, vy=0.01) hits stationary B, catch_side=top",
      "initial": {
        "cubeA": {"x": 0.5, "y": 0.1, "vx": 0, "vy": 0.01, "types": "kinematic", "diameter": 0.125},
        "cubeB": {"x": 0.5, "y": 0.5, "vx": 0, "vy": 0,    "types": "kinematic", "diameter": 0.125},
        "boundary": {"restitution": 0.95, "catch_side": "top"}
      },
      "frames": 120,
      "trajectory": [
        {"frame": 0, "ax": 0.5, "ay": 0.11, "avx": 0, "avy": 0.01, "a_col": null,
                      "bx": 0.5, "by": 0.5,  "bvx": 0, "bvy": 0.0,  "b_col": null},
        ...
      ]
    }
  }
}
```

### Dual-Mode Plugin Pattern

Extend `physics-trial.js` with a `mode` parameter — same plugin, two data sources:

```javascript
// physics-trial.js additions
static info = {
  parameters: {
    // existing parameters ...
    mode: {
      type: jsPsych.ParameterType.STRING,
      default: 'precomputed',  // 'precomputed' | 'live'
    },
    // Live mode entity configs (only used when mode === 'live')
    entity_config: {
      type: jsPsych.ParameterType.OBJECT,
      default: null,
    },
  }
};
```

In `trial()`: when `mode === 'live'`, call `Engine.step()` each animation frame to compute positions in real time instead of reading from `path_data`.

### Engine.step() Iteration Order (CRITICAL for parity)

The exact Python iteration order must be preserved:

```python
for i in range(len(entities)):
    entity = entities[i]
    entity.collision_flag = None           # reset flag
    if BOUND not in entity.obj:
        if DYNAMIC in entity.types:
            entity.gravity()               # apply gravity/drag first
            entity.x += entity.vx         # then move
            entity.y += entity.vy
        elif KINEMATIC in entity.types:
            entity.x += entity.vx         # move without gravity
            entity.y += entity.vy
        others = list(entities)
        del others[i]                      # all entities except self
        for other in others:               # detect + resolve against EVERY other
            collision, type = detect(entity, other)
            if collision:
                entity.collision_flag = type
                solver.resolve(entity, other, type)
```

### Anti-Patterns to Avoid

- **Breaking the per-entity loop order**: Do not separate position updates from collision detection into two passes. Python updates each entity then immediately checks it against all others before moving to the next entity.
- **Using global TV constant for entity instances**: PhysicsEntity must recompute TV from its own `diameter`.
- **Sharing state across frames**: Each entity's `collision_flag` is reset to `null` at the start of each step for that entity. The flag for frame N is set during frame N's iteration.
- **Using `Math.hypot()` instead of `Math.sqrt(dx*dx + dy*dy)`**: `Math.hypot` has a different rounding path and may produce 1-ULP differences from Python's `math.sqrt(dx**2 + dy**2)`.

---

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Float64 arithmetic parity | Custom fixed-point | Native JS `number` (IEEE 754 double) | Both Python and JS use IEEE 754 double; operations match 1:1 |
| Reference data format | Custom binary format | JSON | Human-readable, PapaParse not needed, `JSON.parse()` is built-in |
| Validation runner | Browser-based test | Node.js script (`node validate.js`) | Needs file system access; no browser environment |
| CSV parsing for live mode | Custom CSV parser | Not needed — live mode doesn't use CSVs | Engine generates positions directly |
| Coordinate transforms | New utilities | Reuse existing `normToPixel` from `utils/coordinates.js` | Already tested, already used by precomputed mode |

**Key insight:** The JS engine is purely computational — no DOM, no canvas, no timers. It should be importable in both browser and Node.js contexts (for the validation script).

---

## Common Pitfalls

### Pitfall 1: Two Distinct Sticky Thresholds

**What goes wrong:** Confusing the global `STICKY_THRESHOLD = 0.004` (in `OnBounce`) with `PhysicsEntity.stickyThreshold = 0.99` (default argument in `__init__`, used in `gravity()`).

**Why it happens:** Same conceptual name, different values, different locations, different semantics.

**How to avoid:**
- `STICKY_THRESHOLD` (global, 0.004): used in `OnBounce.check_sticky_x` / `check_sticky_y` to zero velocity after boundary bounces
- `self.stickyThreshold` (per-entity, 0.99): used in `gravity()` at line `if abs(self.vy) < self.stickyThreshold and self.getBottom() <= -Y_BOUND` — this is the threshold below which vy is zeroed when the entity reaches the floor

**Warning signs:** Balls failing to stop at floor, or bounces not decaying to zero.

### Pitfall 2: temporal_counter Is Set on First detect() Call, Not First Collision

**What goes wrong:** Assuming `temporal_counter` is only modified when a circle-circle collision occurs.

**Why it happens:** `CollisionDetector.detect()` sets `collidee.temporal_counter = collidee.temporal` whenever `collidee.temporal_counter == 0` AND `collidee.obj == CIRCLE` — even if the actual distance check returns `False` (no collision). This runs every frame from the first Engine.step() call.

**How to avoid:** The JS port of `CollisionDetector.detect()` must replicate this exact behavior:
```javascript
static detect(collider, collidee) {
  let result, collision_type;
  if (collider.obj === CIRCLE && collidee.obj === CIRCLE) {
    if (collidee.temporal_counter === 0) {
      collidee.temporal_counter = collidee.temporal; // sets on first call, even if no collision
    }
    [result, collision_type] = CollisionDetector.collideCirc(collider, collidee);
  } else {
    [result, collision_type] = CollisionDetector.collideBound(collider, collidee);
  }
  return [result, collision_type];
}
```

**Warning signs:** Temporal freeze never triggering in live mode.

### Pitfall 3: Entity Order in Engine.step() Affects temporal Behavior

**What goes wrong:** Temporal freeze triggers inconsistently depending on which entity detects the other.

**Why it happens:** `solver.resolve(player, entity, type)` checks `entity.temporal_counter > 0` where `entity` is the collidee. If `entity=B` (has temporal) and `player=A`, temporal fires. But if `player=B` and `entity=A` (A.temporal_counter=0), normal elastic fires. Since Python processes entities in list order, which entity is player vs collidee depends on which entity moves into collision range first.

**How to avoid:** Keep entity ordering in the JS array identical to Python's `run_entities = [cubeA, cubeB, boundary]`. The test fixtures encode the entity order implicitly.

### Pitfall 4: collideBound Mutates Position (Side Effect in Detection)

**What goes wrong:** Treating `collideBound` as a pure predicate and calling it separately from the mutation.

**Why it happens:** `collideBound` both detects AND corrects the entity's position (e.g., `collider.x = collidee.getRight() - collider.radius`). This position correction happens during the detection call in `CollisionDetector.detect()`, before `solver.resolve()` is called.

**How to avoid:** The JS port must preserve this mutation in the detection method, not refactor it into two steps.

### Pitfall 5: Equal-Mass vs Unequal-Mass Elastic Collision Denominator

**What goes wrong:** Applying the 1e-6 epsilon to unequal-mass collisions.

**Why it happens:** The epsilon (`0.000001`) is only added to the denominator in the equal-mass branch (`mag_sq + 0.000001`). The unequal-mass branch divides by `mag_sq` directly.

**How to avoid:** Keep the `if player.mass === entity.mass` branch exactly:
```javascript
if (player.mass === entity.mass) {
  const scale = dot / (mag_sq + 0.000001);
  // ...
} else {
  const scaleA = (2 * entity.mass / (player.mass + entity.mass)) * (dot / mag_sq);
  const scaleB = (2 * player.mass / (player.mass + entity.mass)) * (dot / mag_sq);
  // ...
}
```

### Pitfall 6: Coordinate System Mismatch Between Engine and Display

**What goes wrong:** Passing raw engine coordinates (0-1 space) directly to `normToPixel`.

**Why it happens:** The engine runs in [0,1] space (Python convention). `normToPixel` expects centered height-unit coords ([-0.5, 0.5] range, origin at screen center). The runner.py applies `pos - 0.5` after simulation.

**How to avoid:** In the live trial plugin, transform before rendering:
```javascript
const normX = entity.x - 0.5;
const normY = entity.y - 0.5;
const { px, py } = normToPixel(normX, normY, canvasWidth, canvasHeight);
```

---

## Code Examples

### PhysicsEntity.gravity() — exact port

```javascript
// Source: physicsTask/core/engine.py lines 142-166
gravity() {
  // Y velocity — gravity and sticky floor
  if (Math.abs(this.vy) < this.stickyThreshold && this.getBottom() <= -Y_BOUND) {
    this.vy = 0;
    this.gravityY = 0;
    this.redu_vy = false;
  }
  if (this.redu_vy && Math.abs(this.vy) <= this.tv) {
    this.vy -= this.gravityY;
  }

  // X velocity — horizontal drag (decelerates toward zero)
  if (this.redu_vx && this.vx > 0) {
    this.vx -= this.gravityX;
    if (this.vx < 0) {
      this.vx = 0;
      this.gravityX = 0;
      this.redu_vx = false;
    }
  } else if (this.redu_vx && this.vx < 0) {
    this.vx += this.gravityX;
    if (this.vx > 0) {
      this.vx = 0;
      this.gravityX = 0;
      this.redu_vx = false;
    }
  }
}
```

Note: Y_BOUND is used as `-Y_BOUND` in the check because Python's coordinate system has 0 at bottom but this entity's bottom can be negative (floor is at y=0, bottom = y - radius, but comparison is `<= -Y_BOUND = -1`). In normal use this condition is only hit by a dynamic entity that has fallen below the world. With KINEMATIC entities (the default) gravity() is never called.

### solver.resolve_circle — egress rotation

```javascript
// Source: physicsTask/core/engine.py lines 301-349
function resolveCircle(player, entity) {
  const p12 = [entity.x - player.x, entity.y - player.y];
  const v12 = [player.vx - entity.vx, player.vy - entity.vy];
  const dot = v12[0] * p12[0] + v12[1] * p12[1];
  const mag_sq = p12[0] * p12[0] + p12[1] * p12[1];

  let d_player, d_entity;
  if (player.mass === entity.mass) {
    const scale = dot / (mag_sq + 0.000001);
    d_player = [scale * p12[0], scale * p12[1]];
    d_entity = [scale * p12[0], scale * p12[1]];
  } else {
    const scaleA = (2 * entity.mass / (player.mass + entity.mass)) * (dot / mag_sq);
    d_player = [scaleA * p12[0], scaleA * p12[1]];
    const scaleB = (2 * player.mass / (player.mass + entity.mass)) * (dot / mag_sq);
    d_entity = [scaleB * p12[0], scaleB * p12[1]];
  }

  // Apply egress rotation to player's delta
  if (player.egress !== 0) {
    const angle_rad = player.egress * (Math.PI / 180);
    const cos_a = Math.cos(angle_rad);
    const sin_a = Math.sin(angle_rad);
    const d_egress = [
      d_player[0] * cos_a - d_player[1] * sin_a,
      d_player[0] * sin_a + d_player[1] * cos_a,
    ];
    player.vx -= d_egress[0];
    player.vy -= d_egress[1];
  } else {
    player.vx -= d_player[0];
    player.vy -= d_player[1];
  }

  // Apply egress rotation to entity's delta (NOTE: += not -=)
  if (entity.egress !== 0) {
    const angle_rad = entity.egress * (Math.PI / 180);
    const cos_a = Math.cos(angle_rad);
    const sin_a = Math.sin(angle_rad);
    const d_egress = [
      d_entity[0] * cos_a - d_entity[1] * sin_a,
      d_entity[0] * sin_a + d_entity[1] * cos_a,
    ];
    entity.vx += d_egress[0];
    entity.vy += d_egress[1];
  } else {
    entity.vx += d_entity[0];
    entity.vy += d_entity[1];
  }
}
```

Note the sign convention: `player.vx -= d_player` but `entity.vx += d_entity`. This is correct per the Python source.

### Engine.step() — complete JS port

```javascript
// Source: physicsTask/core/engine.py lines 415-441
static step(entities, elapsed) {
  for (let i = 0; i < entities.length; i++) {
    const entity = entities[i];
    entity.collision_flag = null;
    if (!entity.obj.includes(BOUND)) {
      if (entity.types.includes(DYNAMIC)) {
        entity.gravity();
        entity.x += entity.vx;
        entity.y += entity.vy;
      } else if (entity.types.includes(KINEMATIC)) {
        entity.x += entity.vx;
        entity.y += entity.vy;
      }
      const others = entities.filter((_, j) => j !== i);
      for (const other of others) {
        const [collision, collisionType] = CollisionDetector.detect(entity, other);
        if (collision) {
          entity.collision_flag = collisionType;
          solver.resolve(entity, other, collisionType);
        }
      }
    }
  }
}
```

### Reference Trajectory Generation Script (Python outline)

```python
# physicsTask/scripts/generate_refs.py
# Entry point: physicstask-generate-refs
def generate_scenario(name, entity_configs, boundary_config, frames):
    """Run engine and return trajectory data."""
    ...

SCENARIOS = {
    "michotte_baseline": { ... },         # kinematic A hits stationary B
    "michotte_egress_30": { ... },        # B has egress=30
    "michotte_egress_neg30": { ... },     # B has egress=-30
    "overlap_0_5": { ... },              # cubeA.overlap=0.5
    "overlap_1_5": { ... },              # cubeA.overlap=1.5
    "temporal_5": { ... },              # cubeB.temporal=5
    "mass_2x": { ... },                 # cubeA.mass=2.0 (relative to B mass=1.0)
    "wall_bounce_side": { ... },        # entity bounces left wall
    "wall_bounce_vert": { ... },        # entity bounces floor
    "catch_zone_top": { ... },          # entity hits top catch zone
    "dynamic_gravity": { ... },         # entity types=DYNAMIC with gravity
    "two_ball_random": { ... },         # type_3 collision (two_random block)
}
```

### Validation Script (Node.js outline)

```javascript
// tests/validate-engine.js (Node.js, no browser needed)
import { readFileSync } from 'fs';
import { Engine, PhysicsEntity, Boundary } from '../jspsych/src/engine/index.js';

const refs = JSON.parse(readFileSync('tests/fixtures/reference_trajectories.json', 'utf8'));
const TOL = 0.001;  // ±0.001 normalized units per ENGN-07

let passed = 0, failed = 0;

for (const [name, scenario] of Object.entries(refs.scenarios)) {
  // build entities from scenario.initial
  // run Engine.step() for scenario.frames
  // compare each frame against scenario.trajectory
  // report per-frame max error, fail if > TOL
}
```

---

## Python Engine — Complete Inventory

Every class, constant, and method in `physicsTask/core/engine.py`:

### Constants (15 total)
| Name | Value | Notes |
|------|-------|-------|
| `KINEMATIC` | `'kinematic'` | Entity type string |
| `DYNAMIC` | `'dynamic'` | Entity type string |
| `CATCH` | `'catch'` | Object type string |
| `CIRCLE` | `'circle'` | Object type string |
| `BOUND` | `'bound'` | Object type string |
| `STICKY_THRESHOLD` | `0.004` | OnBounce velocity floor |
| `REAL_GRAVITY` | `9.8` | m/s² |
| `fps` | `60` | Fixed timestep |
| `MAP_GRAVITY` | `9.8/(100*60) = 0.001633...` | Per-frame gravity |
| `GRAVITY_Y` | `= MAP_GRAVITY` | Y component |
| `GRAVITY_X` | `MAP_GRAVITY/5 = 0.000326...` | X component (drag) |
| `DENSITY` | `1.74` | Default density |
| `DRAG` | `2.0` | Default drag |
| `BOX_SIZE` | `0.2` | Global size (only for global MASS/TV) |
| `MASS` | `0.069600...` | Global (BOX_SIZE based) |
| `TV` | `0.040414...` | Global terminal velocity |
| `X_BOUND` | `1` | World width |
| `Y_BOUND` | `1` | World height |

### PhysicsEntity — Constructor Parameters and Their Defaults
| Parameter | Default | Notes |
|-----------|---------|-------|
| `name` | `'example_entity'` | |
| `diameter` | `0.125` | Radius = diameter * 0.5 |
| `realGravity` | `9.8` | Per-entity real gravity |
| `stickyThreshold` | `0.99` | vy threshold for floor stick |
| `startX` | `0.5` | Initial x in [0,1] |
| `startY` | `0.5` | Initial y in [0,1] |
| `startVx` | `0.04` | Initial vx |
| `startVy` | `0.01` | Initial vy |
| `restitution` | `0.75` | Elasticity coefficient |
| `density` | `1.74` | Per-entity density |
| `drag` | `2.0` | Per-entity drag |
| `obj` | `CIRCLE` | Object type string |
| `types` | `KINEMATIC` | Motion type string |
| `overlap` | `1.0` | Collision radius multiplier |
| `egress` | `0.0` | Post-collision angle rotation (degrees) |
| `temporal` | `0` | Delay frames for collision |
| `mass` | `1.0` (overwritten) | Actually = density * diameter² |
| `collision_flag` | `None` | Set during step |

**Instance-computed on init:**
- `radius = diameter * 0.5`
- `mass = density * diameter²` (overrides the mass parameter!)
- `mapGravity = realGravity / (100 * fps)`
- `gravityX = mapGravity / 5`
- `gravityY = mapGravity`
- `tv = sqrt((2 * mass * mapGravity) / (density * diameter² * drag))`
- `redu_vx = True`, `redu_vy = True`
- `temporal_counter = 0`, `temporal_state = None`

### PhysicsEntity — Methods
| Method | Signature | Behavior |
|--------|-----------|---------|
| `getTop()` | `-> float` | `y + radius` |
| `getLeft()` | `-> float` | `x - radius` |
| `getRight()` | `-> float` | `x + radius` |
| `getBottom()` | `-> float` | `y - radius` |
| `gravity()` | `-> None` | Mutates vy, vx, gravityX, gravityY, redu_vx, redu_vy |

### Boundary — Constructor Parameters
| Parameter | Default | Notes |
|-----------|---------|-------|
| `name` | `'bound_name'` | |
| `obj` | `BOUND` | Object type string |
| `restitution` | `0.75` | Elasticity coefficient |
| `catch_side` | `None` | `'top'|'bottom'|'left'|'right'` |
| `collision_flag` | `None` | Set during step (not in engine but field exists) |

`widthLimit = X_BOUND = 1`, `heightLimit = Y_BOUND = 1`

`x = 0.5`, `y = 0.5` (center)

`getTop() = 1`, `getLeft() = 0`, `getRight() = 1`, `getBottom() = 0`

### CollisionDetector — Methods
| Method | Notes |
|--------|-------|
| `collideCirc(collider, collidee)` | Pure distance check, returns `(bool, 'circ')`. Threshold = sum of (radius * overlap). Side effect: sets `collidee.temporal_counter = collidee.temporal` if currently 0. |
| `collideBound(collider, collidee)` | Checks 4 sides in order: right, left, top, bottom. Returns `(True, 'catch')` if boundary has matching `catch_side`, else `(True, 'side')` or `(True, 'vert')`. **MUTATES collider.x or collider.y** to clamp to boundary edge. |
| `detect(collider, collidee)` | Dispatches to `collideCirc` or `collideBound` based on `obj` type. |

### solver — Methods
| Method | Notes |
|--------|-------|
| `resolve(player, entity, collision_type)` | Dispatches: if `entity.temporal_counter > 0` → `resolve_temporal`; else by type: `'circ'`→`resolve_circle`, `'catch'`→`resolve_catch`, `'side'`→`OnBounce.side`, `'vert'`→`OnBounce.vert`. |

### OnBounce — Methods
| Method | Notes |
|--------|-------|
| `check_sticky_x(player)` | Zeros vx/gravityX/redu_vx if `abs(vx) < 0.004` |
| `check_sticky_y(player)` | Zeros vy/gravityY/redu_vy if `abs(vy) < 0.004` |
| `side(player, entity)` | `vx = -vx * entity.restitution`, `vy = vy * entity.restitution`, then `check_sticky_x` |
| `vert(player, entity)` | `vx = vx * entity.restitution`, `vy = -vy * entity.restitution`, then `check_sticky_y` |

### Engine
| Method | Notes |
|--------|-------|
| `step(entities, elapsed)` | `elapsed` is unused — fixed timestep only. Outer loop: move + detect. |

---

## Reference Scenarios to Generate

These cover all code paths required by ENGN-07 and the CONTEXT.md decision to cover "all manipulation types":

| Scenario Key | Entity Config | Covers |
|-------------|---------------|--------|
| `michotte_baseline` | A kinematic vx=0 vy=0.01 → stationary B, restitution=0.95, catch_side=top | Baseline, catch, equal-mass elastic |
| `michotte_egress_30` | Same + cubeB.egress=30 | Egress rotation (positive angle) |
| `michotte_egress_neg30` | Same + cubeB.egress=-30 | Egress rotation (negative angle) |
| `michotte_egress_a_30` | Same + cubeA.egress=30 | Egress on player (not entity) |
| `overlap_tight_0_5` | cubeA.overlap=0.5 | Tight collision detection radius |
| `overlap_loose_1_5` | cubeA.overlap=1.5 | Early collision detection radius |
| `mass_2x` | cubeA.mass=2.0, cubeB.mass=1.0 | Unequal mass elastic collision |
| `mass_0_5x` | cubeA.mass=0.5, cubeB.mass=1.0 | Unequal mass (lighter collider) |
| `wall_bounce_side_left` | A starts left-moving near left wall | OnBounce.side |
| `wall_bounce_floor` | A starts falling near floor | OnBounce.vert |
| `dynamic_gravity` | A with types=DYNAMIC, vy=0.01 | PhysicsEntity.gravity(), tv limiting |
| `two_ball_type3` | A from left, B from right, meeting at center | type_3 style setup |
| `combined_egress_mass` | cubeB.egress=30 + cubeA.mass=2.0 | Combined manipulations |

Note: `temporal` scenario is complex due to entity-order-dependent behavior (see Pitfall 3). Generate it but document the exact entity list order used.

---

## State of the Art

| Old Approach | Current Approach | Notes |
|--------------|------------------|-------|
| PsychoPy Python experiment | jsPsych JavaScript browser experiment | Phase 1 already complete |
| Precomputed paths only (Phase 1) | Dual-mode precomputed + live (Phase 2) | This phase |
| No JS physics | Class-for-class Python port in ES modules | This phase |

**No deprecated patterns in scope for this phase.**

---

## Open Questions

1. **Temporal scenario determinism**
   - What we know: temporal_counter is set on first `detect()` call regardless of collision, and entity order in the list determines which entity is "player" vs "collidee" in `solver.resolve`.
   - What's unclear: The experiment runner always uses `[cubeA, cubeB, boundary]` order — does the temporal manipulation ever reliably fire in practice, or is it always preempted by normal elastic? The test trace above showed elastic taking over when B is the one that moves into range.
   - Recommendation: Generate the temporal fixture by starting A VERY close to B so A's movement triggers the collision at iteration 0 (not B's). Document entity positions in fixture metadata.

2. **`elapsed` parameter in Engine.step()**
   - What we know: The Python code accepts `elapsed` but never uses it (fixed timestep only).
   - What's unclear: Was there an intention to make this variable? Not critical for current phase.
   - Recommendation: Keep the parameter in JS signature for forward-compatibility but mark it unused with a comment.

3. **Module format for validation script**
   - What we know: `jspsych/package.json` uses `"type": "module"` (ES modules). Node.js can run ES modules directly with `node --experimental-vm-modules` or `.mjs` extension, or if `package.json` type=module.
   - What's unclear: Whether the validation script should live inside `jspsych/` (using its package.json) or at repo root with its own package.json.
   - Recommendation: Put validation script at `tests/validate-engine.js` with a minimal `tests/package.json` that sets `"type": "module"`. Run with `node tests/validate-engine.js`.

---

## Sources

### Primary (HIGH confidence)
- Direct source read: `physicsTask/core/engine.py` — complete class inventory, constant values, method behavior
- Direct source read: `physicsTask/experiment/runner.py` — how engine is used, entity setup, coordinate transform (subtract 0.5)
- Direct source read: `jspsych/src/plugins/physics-trial.js` — existing plugin structure for dual-mode extension
- Direct source read: `jspsych/src/config.js` — CONFIG constants
- Direct source read: `jspsych/src/utils/coordinates.js` — normToPixel, pixelToNorm
- Direct source read: `jspsych/package.json` — no bundler, ES modules
- Direct source read: `pyproject.toml` — existing CLI entry points, how to add new one
- Live Python execution: constant values verified (`MAP_GRAVITY`, `TV`, `mass`)
- Live Python execution: michotte scenario 120-frame trajectory run (collision at frame 27)
- Live Python execution: temporal_counter side-effect in `detect()` confirmed
- Live Python execution: entity-order impact on temporal behavior confirmed

### Secondary (MEDIUM confidence)
- Python trace showing egress(30) collision result: `B_vx=-0.00499965, B_vy=0.00865965` at frame 27

---

## Metadata

**Confidence breakdown:**
- Constants and exact values: HIGH — verified by live Python execution
- Engine step order and semantics: HIGH — read line-by-line, executed interactively
- Temporal behavior edge cases: HIGH — traced frame-by-frame with debug prints
- Dual-mode plugin architecture: HIGH — physics-trial.js fully read, extension pattern is straightforward
- Reference trajectory format: HIGH — designed based on actual engine output structure
- Validation script (Node.js): MEDIUM — `"type": "module"` in package.json means Node.js ES module support applies; no test run performed

**Research date:** 2026-03-27
**Valid until:** Stable for 90 days (engine code has no external dependencies)
