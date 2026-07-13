/**
 * disc-arena.js
 *
 * Disc-mode sibling module for physics-trial.js (Phase 6, Plan 04). This
 * module is ONLY reached when `trial.arena_mode === 'disc'` — it is the
 * delegate that keeps every rectangular-arena code path in physics-trial.js
 * untouched in its `else` branches (Research Risk #1: rect byte-for-byte
 * diffability).
 *
 * Exports:
 *   - buildDiscEntities(entity_config)  -> [movingBall, centerBall]
 *   - renderDisc(ctx, cw, ch, discParams, state)
 *   - clickToExitAngle(mNormX, mNormY, centerNormX, centerNormY)
 *   - isClickInResponseZone(mNormX, mNormY, centerNormX, centerNormY, minRadiusNorm)
 *
 * No rectangular-arena/catch-zone concepts live here.
 */

import { CONFIG } from '../config.js';
import { normToPixel, normSizeToPixel } from '../utils/coordinates.js';
import { PhysicsEntity } from '../engine/index.js';

/**
 * Build the two disc-mode entities from a trial's entity_config (the shape
 * produced by disc-trial-generator.js: { movingBall: {...}, centerBall: {...} }).
 *
 * NO Boundary entity — arena-exit is an application-level per-frame check
 * (disc-geometry.js:checkDiscExit), outside Engine.step. Do NOT override
 * .mass on either ball: the center ball's mass ratio is derived from its
 * sqrt(k)-scaled diameter via PhysicsEntity's built-in density*diameter^2
 * formula (see disc-trial-generator.js MASS-RATIO TRAP note).
 *
 * @param {object} entity_config - { movingBall: {...PhysicsEntity params}, centerBall: {...} }
 * @returns {[PhysicsEntity, PhysicsEntity]} [movingBall, centerBall]
 */
export function buildDiscEntities(entity_config) {
  const movingBall = new PhysicsEntity(entity_config.movingBall);
  const centerBall = new PhysicsEntity(entity_config.centerBall);
  return [movingBall, centerBall];
}

/**
 * Draw one full disc-arena frame: black background, arena rim (color keyed
 * off state.rimGo), stationary center ball, and the moving ball.
 *
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} cw - canvas width, pixels
 * @param {number} ch - canvas height, pixels
 * @param {object} discParams - { center: {x, y}, arena_radius, moving_ball_diameter, center_ball_diameter }
 *   All spatial values in norm/height units (center is norm-centred, matching
 *   coordinates.js's height-unit convention).
 * @param {object} state - { showBalls: boolean, rimGo: boolean, movingNormX: number, movingNormY: number,
 *   centerNormX?: number, centerNormY?: number }
 *   movingNormX/movingNormY are the moving ball's CURRENT norm position.
 *   centerNormX/centerNormY are the center ball's CURRENT norm position — it
 *   is knocked away by the collision's momentum transfer; when null/NaN the
 *   ball is drawn at discParams.center (its spawn position).
 */
export function renderDisc(ctx, cw, ch, discParams, state) {
  const { center, arena_radius, moving_ball_diameter, center_ball_diameter } = discParams;
  const { showBalls, rimGo, movingNormX, movingNormY, centerNormX, centerNormY } = state;

  // Black background
  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, cw, ch);

  // Arena rim — stroked circle, color keyed off go-cue state. Stroke width
  // matches the moving ball's diameter so the response ring is an easy
  // click target (falls back to rim_line_width if the diameter is absent).
  const { px: rimPx, py: rimPy } = normToPixel(center.x, center.y, cw, ch);
  const rimRadiusPx = normSizeToPixel(arena_radius, ch);
  ctx.beginPath();
  ctx.arc(rimPx, rimPy, rimRadiusPx, 0, Math.PI * 2);
  ctx.strokeStyle = rimGo ? CONFIG.DISC.rim_color_go : CONFIG.DISC.rim_color_wait;
  ctx.lineWidth = moving_ball_diameter
    ? normSizeToPixel(moving_ball_diameter, ch)
    : CONFIG.DISC.rim_line_width;
  ctx.stroke();

  if (showBalls) {
    // Center ball — drawn at its live position once struck (falls back to
    // its spawn position at discParams.center before/without a collision).
    const centerValid =
      centerNormX != null && !isNaN(centerNormX) && centerNormY != null && !isNaN(centerNormY);
    const cbx = centerValid ? centerNormX : center.x;
    const cby = centerValid ? centerNormY : center.y;
    const { px: centerPx, py: centerPy } = normToPixel(cbx, cby, cw, ch);
    const centerRadiusPx = normSizeToPixel(center_ball_diameter / 2, ch);
    ctx.beginPath();
    ctx.arc(centerPx, centerPy, centerRadiusPx, 0, Math.PI * 2);
    ctx.fillStyle = CONFIG.DISC.center_ball_color;
    ctx.fill();

    // Moving ball (skip if coords invalid — mirrors drawBall's NaN guard)
    const movingValid =
      movingNormX !== null && !isNaN(movingNormX) && movingNormY !== null && !isNaN(movingNormY);
    if (movingValid) {
      const { px: movingPx, py: movingPy } = normToPixel(movingNormX, movingNormY, cw, ch);
      const movingRadiusPx = normSizeToPixel(moving_ball_diameter / 2, ch);
      ctx.beginPath();
      ctx.arc(movingPx, movingPy, movingRadiusPx, 0, Math.PI * 2);
      ctx.fillStyle = CONFIG.DISC.moving_ball_color;
      ctx.fill();
    }
  }
}

/**
 * Convert a click position (norm/height units) to a predicted exit angle via
 * atan2, relative to the arena centre.
 *
 * @param {number} mNormX      - click x, norm/height units
 * @param {number} mNormY      - click y, norm/height units
 * @param {number} centerNormX - arena centre x, norm/height units
 * @param {number} centerNormY - arena centre y, norm/height units
 * @returns {number} angle in radians, via atan2 (range (-PI, PI])
 */
export function clickToExitAngle(mNormX, mNormY, centerNormX, centerNormY) {
  return Math.atan2(mNormY - centerNormY, mNormX - centerNormX);
}

/**
 * Soft gate against degenerate near-centre atan2 (RESEARCH decision 4 / open
 * Q2): true when the click is farther than minRadiusNorm from the arena
 * centre.
 *
 * @param {number} mNormX      - click x, norm/height units
 * @param {number} mNormY      - click y, norm/height units
 * @param {number} centerNormX - arena centre x, norm/height units
 * @param {number} centerNormY - arena centre y, norm/height units
 * @param {number} minRadiusNorm - minimum distance from centre required
 * @returns {boolean}
 */
export function isClickInResponseZone(mNormX, mNormY, centerNormX, centerNormY, minRadiusNorm) {
  const dx = mNormX - centerNormX;
  const dy = mNormY - centerNormY;
  const dist = Math.sqrt(dx * dx + dy * dy);
  return dist > minRadiusNorm;
}
