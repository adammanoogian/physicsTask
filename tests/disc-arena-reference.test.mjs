/**
 * disc-arena-reference.test.mjs
 *
 * Node.js unit tests for the Phase 7 discrimination reference-tick geometry
 * helper (referenceTickEndpoints). Canvas 2D isn't available in plain Node,
 * so renderReferenceTick's drawing side-effects are not directly tested here
 * — the pure endpoint math it consumes is fully covered instead.
 *
 * Critical (checker B1): the endpoints must be built in NORM (y-up) space
 * first, mirroring physics-trial.js's rimX/rimY convention, then converted
 * with ONE normToPixel call each. A phi=0 cross-check pins the ABSOLUTE
 * orientation to the codebase convention (catches a sin-sign/y-down error
 * that self-consistent radius/offset checks alone would miss).
 *
 * Usage:
 *   node --test tests/disc-arena-reference.test.mjs
 */

import { describe, it, before } from 'node:test';
import assert from 'node:assert/strict';

import { normToPixel } from '../jspsych/src/utils/coordinates.js';

// disc-arena.js imports config.js, which reads window.innerWidth/innerHeight
// at import time (CANVAS_WIDTH/HEIGHT) — a minimal window stub is installed
// on globalThis before the dynamic import, mirroring the same pattern used
// in tests/config-staircase.test.mjs.
let referenceTickEndpoints;

before(async () => {
  if (typeof globalThis.window === 'undefined') {
    globalThis.window = { innerWidth: 1920, innerHeight: 1080 };
  }
  ({ referenceTickEndpoints } = await import('../jspsych/src/plugins/disc-arena.js'));
});

const TOL = 1e-9;

const DISC_PARAMS = {
  center: { x: 0.02, y: -0.01 }, // off-origin on purpose, to catch offset bugs
  arena_radius: 0.4,
  moving_ball_diameter: 0.06,
  center_ball_diameter: 0.08,
};

const CW = 1920;
const CH = 1080;
const TICK_LEN = 0.08;

function dist(a, b) {
  return Math.hypot(a.px - b.px, a.py - b.py);
}

describe('referenceTickEndpoints', () => {
  it('outer point lies on the rim (distance from center pixel ~= rimR)', () => {
    const { px: centerPx, py: centerPy } = normToPixel(DISC_PARAMS.center.x, DISC_PARAMS.center.y, CW, CH);
    const rimRadiusPx = DISC_PARAMS.arena_radius * CH; // normSizeToPixel is a straight scale by ch

    for (const phi of [0, Math.PI / 6, Math.PI / 2, Math.PI, -Math.PI / 3, 2.5]) {
      const { outer } = referenceTickEndpoints(DISC_PARAMS, phi, TICK_LEN, CW, CH);
      const outerDist = dist(outer, { px: centerPx, py: centerPy });
      assert.ok(
        Math.abs(outerDist - rimRadiusPx) < 1e-6,
        `phi=${phi}: expected outer dist (${outerDist}) ~= rim radius (${rimRadiusPx})`
      );
    }
  });

  it('inner point is closer to center by exactly tickPx (juts INWARD)', () => {
    const { px: centerPx, py: centerPy } = normToPixel(DISC_PARAMS.center.x, DISC_PARAMS.center.y, CW, CH);
    const tickPx = TICK_LEN * CH;

    for (const phi of [0, Math.PI / 6, Math.PI / 2, Math.PI, -Math.PI / 3, 2.5]) {
      const { outer, inner } = referenceTickEndpoints(DISC_PARAMS, phi, TICK_LEN, CW, CH);
      const outerDist = dist(outer, { px: centerPx, py: centerPy });
      const innerDist = dist(inner, { px: centerPx, py: centerPy });
      assert.ok(
        Math.abs((outerDist - innerDist) - tickPx) < 1e-6,
        `phi=${phi}: expected outer-inner distance delta (${outerDist - innerDist}) ~= tickPx (${tickPx})`
      );
      assert.ok(innerDist < outerDist, `phi=${phi}: inner point must be closer to center than outer`);
    }
  });

  it('the tick is short and radial: segment length ~= tickPx, NOT ~= 2*rimR (not a chord/diameter)', () => {
    const rimRadiusPx = DISC_PARAMS.arena_radius * CH;
    const tickPx = TICK_LEN * CH;

    for (const phi of [0, Math.PI / 4, Math.PI / 2, 3]) {
      const { outer, inner } = referenceTickEndpoints(DISC_PARAMS, phi, TICK_LEN, CW, CH);
      const segLen = dist(outer, inner);
      assert.ok(
        Math.abs(segLen - tickPx) < 1e-6,
        `phi=${phi}: expected segment length (${segLen}) ~= tickPx (${tickPx})`
      );
      assert.ok(
        Math.abs(segLen - 2 * rimRadiusPx) > 1e-3,
        `phi=${phi}: segment length (${segLen}) must NOT approximate a chord/diameter (${2 * rimRadiusPx})`
      );
    }
  });

  it('endpoints share the same angle from center (collinear through center along phi)', () => {
    const { px: centerPx, py: centerPy } = normToPixel(DISC_PARAMS.center.x, DISC_PARAMS.center.y, CW, CH);

    // NOTE: atan2 has a branch-cut discontinuity exactly at phi=PI (the
    // negative x-axis), where the y-component of the offset vector is ~1e-16
    // (numerically zero) and its SIGN can flip from floating-point rounding
    // between the outer/inner computations — flipping atan2 between +PI and
    // -PI even though the vectors are still collinear. Use a cross/dot-
    // product collinearity test instead of atan2 so this holds robustly
    // at every phi, including exact multiples of PI.
    for (const phi of [0, Math.PI / 6, Math.PI / 2, Math.PI, -Math.PI / 3, 2.5]) {
      const { outer, inner } = referenceTickEndpoints(DISC_PARAMS, phi, TICK_LEN, CW, CH);
      const outerVec = { x: outer.px - centerPx, y: outer.py - centerPy };
      const innerVec = { x: inner.px - centerPx, y: inner.py - centerPy };
      const cross = outerVec.x * innerVec.y - outerVec.y * innerVec.x;
      const dot = outerVec.x * innerVec.x + outerVec.y * innerVec.y;
      const mags = Math.hypot(outerVec.x, outerVec.y) * Math.hypot(innerVec.x, innerVec.y);
      assert.ok(
        Math.abs(cross) < 1e-6 * mags + 1e-9,
        `phi=${phi}: outer/inner offset vectors are not collinear (cross=${cross})`
      );
      assert.ok(dot > 0, `phi=${phi}: outer/inner offset vectors must point the SAME direction from center (dot=${dot})`);
    }
  });

  it('CROSS-CHECK (checker B1): phi=0 outer endpoint equals normToPixel(center.x + arena_radius, center.y)', () => {
    const { outer } = referenceTickEndpoints(DISC_PARAMS, 0, TICK_LEN, CW, CH);
    const expected = normToPixel(
      DISC_PARAMS.center.x + DISC_PARAMS.arena_radius,
      DISC_PARAMS.center.y,
      CW,
      CH
    );
    assert.ok(Math.abs(outer.px - expected.px) < TOL, `outer.px (${outer.px}) != expected (${expected.px})`);
    assert.ok(Math.abs(outer.py - expected.py) < TOL, `outer.py (${outer.py}) != expected (${expected.py})`);
  });

  it('phi=+90deg lands ABOVE center in pixels (smaller py) — proves the y-up-then-flip path, not a mirrored y-down path', () => {
    const { px: centerPx, py: centerPy } = normToPixel(DISC_PARAMS.center.x, DISC_PARAMS.center.y, CW, CH);
    const { outer } = referenceTickEndpoints(DISC_PARAMS, Math.PI / 2, TICK_LEN, CW, CH);
    assert.ok(
      outer.py < centerPy,
      `phi=+90deg (norm y+up) must map to a SMALLER py (above center) than centerPy; got outer.py=${outer.py}, centerPy=${centerPy}`
    );
    assert.ok(Math.abs(outer.px - centerPx) < 1e-6, 'phi=+90deg outer.px must equal center.px (no horizontal offset)');
  });
});
