/**
 * projectile-physics.js
 *
 * The Projectile / Falling scenario's sibling stepper (Phase 10, PROJ-01/
 * PROJ-02/PROJ-03/PROJ-04).
 *
 * `drift_accel` is Phase 10's one genuinely new derivation: a frame-index-
 * gated horizontal force nudge, applied ONLY at/after each trial's own
 * `cutoff_index` — never a live "am I occluded" flag inside the per-frame
 * physics step (research/PITFALLS.md Pitfall 3). Occlusion is decided
 * post-hoc from an already-known frame number, not read live during the
 * step; the gate below is a pure `frameIndex >= cutoffIndex` comparison
 * against the trial's own already-known cutoff, mirroring Phase 7's
 * `visible_post_collision_frames`/`post_collision_frames` occlusion-trigger
 * precedent (config.js) and Bouncing's registry occlusion convention
 * (scenarios/registry.js header).
 *
 * The nudge is applied UNCONDITIONALLY every frame (no `if (theta===0)`
 * guard, research Pitfall 2 discipline): `activeDrift` evaluates to exactly
 * `0` whenever `frameIndex < cutoffIndex` OR `theta.drift_accel` is `0`, so
 * `ball.vx += activeDrift` is a bit-for-bit no-op in both cases — never a
 * skipped statement. Applied BEFORE Engine.step so the SAME frame's position
 * integration reflects it (mirrors Pitfall 7's "same point as gravity,
 * before position update" as closely as a sibling stepper can — we cannot
 * inject between the engine's internal gravity()/move, so immediately-before
 * -step is the correct approximation).
 *
 * frameIndex is 1-INDEXED (the frame number about to be produced):
 * simulateProjectileTrial loops `for (f = 1; f <= maxFrames; f++)` and calls
 * `stepProjectileFrame(entities, theta, f, cutoffIndex)`, so `frames[f-1]`
 * is the state AFTER producing frame `f`. 10-02's live loop must pass a
 * consistent 1-indexed value (e.g. `bounceFrameCount + 1`).
 *
 * gravity_mult / drag_mult are baked into fresh PhysicsEntity construction
 * at simulateProjectileTrial's call time (realGravity = base * gravity_mult,
 * drag = base_drag * drag_mult) — stepProjectileFrame NEVER applies these
 * multipliers itself. The ball is `types:'dynamic'` (Pitfall B — a
 * 'kinematic' entity never calls PhysicsEntity.gravity(), which would
 * silently make gravity_mult inert).
 *
 * Ground-plane landing-x (PROJ-04): unlike Bouncing (which forces
 * `boundary.catch_side = null` so every wall bounces), Projectile does the
 * OPPOSITE — `boundary.catch_side` is passed through from entityConfigBase
 * verbatim (expected 'down'), so the ball is CAUGHT at the ground plane
 * (CollisionDetector.js's bottom-catch branch returns collision_flag='catch'
 * and the ball's velocity is zeroed by solver.js's resolve_catch). final.x
 * at that catch is the landing-x endpoint.
 *
 * theta=0 exactness: with drift_accel=0, activeDrift is always 0 regardless
 * of the frame-index gate, so `ball.vx += 0` is exact; gravity_mult=1/
 * drag_mult=1 are lossless at construction (BASE*1===BASE). So
 * simulateProjectileTrial(base, {drift_accel:0, gravity_mult:1,
 * drag_mult:1}) reproduces a completely unmodified Engine.step rollout
 * bit-for-bit (deepStrictEqual, not tolerance).
 *
 * Engine.step is called completely UNMODIFIED (zero engine/*.js diff) —
 * this module only reads/writes entity.vx (the drift nudge) and calls
 * Engine.step; it never touches Engine.js/PhysicsEntity.js/Boundary.js.
 *
 * Window-free on purpose (no CONFIG import) — importable from bare Node,
 * mirroring bounce-physics.js's/disc-physics.js's header rationale.
 */

import Engine from '../engine/Engine.js';
import PhysicsEntity from '../engine/PhysicsEntity.js';
import Boundary from '../engine/Boundary.js';

/**
 * Advance one Projectile-arena frame: apply the occlusion-gated drift nudge
 * (a pure frame-index comparison against cutoffIndex — NEVER a live
 * occlusion flag), then the UNMODIFIED Engine.step. Single execution path —
 * no branching on theta values.
 *
 * entities is [ball, boundary]. gravity_mult/drag_mult are baked into the
 * entities at construction time (see simulateProjectileTrial), NOT applied
 * here.
 *
 * @param {[object, object]} entities - [ball, boundary]
 * @param {{drift_accel?: number}} theta
 * @param {number} frameIndex - 1-indexed: the frame number about to be produced
 * @param {number} cutoffIndex - the trial's own occlusion/drift-onset frame
 * @returns {object} the ball entity (for convenience/chaining)
 */
export function stepProjectileFrame(entities, theta, frameIndex, cutoffIndex) {
  const ball = entities[0];
  const activeDrift = frameIndex >= cutoffIndex ? (theta?.drift_accel ?? 0) : 0;
  ball.vx += activeDrift; // phantom horizontal accel; +0 is a bit-for-bit no-op
  Engine.step(entities, 0); // UNMODIFIED engine; gravity() + move happen inside
  return ball;
}

/**
 * Headless paired-rollout simulator: build fresh entities from
 * entityConfigBase scaled by theta's multipliers, then step the real engine
 * for opts.maxFrames frames, recording per-frame ball state.
 *
 * Base realGravity/drag come from entityConfigBase (the generator supplies
 * them); this function multiplies by theta.gravity_mult/theta.drag_mult so
 * a x1 multiplier is lossless (byte-identical to the unscaled base values).
 * Fresh entities every call — the live trial's entities are never touched
 * (bounce-physics.js/disc-physics.js parity).
 *
 * boundary.catch_side is passed through from entityConfigBase.boundary
 * VERBATIM (expected 'down' for the ground-plane landing-x endpoint) — never
 * forced null, unlike simulateBounceTrial.
 *
 * @param {object} entityConfigBase - { ball: {...PhysicsEntity params},
 *   boundary: {...Boundary params} }
 * @param {{drift_accel?: number, gravity_mult?: number, drag_mult?: number}} theta
 * @param {{maxFrames?: number, cutoffIndex?: number}} [opts]
 * @returns {{frames: Array<{x:number,y:number,vx:number,vy:number,collision_flag:string|null}>,
 *   path_positions: Array<{x:number,y:number}>, final: {x:number,y:number},
 *   landingFrame: (number|null), sawCatch: boolean}}
 */
export function simulateProjectileTrial(entityConfigBase, theta, opts = {}) {
  const { maxFrames = 300, cutoffIndex = Infinity } = opts;
  const t = {
    drift_accel: theta?.drift_accel ?? 0,
    gravity_mult: theta?.gravity_mult ?? 1,
    drag_mult: theta?.drag_mult ?? 1,
  };

  const baseBallGravity = entityConfigBase.ball.realGravity;
  const baseBallDrag = entityConfigBase.ball.drag;

  const ball = new PhysicsEntity({
    ...entityConfigBase.ball,
    realGravity: baseBallGravity * t.gravity_mult,
    drag: baseBallDrag * t.drag_mult,
    types: 'dynamic',
  });
  // Explicit mass override (rect/disc/bounce parity): the constructor
  // recomputes mass = density*diameter^2, so an explicit entityConfigBase
  // mass (if any) is applied post-construction. Projectile has none by
  // default.
  if (entityConfigBase.ball.mass != null) ball.mass = entityConfigBase.ball.mass;

  const boundary = new Boundary({ ...entityConfigBase.boundary });

  const entities = [ball, boundary];
  const frames = [];
  let sawCatch = false;
  let landingFrame = null;

  for (let f = 1; f <= maxFrames; f++) {
    stepProjectileFrame(entities, t, f, cutoffIndex);

    if (ball.collision_flag === 'catch' && !sawCatch) {
      sawCatch = true;
      landingFrame = f;
    }

    frames.push({ x: ball.x, y: ball.y, vx: ball.vx, vy: ball.vy, collision_flag: ball.collision_flag });
  }

  return {
    frames,
    path_positions: frames.map((fr) => ({ x: fr.x, y: fr.y })),
    final: { x: ball.x, y: ball.y },
    landingFrame,
    sawCatch,
  };
}
