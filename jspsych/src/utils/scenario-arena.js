/**
 * scenario-arena.js
 *
 * Bouncing's arena delegate (Phase 9, BNCE-06) — the FIRST scenario to
 * populate registry.js's `delegate` field. Bouncing reuses the rect-arena
 * canvas/black-background/state-machine (`arena: 'rect'` in bounce.js's
 * registry descriptor); physics-trial.js consults this module ONE LEVEL
 * INSIDE its existing rect (`else`) branches for rendering and free-2D-click
 * hit-testing, instead of the hardcoded drawBall/CATCH_ZONE/hitTestRect
 * logic — mirroring exactly how disc-arena.js is consulted inside the
 * top-level arena_mode==='disc' branch, just one nesting level deeper.
 *
 * Exports:
 *   - buildBounceEntities(entity_config) -> [ball, boundary]
 *   - renderBounceFrame(ctx, cw, ch, state)
 *   - isClickInArena(mNormX, mNormY, arenaBoundsNorm)
 *
 * No CONFIG import — this delegate stays Node-testable in isolation
 * (colors/params are passed via `state`, mirroring coordinates.js's
 * config-injectable convention rather than disc-arena.js's CONFIG import).
 */

import { PhysicsEntity, Boundary } from '../engine/index.js';
import { normToPixel, normSizeToPixel } from './coordinates.js';

/**
 * Build Bouncing's two live entities from a trial's entity_config (the
 * shape produced by bounce.js's generator: { ball: {...}, boundary: {...} }).
 *
 * IMPORTANT (Pitfall B): entity_config.ball.types MUST be 'dynamic' — a
 * 'kinematic' ball never calls PhysicsEntity.gravity(), which would
 * silently make gravity_mult inert. entity_config.ball's restitution/
 * realGravity are already theta-scaled by the generator at construction
 * time (this delegate only reconstructs live entities from that config,
 * mirroring disc-arena.js's buildDiscEntities parity — it does NOT bake
 * any theta multipliers itself).
 *
 * IMPORTANT (Pitfall C): entity_config.boundary.catch_side MUST be null —
 * so all four walls resolve as 'side'/'vert' bounces, never 'catch' (which
 * would freeze the ball dead and truncate bounce count on that wall; only
 * 'side'/'vert' collision_flags are handled by applyReflectionDeg).
 *
 * @param {object} entity_config - { ball: {...PhysicsEntity params, types:'dynamic'},
 *   boundary: {...Boundary params, catch_side: null} }
 * @returns {[PhysicsEntity, Boundary]} [ball, boundary]
 */
export function buildBounceEntities(entity_config) {
  const ball = new PhysicsEntity({ ...entity_config.ball });
  // Explicit mass override (rect/disc parity): the constructor recomputes
  // mass = density*diameter^2, so an explicit entity_config mass (if any)
  // is applied post-construction, mirroring physics-trial's cubeA/cubeB and
  // disc-arena.js's buildDiscEntities mass-override handling.
  if (entity_config.ball.mass != null) ball.mass = entity_config.ball.mass;
  const boundary = new Boundary({ ...entity_config.boundary });
  return [ball, boundary];
}

/**
 * Draw one full Bouncing-arena frame: black background + the ball (drawn
 * via a drawBall-style image render, mirroring disc-arena.js's renderDisc
 * NaN guards and normToPixel usage). No catch zone, no rim.
 *
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} cw - canvas width, pixels
 * @param {number} ch - canvas height, pixels
 * @param {object} state - { showBall: boolean, ballNormX: number, ballNormY: number,
 *   ballDiameter: number, ballImage: CanvasImageSource }
 */
export function renderBounceFrame(ctx, cw, ch, state) {
  const { showBall, ballNormX, ballNormY, ballDiameter, ballImage } = state;

  // Black background
  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, cw, ch);

  if (!showBall) return;
  if (
    ballNormX === null || ballNormX === undefined || isNaN(ballNormX) ||
    ballNormY === null || ballNormY === undefined || isNaN(ballNormY)
  ) {
    return; // occluded — mirrors physics-trial.js drawBall's NaN guard
  }

  const { px, py } = normToPixel(ballNormX, ballNormY, cw, ch);
  const sizePx = normSizeToPixel(ballDiameter, ch);
  const halfPx = sizePx / 2;
  ctx.drawImage(ballImage, px - halfPx, py - halfPx, sizePx, sizePx);
}
