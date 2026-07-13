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
import PhysicsEntity from '../engine/PhysicsEntity.js';
import { checkDiscExit, exitAngle } from './disc-geometry.js';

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
export function stepDiscFrame(entities, state, opts = null) {
  const passthrough = entities.length > 2
    ? buildDiscPassthroughPairs(entities)
    : DISC_PASSTHROUGH_PAIRS;
  Engine.step(entities, 0, passthrough);

  // Temporal-gap countdown (Michotte temporal manipulation): both balls are
  // frozen at contact; when the counter reaches zero their velocities are
  // restored and the exchange resolves. NOTE: intentionally cleaner than the
  // rect engine's resolve_temporal (which lets the balls interpenetrate for
  // N frames and then snaps them back) — the frozen-contact rendering is the
  // intended phenomenology and avoids the snap-back artifact.
  if (state.temporalPending) {
    state.temporalPending.framesLeft -= 1;
    if (state.temporalPending.framesLeft <= 0) {
      entities[0].vx = state.temporalPending.moving.vx;
      entities[0].vy = state.temporalPending.moving.vy;
      entities[1].vx = state.temporalPending.center.vx;
      entities[1].vy = state.temporalPending.center.vy;
      state.temporalPending = null;
      resolveDiscCollision(entities[0], entities[1]);
      state.collided = true;
    }
  } else if (!state.collided && discBallsTouching(entities[0], entities[1])) {
    const temporal = entities[1].temporal || 0;
    if (temporal > 0) {
      state.temporalPending = {
        framesLeft: temporal,
        moving: { vx: entities[0].vx, vy: entities[0].vy },
        center: { vx: entities[1].vx, vy: entities[1].vy },
      };
      entities[0].vx = 0;
      entities[0].vy = 0;
      entities[1].vx = 0;
      entities[1].vy = 0;
    } else {
      resolveDiscCollision(entities[0], entities[1]);
      state.collided = true;
    }
  }

  if (entities.length > 2 && opts) {
    stepDiscDistractors(entities, state, opts);
  }
  return state.collided;
}

/**
 * All-pairs passthrough set for an entity list. With >2 entities, disc mode
 * disables EVERY engine-internal pair resolution (the engine only integrates
 * ballistic motion) and all collision handling happens app-level here —
 * same rationale as DISC_PASSTHROUGH_PAIRS (the slow-speed re-detection
 * undo), extended to distractor pairs which move at the same slow speeds.
 *
 * @param {PhysicsEntity[]} entities
 * @returns {Set<string>} 'nameA:nameB' for every ordered pair
 */
export function buildDiscPassthroughPairs(entities) {
  const pairs = new Set();
  for (let i = 0; i < entities.length; i++) {
    for (let j = 0; j < entities.length; j++) {
      if (i !== j) pairs.add(`${entities[i].name}:${entities[j].name}`);
    }
  }
  return pairs;
}

/**
 * Per-frame distractor handling (entities[2..]): rim reflection plus
 * optional edge-triggered elastic collisions against the two task balls.
 *
 * - Rim reflection: a distractor reaching the arena rim with outward radial
 *   velocity has that radial component mirrored — distractors stay inside
 *   the arena (the disc analogue of rect's Boundary walls).
 * - Collisions (opts.distractorCollisionEnabled): edge-triggered — resolved
 *   once on contact ENTRY (latched in state.distractorContacts), re-armed
 *   when the pair separates. This allows legitimate repeat collisions while
 *   preventing the level-triggered re-resolution undo that caused the
 *   original pass-through bug. Distractors never collide with each other
 *   (rect EntityManager parity).
 *
 * @param {PhysicsEntity[]} entities - [movingBall, centerBall, ...distractors]
 * @param {object} state - caller-owned; gains state.distractorContacts (Set)
 * @param {object} opts
 * @param {boolean} [opts.distractorCollisionEnabled=false]
 * @param {{x: number, y: number}} opts.arenaCenter - engine units
 * @param {number} opts.arenaRadius - engine units
 */
export function stepDiscDistractors(entities, state, opts) {
  const { distractorCollisionEnabled = false, arenaCenter, arenaRadius } = opts;
  if (!state.distractorContacts) state.distractorContacts = new Set();
  const contacts = state.distractorContacts;

  for (let d = 2; d < entities.length; d++) {
    const dist = entities[d];

    if (distractorCollisionEnabled) {
      for (let t = 0; t < 2; t++) {
        const key = `${dist.name}:${entities[t].name}`;
        const touching = discBallsTouching(dist, entities[t]);
        if (touching && !contacts.has(key)) {
          resolveDiscCollision(dist, entities[t]);
          contacts.add(key);
        } else if (!touching) {
          contacts.delete(key);
        }
      }
    }

    // Rim reflection: mirror the outward radial velocity component.
    const dx = dist.x - arenaCenter.x;
    const dy = dist.y - arenaCenter.y;
    const r = Math.sqrt(dx * dx + dy * dy);
    if (r > 0 && r + dist.radius >= arenaRadius) {
      const vr = (dist.vx * dx + dist.vy * dy) / r;
      if (vr > 0) {
        dist.vx -= 2 * vr * (dx / r);
        dist.vy -= 2 * vr * (dy / r);
      }
    }
  }
}

/**
 * Headless shadow simulation of one disc trial: run the entity_config with
 * stepDiscFrame (the exact production physics) until the STRUCK CENTER BALL
 * exits the arena, and return the exit metadata. Michotte-launching
 * semantics: the launcher strikes the resting center ball, the center ball
 * is knocked to the rim, and its exit angle is the trial's endpoint.
 *
 * Used at trial-generation time to precompute the physics-ALIGNED exit
 * angle (egressOverride: 0 — neutralises the CENTER ball's egress) alongside
 * the displayed physics-VIOLATING run (egressOverride: null = use the
 * configured egress) — the PV/PA pair the feedback-bias interpolation
 * consumes.
 *
 * Fresh PhysicsEntity instances are built from entity_config every call, so
 * the live trial's entities are never touched. ~600 frames per call — cheap
 * enough to run repeatedly at experiment start.
 *
 * @param {object} entityConfig - { movingBall: {...PhysicsEntity params}, centerBall: {...},
 *   distractors?: [...] }
 * @param {object} opts
 * @param {number|null} [opts.egressOverride=null] - replaces centerBall.egress
 *   when a number (0 = physics-aligned shadow run); null keeps the configured value.
 * @param {{x: number, y: number}} opts.arenaCenter - arena centre, engine units.
 * @param {number} opts.arenaRadius - arena radius, engine units.
 * @param {number} [opts.maxFrames=600] - simulation cap (glancing hits leave
 *   the center ball slow; see disc-trial-generator's max_exit_frames budget).
 * @param {boolean} [opts.distractorCollisionEnabled=false] - when true,
 *   entityConfig.distractors are simulated too (they can deflect the task
 *   balls, so the shadow run must include them to stay exact). When false,
 *   distractors are pure passthrough visuals and are skipped entirely.
 * @returns {{exit_angle: number|null, collided: boolean,
 *   collision_frame: number|null, exit_frame: number|null}}
 *   exit_angle is the CENTER ball's exit, atan2 radians about the arena
 *   centre; null when it never exits within maxFrames (miss trials — the
 *   center ball is never struck — or ultra-glancing hits).
 */
export function simulateDiscTrial(entityConfig, { egressOverride = null, arenaCenter, arenaRadius, maxFrames = 600, distractorCollisionEnabled = false }) {
  const centerParams = typeof egressOverride === 'number'
    ? { ...entityConfig.centerBall, egress: egressOverride }
    : { ...entityConfig.centerBall };
  const moving = new PhysicsEntity({ ...entityConfig.movingBall });
  const center = new PhysicsEntity(centerParams);
  // Explicit mass overrides (mass_levels condition): the constructor
  // recomputes mass = density*diameter^2, so decoupled masses must be
  // applied post-construction (rect physics-trial parity).
  if (entityConfig.movingBall.mass != null) moving.mass = entityConfig.movingBall.mass;
  if (entityConfig.centerBall.mass != null) center.mass = entityConfig.centerBall.mass;
  const entities = [moving, center];

  let stepOpts = null;
  if (distractorCollisionEnabled && Array.isArray(entityConfig.distractors)) {
    for (const dc of entityConfig.distractors) {
      entities.push(new PhysicsEntity({ ...dc }));
    }
    stepOpts = { distractorCollisionEnabled: true, arenaCenter, arenaRadius };
  }

  const { x: cx, y: cy } = arenaCenter;
  const state = { collided: false };
  let collisionFrame = null;
  let exitFrame = null;
  let exit_angle = null;

  for (let f = 1; f <= maxFrames; f++) {
    const collidedBefore = state.collided;
    stepDiscFrame(entities, state, stepOpts);
    if (!collidedBefore && state.collided) collisionFrame = f;

    // The center ball spawns AT the arena centre, so no spawn guard is
    // needed — its exit test is only meaningful once it has been struck.
    if (
      state.collided &&
      checkDiscExit(center.x, center.y, center.radius, cx, cy, arenaRadius)
    ) {
      exitFrame = f;
      exit_angle = exitAngle(center.x, center.y, cx, cy);
      break;
    }
  }

  return {
    exit_angle,
    collided: state.collided,
    collision_frame: collisionFrame,
    exit_frame: exitFrame,
  };
}
