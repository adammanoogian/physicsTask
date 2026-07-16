/**
 * bounce-physics.js
 *
 * The Bouncing scenario's sibling stepper (Phase 9, BNCE-04/BNCE-02).
 *
 * `reflection_deg` is Phase 9's one genuinely new derivation: a wall
 * reflection about a ROTATED normal, generalizing the engine's existing
 * axis-aligned OnBounce.side/vert bounces. The existing OnBounce IS
 * "restitution x reflect about the wall's axis-aligned normal":
 *   OnBounce.side(v) = restitution . F(v; (1,0))
 *   OnBounce.vert(v) = restitution . F(v; (0,1))
 * where F(v; n) = v - 2(v.n)n is the standard reflection operator.
 *
 * The generalized target is v' = restitution . F(v_in; n_rot(theta)),
 * n_rot(theta) = R(theta).n — rotate-the-NORMAL-then-reflect, NOT
 * reflect-then-rotate the output velocity (they do not commute; Pitfall A /
 * research Pitfall 6).
 *
 * v_in is not recoverable mid-Engine.step (OnBounce has already run and
 * mutated the entity in place by the time we can observe it). We exploit
 * the involution F(F(v;n);n) = v to avoid ever dividing by restitution:
 *   v_new = restitution . F(v_in; n_rot(theta))
 *         = F_rot( F(v_out) )
 * where v_out is OnBounce's ACTUAL post-restitution output (entity.vx/vy
 * readable after Engine.step returns). F(v_out) = r*v_in (involution
 * cancels the unrotated F, r factors out by linearity); then
 * F_rot(r*v_in) = v_new. The restitution factor never appears as an
 * explicit multiply/divide in applyReflectionDeg — it cancels algebraically.
 *
 * theta=0 exactness: Math.cos(0)===1, Math.sin(0)===0, so rotate(n,0)===n
 * bit-for-bit -> reflect(reflect(vOut,n),n)===vOut (involution). The
 * correction is a true no-op at theta=0 — applyReflectionDeg is called
 * UNCONDITIONALLY every wall-collision frame, with no `if (theta===0)`
 * guard (research Pitfall 2 discipline).
 *
 * Engine.step is called completely UNMODIFIED (zero engine/*.js diff) —
 * this module only reads/corrects entity.vx/vy AFTER Engine.step returns.
 *
 * Window-free on purpose (no CONFIG import) — importable from bare Node,
 * mirroring disc-physics.js's header rationale.
 */

import Engine from '../engine/Engine.js';
import PhysicsEntity from '../engine/PhysicsEntity.js';
import Boundary from '../engine/Boundary.js';
import OnBounce from '../engine/OnBounce.js';

const SIDE_NORMAL = { x: 1, y: 0 };
const VERT_NORMAL = { x: 0, y: 1 };

/**
 * Standard reflection operator: F(v; n) = v - 2(v.n)n.
 *
 * @param {{vx: number, vy: number}} v
 * @param {{x: number, y: number}} n - unit normal
 * @returns {{vx: number, vy: number}}
 */
export function reflect(v, n) {
  const dot = v.vx * n.x + v.vy * n.y;
  return { vx: v.vx - 2 * dot * n.x, vy: v.vy - 2 * dot * n.y };
}

/**
 * Rotate a unit vector n by thetaDeg degrees: R(theta).n.
 *
 * @param {{x: number, y: number}} n
 * @param {number} thetaDeg
 * @returns {{x: number, y: number}}
 */
export function rotate(n, thetaDeg) {
  const rad = (thetaDeg * Math.PI) / 180;
  const c = Math.cos(rad);
  const s = Math.sin(rad);
  return { x: n.x * c - n.y * s, y: n.x * s + n.y * c };
}

/**
 * Correct a just-bounced entity's velocity from the engine's axis-aligned
 * OnBounce result to the reflection-about-a-rotated-normal result, via the
 * involution composition (see module header). Only acts on 'side'/'vert'
 * collision_flags (the two flags OnBounce itself handles); no-op otherwise.
 *
 * Called UNCONDITIONALLY every frame regardless of reflectionDeg's value —
 * the no-op-at-0 property comes from the math, never an explicit branch.
 * Re-invokes the SAME single-axis sticky check OnBounce itself used.
 *
 * @param {object} entity - a PhysicsEntity-shaped object (vx, vy,
 *   collision_flag, gravityX, gravityY, redu_vx, redu_vy) — mutated in place.
 * @param {number} reflectionDeg - rotation angle in degrees.
 */
export function applyReflectionDeg(entity, reflectionDeg) {
  if (entity.collision_flag === 'side' || entity.collision_flag === 'vert') {
    const axisNormal = entity.collision_flag === 'side' ? SIDE_NORMAL : VERT_NORMAL;
    const vOut = { vx: entity.vx, vy: entity.vy }; // OnBounce's actual output
    const undone = reflect(vOut, axisNormal); // F(v_out) = r * v_in  (exact)
    const nRot = rotate(axisNormal, reflectionDeg);
    const vNew = reflect(undone, nRot); // F_rot(r*v_in) = v_new
    entity.vx = vNew.vx;
    entity.vy = vNew.vy;
    // Re-apply the SAME single-axis sticky check OnBounce itself used —
    // never branch this on reflectionDeg (research Pitfall 2 discipline).
    if (entity.collision_flag === 'side') OnBounce.check_sticky_x(entity);
    else OnBounce.check_sticky_y(entity);
  }
}

/**
 * Advance one Bouncing-arena frame: the UNMODIFIED Engine.step (no
 * passthroughPairs — boundary collisions must resolve normally), then the
 * reflection_deg correction on the ball. Single execution path — no
 * branching on theta values.
 *
 * entities is [ball, boundary] — restitution_mult/gravity_mult are baked
 * into the entities at construction time (see simulateBounceTrial), NOT
 * applied here.
 *
 * @param {[object, object]} entities - [ball, boundary]
 * @param {{reflection_deg?: number}} theta
 * @returns {object} the ball entity (for convenience/chaining)
 */
export function stepBounceFrame(entities, theta) {
  Engine.step(entities, 0);
  const ball = entities[0];
  applyReflectionDeg(ball, theta?.reflection_deg ?? 0);
  return ball;
}

/**
 * Headless paired-rollout simulator: build fresh entities from
 * entityConfigBase scaled by theta's multipliers, then step the real engine
 * for opts.maxFrames frames, recording per-frame ball state.
 *
 * Base restitution/gravity come from entityConfigBase (the generator
 * supplies them); this function multiplies by theta.restitution_mult /
 * theta.gravity_mult so a x1 multiplier is lossless (byte-identical to the
 * unscaled base values). Fresh entities every call — the live trial's
 * entities are never touched (disc-physics.js parity).
 *
 * @param {object} entityConfigBase - { ball: {...PhysicsEntity params},
 *   boundary: {...Boundary params} }
 * @param {{reflection_deg?: number, restitution_mult?: number, gravity_mult?: number}} theta
 * @param {{maxFrames?: number}} [opts]
 * @returns {{frames: Array<{x:number,y:number,vx:number,vy:number,collision_flag:string|null}>,
 *   num_bounces: number, path_positions: Array<{x:number,y:number}>,
 *   final: {x:number,y:number}, sawCatch: boolean}}
 */
export function simulateBounceTrial(entityConfigBase, theta, opts = {}) {
  const { maxFrames = 300 } = opts;
  const t = {
    reflection_deg: theta?.reflection_deg ?? 0,
    restitution_mult: theta?.restitution_mult ?? 1,
    gravity_mult: theta?.gravity_mult ?? 1,
  };

  const baseBallRestitution = entityConfigBase.ball.restitution;
  const baseBallGravity = entityConfigBase.ball.realGravity;
  const baseBoundaryRestitution = entityConfigBase.boundary.restitution;

  const ball = new PhysicsEntity({
    ...entityConfigBase.ball,
    restitution: baseBallRestitution * t.restitution_mult,
    realGravity: baseBallGravity * t.gravity_mult,
    types: 'dynamic',
  });
  // Explicit mass override (rect/disc parity): the constructor recomputes
  // mass = density*diameter^2, so an explicit entityConfigBase mass (if any)
  // is applied post-construction. Bouncing has none by default.
  if (entityConfigBase.ball.mass != null) ball.mass = entityConfigBase.ball.mass;

  // catch_side is ALWAYS forced null (Pitfall C) — every wall must resolve
  // as 'side'/'vert' so applyReflectionDeg can act on it; a stray catch
  // wall would freeze the ball and truncate bounces.
  const boundary = new Boundary({
    ...entityConfigBase.boundary,
    restitution: baseBoundaryRestitution * t.restitution_mult,
    catch_side: null,
  });

  const entities = [ball, boundary];
  const frames = [];
  let num_bounces = 0;
  let sawCatch = false;

  for (let f = 1; f <= maxFrames; f++) {
    stepBounceFrame(entities, t);

    if (ball.collision_flag === 'side' || ball.collision_flag === 'vert') num_bounces += 1;
    if (ball.collision_flag === 'catch') sawCatch = true;

    frames.push({ x: ball.x, y: ball.y, vx: ball.vx, vy: ball.vy, collision_flag: ball.collision_flag });
  }

  return {
    frames,
    num_bounces,
    path_positions: frames.map((fr) => ({ x: fr.x, y: fr.y })),
    final: { x: ball.x, y: ball.y },
    sawCatch,
  };
}
