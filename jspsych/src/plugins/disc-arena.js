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
 * (disc-geometry.js:checkDiscExit), outside Engine.step. Mass defaults to
 * PhysicsEntity's density*diameter^2 (the center ball's mass ratio derives
 * from its sqrt(k)-scaled diameter — disc-trial-generator.js MASS-RATIO
 * TRAP note); an explicit entity_config `mass` (the mass_levels condition,
 * decoupled from size) is applied as a post-construction override.
 *
 * @param {object} entity_config - { movingBall: {...PhysicsEntity params}, centerBall: {...},
 *   distractors?: [...PhysicsEntity params] }
 * @returns {PhysicsEntity[]} [movingBall, centerBall, ...distractors]
 */
export function buildDiscEntities(entity_config) {
  const movingBall = new PhysicsEntity(entity_config.movingBall);
  const centerBall = new PhysicsEntity(entity_config.centerBall);
  // Explicit mass overrides (mass_levels condition, decoupled from size):
  // the constructor recomputes mass = density*diameter^2, so overrides are
  // applied post-construction — mirrors rect physics-trial's cubeA/cubeB
  // mass handling and simulateDiscTrial (keep the three in sync).
  if (entity_config.movingBall.mass != null) movingBall.mass = entity_config.movingBall.mass;
  if (entity_config.centerBall.mass != null) centerBall.mass = entity_config.centerBall.mass;
  const entities = [movingBall, centerBall];
  if (Array.isArray(entity_config.distractors)) {
    for (const dc of entity_config.distractors) {
      entities.push(new PhysicsEntity(dc));
    }
  }
  return entities;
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
 *   centerNormX?: number, centerNormY?: number, distractors?: Array<{x, y, diameter}> }
 *   movingNormX/movingNormY are the moving ball's CURRENT norm position.
 *   centerNormX/centerNormY are the center ball's CURRENT norm position — it
 *   is knocked away by the collision's momentum transfer; when null/NaN the
 *   ball is drawn at discParams.center (its spawn position).
 *   distractors are CURRENT norm positions of the grey task-irrelevant balls;
 *   they occlude together with the task balls (drawn only when showBalls).
 */
export function renderDisc(ctx, cw, ch, discParams, state) {
  const { center, arena_radius, moving_ball_diameter, center_ball_diameter } = discParams;
  const { showBalls, rimGo, movingNormX, movingNormY, centerNormX, centerNormY, distractors } = state;

  // Black background
  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, cw, ch);

  // Arena rim — stroked circle, color keyed off go-cue state. Stroke width is
  // the static CONFIG.DISC.rim_line_width (clicks are accepted anywhere
  // outside min_click_radius, so the ring is an indicator, not a hit target).
  const { px: rimPx, py: rimPy } = normToPixel(center.x, center.y, cw, ch);
  const rimRadiusPx = normSizeToPixel(arena_radius, ch);
  ctx.beginPath();
  ctx.arc(rimPx, rimPy, rimRadiusPx, 0, Math.PI * 2);
  ctx.strokeStyle = rimGo ? CONFIG.DISC.rim_color_go : CONFIG.DISC.rim_color_wait;
  ctx.lineWidth = CONFIG.DISC.rim_line_width;
  ctx.stroke();

  if (showBalls) {
    // Distractors first (behind the task balls), grey circles.
    if (Array.isArray(distractors)) {
      for (const d of distractors) {
        if (d.x == null || isNaN(d.x) || d.y == null || isNaN(d.y)) continue;
        const { px, py } = normToPixel(d.x, d.y, cw, ch);
        const rPx = normSizeToPixel(d.diameter / 2, ch);
        ctx.beginPath();
        ctx.arc(px, py, rPx, 0, Math.PI * 2);
        ctx.fillStyle = CONFIG.MULTI_OBJECT.distractor_color;
        ctx.fill();
      }
    }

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
 * Compute the two pixel-space endpoints of a short inward radial reference
 * tick at angle phi (Phase 7 discrimination response mode). ALL geometry is
 * built in NORM (y-up) space FIRST — mirroring physics-trial.js's
 * rimX/rimY convention (`nx = center.x + r*cos(phi)`, `ny = center.y +
 * r*sin(phi)`) — and each endpoint is converted with exactly ONE
 * normToPixel call (checker B1). This is required so phi agrees with
 * pv_exit_angle/pa_exit_angle/exitAngle/spawnAngle: computing pixel-space
 * `cy + r*sin(phi)` directly would be vertically mirrored by normToPixel's
 * y-flip convention (`py = (0.5 - normY) * canvasHeight`) relative to every
 * other angle in the system.
 *
 * @param {object} discParams - { center: {x, y}, arena_radius, ... } (norm/height units)
 * @param {number} phi - marker angle in radians
 * @param {number} tickLen - tick length, norm/height units (inward from the rim)
 * @param {number} cw - canvas width, pixels
 * @param {number} ch - canvas height, pixels
 * @returns {{ outer: {px: number, py: number}, inner: {px: number, py: number} }}
 */
export function referenceTickEndpoints(discParams, phi, tickLen, cw, ch) {
  const { center, arena_radius } = discParams;
  const cosPhi = Math.cos(phi);
  const sinPhi = Math.sin(phi);
  const outerNorm = {
    x: center.x + arena_radius * cosPhi,
    y: center.y + arena_radius * sinPhi,
  };
  const innerNorm = {
    x: center.x + (arena_radius - tickLen) * cosPhi,
    y: center.y + (arena_radius - tickLen) * sinPhi,
  };
  const outer = normToPixel(outerNorm.x, outerNorm.y, cw, ch);
  const inner = normToPixel(innerNorm.x, innerNorm.y, cw, ch);
  return { outer, inner };
}

/**
 * Draw a SHORT inward radial reference tick at angle phi (Phase 7
 * discrimination response mode) — a spot on the circumference, never a
 * full chord/diameter across the arena and never a thick arc riding the
 * rim. Port of disc-staircase-demo.html's drawRimBar(), re-expressed in
 * norm-unit-then-normToPixel code (checker B1 — see referenceTickEndpoints).
 *
 * Additive-only: this is a NEW export, not called by renderDisc or any
 * existing estimation-mode path.
 *
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} cw - canvas width, pixels
 * @param {number} ch - canvas height, pixels
 * @param {object} discParams - { center: {x, y}, arena_radius, ... } (norm/height units)
 * @param {number} phi - marker angle in radians
 * @param {number} tickLen - tick length, norm/height units
 * @param {string} color - stroke color
 */
export function renderReferenceTick(ctx, cw, ch, discParams, phi, tickLen, color) {
  if (phi == null || isNaN(phi)) return;
  const { outer, inner } = referenceTickEndpoints(discParams, phi, tickLen, cw, ch);
  ctx.beginPath();
  ctx.moveTo(outer.px, outer.py);
  ctx.lineTo(inner.px, inner.py);
  ctx.strokeStyle = color;
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.stroke();
  ctx.lineCap = 'butt';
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
 * Response-zone gate for rim clicks.
 *
 * Base behaviour (RESEARCH decision 4 / open Q2): a soft gate against
 * degenerate near-centre atan2 — true when the click is farther than
 * minRadiusNorm from the arena centre, ANYWHERE on screen.
 *
 * Rim-band mode (CONFIG.DISC.rim_click_tolerance): when both
 * arenaRadiusNorm and rimToleranceFrac are provided, the click must
 * additionally land within +/- rimToleranceFrac * arenaRadiusNorm of the rim
 * itself — enforcing Long's click-ON-the-rim response instead of projecting
 * arbitrary screen clicks onto the rim. Passing null for either keeps the
 * legacy anywhere-beyond-min-radius behaviour (backward compatible).
 *
 * @param {number} mNormX      - click x, norm/height units
 * @param {number} mNormY      - click y, norm/height units
 * @param {number} centerNormX - arena centre x, norm/height units
 * @param {number} centerNormY - arena centre y, norm/height units
 * @param {number} minRadiusNorm - minimum distance from centre required
 * @param {number|null} [arenaRadiusNorm=null] - arena radius, norm/height units
 * @param {number|null} [rimToleranceFrac=null] - accepted band half-width as a
 *   fraction of arenaRadiusNorm (e.g. 0.25 accepts 0.75R..1.25R)
 * @returns {boolean}
 */
export function isClickInResponseZone(
  mNormX, mNormY, centerNormX, centerNormY, minRadiusNorm,
  arenaRadiusNorm = null, rimToleranceFrac = null
) {
  const dx = mNormX - centerNormX;
  const dy = mNormY - centerNormY;
  const dist = Math.sqrt(dx * dx + dy * dy);
  if (dist <= minRadiusNorm) return false;
  if (arenaRadiusNorm != null && rimToleranceFrac != null) {
    return Math.abs(dist - arenaRadiusNorm) <= rimToleranceFrac * arenaRadiusNorm;
  }
  return true;
}
