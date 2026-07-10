/**
 * disc-physics.js
 *
 * One-shot collision stepping for the Phase 6 disc arena.
 *
 * WHY THIS EXISTS (pass-through bug): Engine.step resolves circle-circle
 * collisions with a velocity-only exchange and re-detects the SAME contact
 * from the second ball's perspective within the same frame (and again on
 * subsequent frames while the balls still overlap). Each re-resolution
 * exactly undoes the previous one — the algebra cancels — so whenever the
 * post-collision separation speed is too small to clear the overlap within
 * one frame, the collision annihilates itself and the moving ball grinds
 * straight through the center ball. Rect mode never hits this because its
 * ball speeds (~0.04/frame) clear the overlap immediately; disc speeds
 * (~0.01/frame) do not.
 *
 * Fix (engine untouched, rect parity preserved): disc mode passes the
 * moving/center pair to Engine.step via the existing passthroughPairs
 * mechanism so the engine only integrates ballistic motion, and applies the
 * SAME elastic exchange (solver.resolve_circle math, including the egress
 * rotation manipulation) exactly once, latched by the caller-owned state.
 *
 * Window-free on purpose: no CONFIG import, importable from Node test and
 * simulation scripts.
 */

import Engine from '../engine/Engine.js';

/**
 * Passthrough pair set that disables Engine-internal resolution for the
 * disc's moving/center ball pair (both directions — Engine.step checks
 * `entity:other` per iteration).
 */
export const DISC_PASSTHROUGH_PAIRS = new Set([
  'movingBall:centerBall',
  'centerBall:movingBall',
]);

/**
 * Contact test with the same semantics as CollisionDetector.collideCirc:
 * touching when dist <= r1*overlap1 + r2*overlap2.
 * Uses Math.sqrt(dx*dx + dy*dy), not Math.hypot, per repo convention.
 *
 * @param {PhysicsEntity} a
 * @param {PhysicsEntity} b
 * @returns {boolean}
 */
export function discBallsTouching(a, b) {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  const distance = Math.sqrt(dx * dx + dy * dy);
  return distance <= (a.radius * a.overlap) + (b.radius * b.overlap);
}

/**
 * Elastic collision between the moving ball and the center ball — the same
 * momentum-conserving exchange as solver.resolve_circle (equal-mass epsilon
 * branch and unequal-mass branch preserved), including the per-entity
 * `egress` rotation manipulation: a nonzero moving.egress rotates the moving
 * ball's velocity delta by that many degrees, producing a physics-VIOLATING
 * (false egress) displayed trajectory while the center ball stays honest.
 *
 * Callers apply this exactly ONCE per trial (see stepDiscFrame's latch) —
 * that one-shot discipline is what prevents the undo/pass-through failure.
 *
 * @param {PhysicsEntity} moving - the launched ball (player role)
 * @param {PhysicsEntity} center - the struck center ball (entity role)
 */
export function resolveDiscCollision(moving, center) {
  const p12 = [center.x - moving.x, center.y - moving.y];
  const v12 = [moving.vx - center.vx, moving.vy - center.vy];
  const dot = v12[0] * p12[0] + v12[1] * p12[1];
  const mag_sq = p12[0] * p12[0] + p12[1] * p12[1];

  let d_moving, d_center;
  if (moving.mass === center.mass) {
    // Equal-mass: epsilon 0.000001 in denominator (solver parity)
    const scale = dot / (mag_sq + 0.000001);
    d_moving = [scale * p12[0], scale * p12[1]];
    d_center = [scale * p12[0], scale * p12[1]];
  } else {
    // Unequal-mass: no epsilon (solver parity)
    const scaleA = (2 * center.mass / (moving.mass + center.mass)) * (dot / mag_sq);
    d_moving = [scaleA * p12[0], scaleA * p12[1]];
    const scaleB = (2 * moving.mass / (moving.mass + center.mass)) * (dot / mag_sq);
    d_center = [scaleB * p12[0], scaleB * p12[1]];
  }

  if (moving.egress !== 0) {
    const angle_rad = moving.egress * (Math.PI / 180);
    const cos_a = Math.cos(angle_rad);
    const sin_a = Math.sin(angle_rad);
    const d_egress = [
      d_moving[0] * cos_a - d_moving[1] * sin_a,
      d_moving[0] * sin_a + d_moving[1] * cos_a,
    ];
    moving.vx -= d_egress[0];
    moving.vy -= d_egress[1];
  } else {
    moving.vx -= d_moving[0];
    moving.vy -= d_moving[1];
  }

  if (center.egress !== 0) {
    const angle_rad = center.egress * (Math.PI / 180);
    const cos_a = Math.cos(angle_rad);
    const sin_a = Math.sin(angle_rad);
    const d_egress = [
      d_center[0] * cos_a - d_center[1] * sin_a,
      d_center[0] * sin_a + d_center[1] * cos_a,
    ];
    center.vx += d_egress[0];
    center.vy += d_egress[1];
  } else {
    center.vx += d_center[0];
    center.vy += d_center[1];
  }
}

/**
 * Advance one disc-arena frame: ballistic integration via Engine.step with
 * the ball pair's engine resolution disabled, then a one-shot elastic
 * resolution on first contact.
 *
 * @param {[PhysicsEntity, PhysicsEntity]} entities - [movingBall, centerBall]
 * @param {{collided: boolean}} state - caller-owned latch; state.collided is
 *   set true on the frame the collision resolves and never resolves again.
 * @returns {boolean} state.collided after this frame
 */
export function stepDiscFrame(entities, state) {
  Engine.step(entities, 0, DISC_PASSTHROUGH_PAIRS);
  if (!state.collided && discBallsTouching(entities[0], entities[1])) {
    resolveDiscCollision(entities[0], entities[1]);
    state.collided = true;
  }
  return state.collided;
}
