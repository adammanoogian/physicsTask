# Phase 4: Multi-Object - Research

**Researched:** 2026-03-28
**Domain:** N-body physics simulation extension, distractor ball rendering, seeded random generation, jsPsych canvas plugin extension
**Confidence:** HIGH (based on direct source reading of all existing engine, plugin, and experiment files)

---

## Summary

Phase 4 adds configurable distractor balls to the existing Ball A / Ball B collision prediction paradigm. The core task is unchanged: participants predict where Ball B lands. Distractor balls are grey, launch at the same time as Ball A, and interact physically with the scene. A trial may have 0–N distractors; collisions between distractors and Ball A/B are configurable per trial (on/off condition), while distractor-to-distractor and distractor-to-wall collisions are always active.

The existing engine is already N-body capable. `Engine.step()` iterates over an array of entities and resolves collisions between all pairs. The only constraint was that the experiment plugin hardcodes exactly two balls and one boundary in `liveEntities`. Phase 4 removes that constraint. No engine code changes are required; the work is entirely in a new `EntityManager`, an extended trial plugin, config additions, a distractor config generator, and timeline wiring.

The dominant architectural challenge is not the physics — it is managing the `entities` array correctly. Distractors must be added to the array in a controlled order, the "pass-through" condition (distractor-to-A/B collision off) requires filtering or skipping resolution for specific pairs, and the seeded random generator must produce valid distractor starting positions that do not overlap with Ball A, Ball B, or each other at frame 0.

**Primary recommendation:** Create an `EntityManager` class in `src/engine/EntityManager.js` that builds and owns the `entities` array from a normalized config object, with an optional `passthrough_pairs` set for the non-colliding condition. Extend `physics-trial.js` minimally by adding `distractor_configs` and `distractor_collision_enabled` parameters. Add a `DistractorGenerator` in `src/utils/distractor-generator.js` for seeded JS random config generation.

---

## Standard Stack

No new npm packages are required. All needed pieces are already present.

### Core (already installed)
| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| ES modules (native) | N/A | EntityManager, DistractorGenerator | No-bundler project pattern |
| jspsych | 8.2.3 | Plugin parameters, finishTrial | Already in project |

### Project modules (already exist)
| Module | Path | Purpose |
|--------|------|---------|
| `Engine` | `src/engine/Engine.js` | `Engine.step()` — already N-body |
| `PhysicsEntity` | `src/engine/PhysicsEntity.js` | Entity class — used for distractors |
| `Boundary` | `src/engine/Boundary.js` | World boundary — unchanged |
| `CollisionDetector` | `src/engine/CollisionDetector.js` | Already handles all pairs |
| `solver` | `src/engine/solver.js` | Already handles all collision types |
| `normToPixel`, `normSizeToPixel` | `src/utils/coordinates.js` | Rendering distractors |
| `CONFIG` | `src/config.js` | Extend with MULTI_OBJECT section |

### New modules to create
| Module | Path | Purpose |
|--------|------|---------|
| `EntityManager` | `src/engine/EntityManager.js` | Builds entities array from config, supports passthrough pairs |
| `DistractorGenerator` | `src/utils/distractor-generator.js` | Seeded random distractor configs with overlap validation |

**Installation:** None required.

---

## Architecture Patterns

### Recommended Project Structure

```
jspsych/src/
├── engine/
│   ├── constants.js           # unchanged
│   ├── PhysicsEntity.js       # unchanged
│   ├── Boundary.js            # unchanged
│   ├── CollisionDetector.js   # unchanged
│   ├── OnBounce.js            # unchanged
│   ├── solver.js              # unchanged
│   ├── Engine.js              # unchanged
│   ├── EntityManager.js       # NEW — builds + owns entities array
│   └── index.js               # add EntityManager export
├── plugins/
│   ├── physics-trial.js       # EXTEND — add distractor_configs, distractor_collision_enabled
│   └── feedback-trial.js      # unchanged
└── utils/
    ├── distractor-generator.js # NEW — seeded random distractor config
    ├── coordinates.js          # unchanged
    ├── csv-loader.js           # unchanged (or small extension for multi-object CSV)
    └── score-tracker.js        # unchanged
```

### Pattern 1: EntityManager — builds and owns the entities array

**What:** A class that receives a normalized trial config and constructs the `[cubeA, cubeB, ...distractors, boundary]` array. Owns a `passthroughPairs` Set to control which circle-circle collisions resolve normally vs. pass through.

**When to use:** Always in multi-object trials. For standard 2-ball trials, `EntityManager` with no distractors is identical to the current manual construction.

**EntityManager config shape:**
```javascript
{
  cubeA:    { /* PhysicsEntity params */ },
  cubeB:    { /* PhysicsEntity params */ },
  boundary: { /* Boundary params */ },
  distractors: [
    { name: 'dist_0', diameter: 0.125, startX: 0.3, startY: 0.5, startVx: 0.02, startVy: 0.005, types: 'kinematic', /* ... */ },
    // ...
  ],
  distractor_collision_enabled: true,  // when false, distractors pass through A and B
}
```

**Implementation outline:**
```javascript
// src/engine/EntityManager.js
import { PhysicsEntity } from './PhysicsEntity.js';
import { Boundary } from './Boundary.js';

export default class EntityManager {
  constructor(config) {
    this.cubeA = new PhysicsEntity({ name: 'cubeA', ...config.cubeA });
    this.cubeB = new PhysicsEntity({ name: 'cubeB', ...config.cubeB });
    this.distractors = (config.distractors || []).map((d, i) =>
      new PhysicsEntity({ name: d.name ?? `dist_${i}`, ...d })
    );
    this.boundary = new Boundary(config.boundary);

    // entities array: A first, then B, then distractors, then boundary
    // Order matters for Engine.step() iteration (same as Python [cubeA, cubeB, boundary])
    this.entities = [this.cubeA, this.cubeB, ...this.distractors, this.boundary];

    // passthroughPairs: Set of 'nameA:nameB' strings for pairs that skip elastic resolution
    // When distractor_collision_enabled === false: all distractor-to-A and distractor-to-B pairs
    this.passthroughPairs = new Set();
    if (!config.distractor_collision_enabled) {
      for (const d of this.distractors) {
        this.passthroughPairs.add(`${this.cubeA.name}:${d.name}`);
        this.passthroughPairs.add(`${d.name}:${this.cubeA.name}`);
        this.passthroughPairs.add(`${this.cubeB.name}:${d.name}`);
        this.passthroughPairs.add(`${d.name}:${this.cubeB.name}`);
      }
    }
    // distractor-to-distractor always collides (never added to passthroughPairs)
  }
}
```

**Why this structure:**
- Entity order `[A, B, distractors..., boundary]` matches the existing Python pattern and preserves the temporal behavior semantics for Ball B.
- Distractor-to-distractor collisions are always active — not added to `passthroughPairs`.
- The `passthroughPairs` Set is checked during each step to skip elastic resolution for specific pairs.

### Pattern 2: Engine.step() with passthrough pairs

**What:** Engine.step() needs a mechanism to skip circle-circle collision resolution for passthrough pairs. The cleanest approach is to pass `passthroughPairs` to `Engine.step()` as an optional parameter (defaults to empty Set for backward compatibility).

**Engine.step() extension:**
```javascript
// src/engine/Engine.js — backward-compatible extension
static step(entities, elapsed, passthroughPairs = null) {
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
        // Skip passthrough pairs (distractor-to-A/B when collision disabled)
        if (passthroughPairs && other.obj !== 'bound') {
          const key = `${entity.name}:${other.name}`;
          if (passthroughPairs.has(key)) continue;
        }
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

**CRITICAL NOTE on backward compatibility:** The existing two-ball `Engine.step(liveEntities, 0)` call passes no third argument. With `passthroughPairs = null` as default, the check `if (passthroughPairs && ...)` short-circuits correctly. No existing code breaks.

**CRITICAL NOTE on MOBJ-02 compliance:** The current `Engine.step()` already iterates all pairs. Adding distractors to the entities array is sufficient for N-body collision detection — no other engine changes are needed. The passthrough mechanism is the only addition.

### Pattern 3: physics-trial.js extension for N balls

**What:** Add `distractor_configs` (array of PhysicsEntity param objects) and `distractor_collision_enabled` (boolean) as new plugin parameters. In `trial()`, construct entities via `EntityManager` when in live mode and `distractor_configs.length > 0`.

**New plugin parameters:**
```javascript
// physics-trial.js additions
distractor_configs: {
  type: jsPsych.ParameterType.OBJECT,  // array
  default: [],
},
distractor_collision_enabled: {
  type: jsPsych.ParameterType.BOOL,
  default: true,
},
```

**Rendering distractors:** The existing `drawBall(img, normX, normY, ...)` helper draws a ball from a preloaded image. Distractors use canvas `arc()` instead — grey filled circles, no image asset required. This avoids needing to preload N grey ball images.

**Distractor draw helper:**
```javascript
function drawDistractor(ctx, normX, normY, diameterNorm, cw, ch, color = '#888888') {
  if (normX === null || isNaN(normX)) return;
  const { px, py } = normToPixel(normX, normY, cw, ch);
  const radiusPx = normSizeToPixel(diameterNorm / 2, ch);
  ctx.beginPath();
  ctx.arc(px, py, radiusPx, 0, Math.PI * 2);
  ctx.fillStyle = color;
  ctx.fill();
}
```

**Occlusion:** All balls (A, B, and distractors) occlude together using the same window. The `ballsVisible` flag already controls visibility for A and B. Distractors follow the same flag — when `ballsVisible === false`, skip drawing all distractors.

**True endpoint:** Ball B's true endpoint capture logic is unchanged. Distractors have no endpoint (they are not the prediction target). The `trueEndpointX/Y` variables still track Ball B (entity index 1 in the array).

**Live mode entities construction:**
```javascript
// In physics-trial.js trial(), live mode setup
if (trial.mode === 'live' && trial.entity_config) {
  const entityManager = new EntityManager({
    ...trial.entity_config,
    distractors: trial.distractor_configs || [],
    distractor_collision_enabled: trial.distractor_collision_enabled ?? true,
  });
  liveEntities = entityManager.entities;
  livePassthroughPairs = entityManager.passthroughPairs;
}
```

Then replace `Engine.step(liveEntities, 0)` with `Engine.step(liveEntities, 0, livePassthroughPairs)`.

### Pattern 4: DistractorGenerator — seeded random distractor configs

**What:** A utility that generates N distractor starting configs from a seed, validating that distractors do not overlap Ball A, Ball B, or each other at frame 0.

**Why seeded:** Python-generated configs take priority if provided via CSV. JS seeded random is the fallback for runtime generation (e.g., online studies without pre-generated CSV). The same seed must produce identical configs across sessions (reproducibility).

**Seeded random approach:** JavaScript's `Math.random()` is not seedable. Use a simple seeded PRNG (mulberry32 or xoshiro128). Hand-roll a minimal one — no library needed.

```javascript
// src/utils/distractor-generator.js
/**
 * Simple seeded PRNG (mulberry32). Returns a function that yields [0,1).
 */
function makeRng(seed) {
  let s = seed >>> 0;
  return function() {
    s += 0x6D2B79F5;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Generate N distractor configs from a seed.
 * Validates no overlap at frame 0 (retries up to maxAttempts per distractor).
 *
 * @param {number} n           - Number of distractors
 * @param {number} seed        - Integer seed for reproducibility
 * @param {object} ballA       - { x, y, diameter } (engine coords [0,1])
 * @param {object} ballB       - { x, y, diameter } (engine coords [0,1])
 * @param {object} [defaults]  - Default physics params for all distractors
 * @returns {Array<object>}    - Array of PhysicsEntity param objects
 */
export function generateDistractors(n, seed, ballA, ballB, defaults = {}) {
  const rng = makeRng(seed);
  const configs = [];
  const MARGIN = 0.05; // minimum clearance from walls
  const defaultParams = {
    diameter: 0.125,
    types: 'kinematic',
    restitution: 0.75,
    density: 1.74,
    drag: 2.0,
    overlap: 1.0,
    egress: 0.0,
    temporal: 0,
    ...defaults,
  };

  for (let i = 0; i < n; i++) {
    let placed = false;
    for (let attempt = 0; attempt < 200; attempt++) {
      const radius = defaultParams.diameter / 2;
      const x = MARGIN + radius + rng() * (1 - 2 * MARGIN - 2 * radius);
      const y = MARGIN + radius + rng() * (1 - 2 * MARGIN - 2 * radius);
      const startVx = (rng() - 0.5) * 0.04;
      const startVy = (rng() - 0.5) * 0.02;

      // Check overlap with A, B, and already-placed distractors
      const candidates = [
        { x: ballA.x, y: ballA.y, r: ballA.diameter / 2 },
        { x: ballB.x, y: ballB.y, r: ballB.diameter / 2 },
        ...configs.map(c => ({ x: c.startX, y: c.startY, r: c.diameter / 2 })),
      ];

      const overlaps = candidates.some(c => {
        const dx = x - c.x;
        const dy = y - c.y;
        return Math.sqrt(dx * dx + dy * dy) < (radius + c.r) * 1.5; // 1.5x safety margin
      });

      if (!overlaps) {
        configs.push({ ...defaultParams, name: `dist_${i}`, startX: x, startY: y, startVx, startVy });
        placed = true;
        break;
      }
    }
    if (!placed) {
      console.warn(`DistractorGenerator: could not place distractor ${i} after 200 attempts`);
    }
  }
  return configs;
}
```

**Why hand-roll mulberry32:** No library needed, 8 lines, deterministic across all JS engines, well-documented algorithm. Do NOT use `Math.random()` — it is not seedable in standard JS.

### Pattern 5: CONFIG extension for multi-object

**Extend `config.js` with a `MULTI_OBJECT` section:**
```javascript
MULTI_OBJECT: {
  enabled: false,           // master toggle — set true to enable distractor trials
  block_mode: 'interleaved',// 'interleaved' | 'separate' — trial mixing strategy
  distractor_color: '#888888', // grey tone for distractor balls
  distractor_default_diameter: 0.125,
  distractor_default_density: 1.74,
  default_seed: 42,         // fallback seed when no per-trial seed provided
  // CSV paths for Python-generated distractor configs (null = JS random only)
  distractor_csv_url: null,
},
```

### Pattern 6: Instruction screen for distractors

**What:** A jsPsych HTML keyboard response trial explaining that grey balls are distractors and the task remains predicting Ball B's landing.

**Placement in timeline:** Before the multi-object practice trial, either in the instruction loop or as a standalone screen before the multi-object block.

**Practice trial:** Use a standard `PhysicsTrialPlugin` trial node with `distractor_configs` populated, tagged `trial_part: 'practice_multi_object'`.

### Anti-Patterns to Avoid

- **Adding distractor rendering inside the existing two-ball render() helper:** The existing `render(ax, ay, bx, by, showBalls)` signature is clean. Do not mutate it — add a parallel distractor draw call after the existing call.
- **Storing distractor positions in separate arrays like path_data.ax/ay:** The precomputed path arrays do not accommodate distractors (they are always live-mode). Do not attempt to extend the precomputed path format for distractors.
- **Checking passthroughPairs inside `CollisionDetector.detect()`:** `detect()` has Python parity requirements and cannot be modified. The passthrough check belongs in `Engine.step()` before calling `detect()`.
- **Using `Math.random()` for distractor seed:** Not reproducible. Always use mulberry32 or a seeded PRNG.
- **Distractor as Ball A/B collision target for catch zone:** The catch zone always targets Ball B only. Distractors entering the catch zone should not trigger trial end — the catch zone check must remain specific to participant click (not entity collision flag).
- **Putting distractors before Ball B in the entities array:** Ball B must remain at `entities[1]` for the existing true-endpoint capture logic (`liveEntities[1].collision_flag === 'catch'`) to work unchanged.

---

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| N-body collision | Custom O(N²) loop | Existing `Engine.step()` | Already does all pairs; just extend the entities array |
| Seeded PRNG | Using `Math.random()` with a manual seed | mulberry32 (8 lines, hand-rolled) | `Math.random()` is not seedable in JS; mulberry32 is minimal and correct |
| Grey ball image | Adding `ball_grey.png` asset | Canvas `arc()` + `fillStyle` | No preload needed; grey is semantically different from A/B which use images |
| Distractor overlap validation | No validation | Retry loop in DistractorGenerator | Overlapping distractors at frame 0 cause immediate collision explosions |
| CSV loading for Python-generated distractor configs | New CSV format | Extend existing `csv-loader.js` pattern (PapaParse, same column pattern) | Consistent with how paths and metadata are loaded |

**Key insight:** The engine already handles N bodies. The gap is entirely in the data model (how are N entities configured per trial) and the plugin rendering (drawing N grey circles). The engine itself is untouched except for the passthrough parameter.

---

## Common Pitfalls

### Pitfall 1: Ball B must stay at entities[1]

**What goes wrong:** If distractors are inserted before Ball B in the entities array, `liveEntities[1].collision_flag === 'catch'` no longer refers to Ball B. True endpoint capture silently breaks.

**Why it happens:** Array index shortcuts in the existing plugin for cubeA (index 0) and cubeB (index 1).

**How to avoid:** `EntityManager` must guarantee entity order: `[cubeA, cubeB, ...distractors, boundary]`. Access Ball B by name (`entityManager.cubeB`) rather than index in any new code.

**Warning signs:** Ghost ball appears at wrong position during feedback; true endpoint always (0, 0).

### Pitfall 2: temporal_counter side effect fires for ALL circle-circle pairs

**What goes wrong:** `CollisionDetector.detect()` sets `collidee.temporal_counter = collidee.temporal` on the FIRST call between any two circles, even if no collision occurs. With N distractors, every distractor runs through `detect()` against every other circle at each frame. If any distractor has `temporal > 0`, this fires on frame 1.

**Why it happens:** Python engine design (from Phase 2 research): `temporal_counter` is initialized from `temporal` on the first `detect()` call between any pair, regardless of collision outcome.

**How to avoid:** Keep distractor `temporal = 0` by default (already the PhysicsEntity default). Only Ball B uses temporal manipulation in existing trials.

**Warning signs:** Distractor freeze behavior appearing unexpectedly.

### Pitfall 3: Passthrough pairs must not be checked for boundary collisions

**What goes wrong:** The passthrough pairs skip logic applies to circle-circle collisions. If the skip check also fires for boundary collisions, distractors will phase through walls.

**Why it happens:** Boundary entities have `obj = 'bound'`, not `'circle'`. The skip check must be gated on `other.obj !== 'bound'` (or equivalently, `other.obj === CIRCLE`).

**How to avoid:** In `Engine.step()`, the passthrough check must include: `if (passthroughPairs && other.obj !== BOUND) { ... }`. Boundary collisions always resolve normally.

**Warning signs:** Distractors flying through walls during the pass-through condition.

### Pitfall 4: Seeded generation must produce identical configs across sessions

**What goes wrong:** Using `Date.now()` or `Math.random()` in the distractor generator produces different configs each run. Reproducibility breaks.

**Why it happens:** JS has no built-in seeded random.

**How to avoid:** Use mulberry32 PRNG seeded from a per-trial seed stored in trial data. Both Python-CSV and JS-seeded paths must store the seed used in trial output data for analysis traceability.

**Warning signs:** Two participants with the same trial config see different distractor positions.

### Pitfall 5: Overlap between distractor starting position and Ball A/B triggers immediate collision explosion

**What goes wrong:** If a distractor spawns inside or touching Ball A or B, the elastic collision resolver fires at frame 1 with zero distance (mag_sq ≈ 0), producing Inf or NaN velocities.

**Why it happens:** `resolve_circle` divides by `mag_sq`. When two circles overlap completely at frame 0, mag_sq ≈ 0.

**How to avoid:** `DistractorGenerator` validates minimum separation at frame 0 with a 1.5× radius buffer. Also validate before inserting Python-generated configs.

**Warning signs:** Balls flying off screen at frame 1 during multi-object trials.

### Pitfall 6: distractor_configs as a static object parameter vs. function parameter

**What goes wrong:** If `distractor_configs` is generated at timeline-build time for Python-CSV mode and the CSV fails to load, the trial node gets an empty array with no fallback.

**Why it happens:** Static parameters are resolved at timeline-build time.

**How to avoid:** Generate distractor configs during `buildTimeline()` after CSV load (same pattern as `trueEndpoints`). If CSV is absent, fall back to JS seeded generation with `CONFIG.MULTI_OBJECT.default_seed`. No function parameters needed here — the fallback logic lives in the async `buildTimeline()` function.

### Pitfall 7: Occlusion visual — distractors must also disappear during occlusion

**What goes wrong:** If distractor drawing is not gated on `ballsVisible`, distractors remain visible while Ball A and Ball B disappear. This partially reveals physics during the prediction phase.

**Why it happens:** The decision is that all balls occlude together (from CONTEXT.md).

**How to avoid:** The `ballsVisible` flag already controls the display of all balls. Distractor draws must be inside the same `if (showBalls)` block as Ball A and B.

---

## Code Examples

### EntityManager construction
```javascript
// Source: src/engine/EntityManager.js (new file)
import PhysicsEntity from './PhysicsEntity.js';
import Boundary from './Boundary.js';

export default class EntityManager {
  constructor(config) {
    this.cubeA = new PhysicsEntity({ name: 'cubeA', ...config.cubeA });
    this.cubeB = new PhysicsEntity({ name: 'cubeB', ...config.cubeB });
    this.distractors = (config.distractors || []).map((d, i) =>
      new PhysicsEntity({ name: d.name ?? `dist_${i}`, ...d })
    );
    this.boundary = new Boundary(config.boundary || {});
    // CRITICAL: cubeB always at index 1
    this.entities = [this.cubeA, this.cubeB, ...this.distractors, this.boundary];
    // Build passthrough pairs for non-colliding condition
    this.passthroughPairs = new Set();
    if (config.distractor_collision_enabled === false) {
      for (const d of this.distractors) {
        this.passthroughPairs.add(`${this.cubeA.name}:${d.name}`);
        this.passthroughPairs.add(`${d.name}:${this.cubeA.name}`);
        this.passthroughPairs.add(`${this.cubeB.name}:${d.name}`);
        this.passthroughPairs.add(`${d.name}:${this.cubeB.name}`);
      }
    }
  }
}
```

### Engine.step() with passthrough (backward-compatible)
```javascript
// src/engine/Engine.js — add optional third parameter
import { BOUND, DYNAMIC, KINEMATIC } from './constants.js';
import CollisionDetector from './CollisionDetector.js';
import solver from './solver.js';

export default class Engine {
  static step(entities, elapsed, passthroughPairs = null) {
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
          // Passthrough: skip circle-circle resolution for designated pairs
          if (passthroughPairs && !other.obj.includes(BOUND)) {
            if (passthroughPairs.has(`${entity.name}:${other.name}`)) continue;
          }
          const [collision, collisionType] = CollisionDetector.detect(entity, other);
          if (collision) {
            entity.collision_flag = collisionType;
            solver.resolve(entity, other, collisionType);
          }
        }
      }
    }
  }
}
```

### Distractor rendering in physics-trial.js
```javascript
// Source: extends existing drawBall pattern in physics-trial.js
function drawDistractor(normX, normY, diameterNorm) {
  if (normX === null || isNaN(normX)) return; // occluded or invalid
  const { px, py } = normToPixel(normX, normY, cw, ch);
  const radiusPx = normSizeToPixel(diameterNorm / 2, ch);
  ctx.beginPath();
  ctx.arc(px, py, radiusPx, 0, Math.PI * 2);
  ctx.fillStyle = CONFIG.MULTI_OBJECT.distractor_color;
  ctx.fill();
}

// In render() — after existing ball draws, inside the showBalls block
function render(axNorm, ayNorm, bxNorm, byNorm, distractorPositions, showBalls) {
  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, cw, ch);
  drawCatchZone();
  if (showBalls) {
    drawBall(imgA, axNorm, ayNorm, halfAPx, sizeAPx);
    drawBall(imgB, bxNorm, byNorm, halfBPx, sizeBPx);
    for (const dp of distractorPositions) {
      drawDistractor(dp.x, dp.y, dp.diameter);
    }
  }
}
```

### DistractorGenerator mulberry32 PRNG
```javascript
// src/utils/distractor-generator.js
function makeRng(seed) {
  let s = seed >>> 0;
  return function() {
    s += 0x6D2B79F5;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
```

### Trial node construction with distractors
```javascript
// In experiment.js buildTimeline()
const trialNode = {
  type: PhysicsTrialPlugin,
  trial_index: i,
  mode: CONFIG.PHYSICS_MODE,
  distractor_configs: distractorConfigsForTrial[i] || [],
  distractor_collision_enabled: trialMeta?.distractor_collision ?? true,
  // ... existing params
};
```

### Instruction screen for distractor trials
```javascript
// In experiment.js, before multi-object practice trial
if (CONFIG.MULTI_OBJECT.enabled) {
  timeline.push({
    type: jsPsychHtmlKeyboardResponse,
    stimulus: `
      <div style="max-width:800px; margin:0 auto; text-align:left; padding:20px;">
        <h2>New: Distractor Balls</h2>
        <p>Some trials now include <strong style="color:#888888">grey balls</strong>.
           These are <em>distractor balls</em> — they move around and bounce, but they
           are not the target.</p>
        <p>Your task is still the same: predict where the
           <strong style="color:#4444ff">blue ball</strong> will land.</p>
        <p>Press <strong>Space</strong> to try a practice trial.</p>
      </div>`,
    choices: [' '],
    data: { trial_part: 'multi_object_instructions' },
  });
  // Push a practice trial with distractors
  timeline.push(buildMultiObjectPracticeTrialNode());
}
```

---

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| Hardcoded 2-ball entity array | EntityManager builds N-entity array from config | Phase 4 | Cleanly extends to N entities without modifying Engine |
| No distractor concept | Distractor balls with configurable A/B collision | Phase 4 | Enables within-subjects comparison of interacting vs. pass-through distractors |
| All trials run same 2-ball physics | Per-trial `distractor_configs` parameter | Phase 4 | Each trial can independently specify number and physics of distractors |

**No deprecated patterns in scope for this phase.**

---

## Open Questions

1. **Skip criteria for invalid distractor configurations**
   - What we know: MOBJ-03 requires matching Python skip criteria. The Python `ExperimentDesign` in `conditions.py` does not currently have multi-object skip logic — it handles overlap/egress/temporal/mass conditions. No explicit "skip" function for distractor placement is present in the Python code.
   - What's unclear: What constitutes an "invalid" distractor trial in the Python design generator? Is it purely geometric (overlap at t=0)? Or does it include trajectory-based criteria (distractor never interacts with scene)?
   - Recommendation: Define skip criteria conservatively as: (1) overlap at t=0 between any two entities (geometric check, already handled by DistractorGenerator retry loop); (2) distractor starting outside world boundary. Document this as the JS implementation of skip criteria. Flag that no Python reference exists for multi-object skip criteria specifically.

2. **CSV format for Python-generated distractor configs**
   - What we know: Python `conditions.py` supports generating trial configs to CSV. The existing `trial_metadata.csv` has columns `path_number`, `cueSizeA`, `cueSizeB`.
   - What's unclear: No Python script currently generates distractor positions to CSV. A new column schema is needed.
   - Recommendation: Define a new optional `distractor_metadata.csv` format during planning. Suggested schema: `trial_index`, `n_distractors`, `distractor_collision_enabled`, `seed`, and per-distractor columns `dist_{i}_x`, `dist_{i}_y`, `dist_{i}_vx`, `dist_{i}_vy`, `dist_{i}_diameter`. The planner should include a task to generate this CSV from Python or document the schema for JS-only generation.

3. **Block structure for multi-object trials**
   - What we know: Config toggle controls whether multi-object trials are a separate block or interleaved (from CONTEXT.md). The existing timeline is a flat for-loop over 81 trials.
   - What's unclear: If separate block, does it run after the standard 81-trial block or replace some trials? How many multi-object trials are in a block?
   - Recommendation: Implement both modes. `block_mode: 'separate'` appends a new block after the standard 81 trials. `block_mode: 'interleaved'` marks specific trial indices as multi-object using the `distractor_metadata.csv` (or a flag in `trial_metadata.csv`). Leave the specific trial count and schedule as a planning decision.

4. **Distractor color grey tone**
   - What we know: CONTEXT.md: "Grey/neutral tone for distractors" is Claude's discretion.
   - Recommendation: Use `#888888` (mid-grey). Visually distinct from the black background (`#000000`), the red ball, and the blue ball. Contrasts well. Not so light as to be confused with the catch zone outline.

---

## Sources

### Primary (HIGH confidence)
- Direct source read: `jspsych/src/engine/Engine.js` — complete N-body iteration loop confirmed, entities array structure
- Direct source read: `jspsych/src/engine/PhysicsEntity.js` — constructor params, all defaults
- Direct source read: `jspsych/src/engine/CollisionDetector.js` — temporal_counter side effect, all pair detection
- Direct source read: `jspsych/src/engine/solver.js` — all resolver dispatch paths
- Direct source read: `jspsych/src/engine/Boundary.js` — boundary structure
- Direct source read: `jspsych/src/engine/constants.js` — BOUND, CIRCLE, KINEMATIC, DYNAMIC
- Direct source read: `jspsych/src/engine/index.js` — barrel exports
- Direct source read: `jspsych/src/plugins/physics-trial.js` — live mode entity setup, state machine, true endpoint capture, render helpers, endTrial output
- Direct source read: `jspsych/src/plugins/feedback-trial.js` — unchanged for this phase
- Direct source read: `jspsych/src/config.js` — CONFIG structure, existing FEEDBACK section as extension pattern
- Direct source read: `jspsych/src/experiment.js` — timeline assembly, live mode entity_config pattern, instruction loop
- Direct source read: `jspsych/src/utils/csv-loader.js` — CSV loading pattern for new distractor_metadata.csv
- Direct source read: `jspsych/src/utils/score-tracker.js` — unchanged for this phase
- Direct source read: `.planning/phases/04-multi-object/04-CONTEXT.md` — all user decisions
- Direct source read: `.planning/phases/02-live-physics-engine/02-RESEARCH.md` — engine architecture, entity order, temporal pitfalls
- Direct source read: `.planning/phases/03-feedback-reward/03-RESEARCH.md` — true endpoint capture, jsPsych patterns
- Direct source read: `physicsTask/experiment/conditions.py` — Python ExperimentDesign, no existing multi-object skip criteria
- Direct source read: `.planning/REQUIREMENTS.md` — MOBJ-01 through MOBJ-04, TRIAL-07
- Direct source read: `.planning/ROADMAP.md` — Phase 4 scope and planned plan breakdown

### Secondary (MEDIUM confidence)
- mulberry32 PRNG algorithm — well-documented, widely used for seeded JS random in game dev contexts. No Context7 verification needed (standard algorithm, not a library).

### Tertiary (LOW confidence)
- None

---

## Metadata

**Confidence breakdown:**
- Engine N-body extension: HIGH — Engine.step() already iterates all pairs; verified by reading source
- Passthrough pairs mechanism: HIGH — Engine.step() source confirms the iteration point for the skip check
- EntityManager design: HIGH — straightforward composition of existing classes; no unknowns
- DistractorGenerator seeded PRNG: HIGH — mulberry32 is a known-good algorithm; overlap validation pattern is standard
- Trial plugin extension: HIGH — physics-trial.js fully read; distractor draw path is additive, no mutation of existing logic
- Skip criteria for MOBJ-03: LOW — no Python reference implementation exists for multi-object skip criteria

**Research date:** 2026-03-28
**Valid until:** 2026-06-28 (no external dependencies; engine code is stable)
