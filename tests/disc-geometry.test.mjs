/**
 * disc-geometry.test.mjs
 *
 * Node.js unit tests for pure disc-arena geometry primitives: spawn angle
 * computation, circle-exit test, exit angle recovery, and the analytic
 * alpha-Gaussian collision-rate calibration (impact-parameter threshold +
 * Gaussian CDF inversion).
 *
 * Usage:
 *   node --test tests/disc-geometry.test.mjs
 *   node --test tests/       (runs alongside all other test files)
 */

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  spawnAngle,
  checkDiscExit,
  exitAngle,
  criticalAlpha,
  gaussianCdf,
  collisionProb,
  calibrateSigma,
} from '../jspsych/src/utils/disc-geometry.js';

const TOL = 1e-9;

describe('spawnAngle', () => {
  it('produces 12 positions 30 deg (PI/6 rad) apart with zero jitter', () => {
    const numPositions = 12;
    const step = (2 * Math.PI) / numPositions;
    for (let i = 0; i < numPositions; i++) {
      const angle = spawnAngle(i, numPositions, 0);
      assert.ok(
        Math.abs(angle - i * step) < TOL,
        `expected spawnAngle(${i}) ${angle} to equal ${i * step}`
      );
    }
    // Explicitly confirm the step itself is 30 deg in radians.
    assert.ok(Math.abs(step - Math.PI / 6) < TOL);
  });

  it('shifts the base position by exactly jitterRad', () => {
    const jitter = 0.05;
    const base = spawnAngle(3, 12, 0);
    const jittered = spawnAngle(3, 12, jitter);
    assert.ok(
      Math.abs(jittered - base - jitter) < TOL,
      `expected jittered (${jittered}) to equal base (${base}) + jitter (${jitter})`
    );
  });
});

describe('checkDiscExit', () => {
  const cx = 0.5;
  const cy = 0.5;
  const R = 0.4;
  const r = 0.03;

  it('is false for a ball at the centre', () => {
    assert.equal(checkDiscExit(cx, cy, r, cx, cy, R), false);
  });

  it('is true for a ball at radius R - r + eps', () => {
    const dist = R - r + 1e-6;
    const x = cx + dist;
    const y = cy;
    assert.equal(checkDiscExit(x, y, r, cx, cy, R), true);
  });

  it('is true for a ball exactly at R - r (boundary inclusive, >=)', () => {
    const dist = R - r;
    const x = cx + dist;
    const y = cy;
    assert.equal(checkDiscExit(x, y, r, cx, cy, R), true);
  });
});

describe('exitAngle', () => {
  const cx = 0.5;
  const cy = 0.5;

  it('returns 0 for a point on the +x axis', () => {
    assert.ok(Math.abs(exitAngle(cx + 0.3, cy, cx, cy) - 0) < TOL);
  });

  it('returns PI/2 for a point on the +y axis', () => {
    assert.ok(Math.abs(exitAngle(cx, cy + 0.3, cx, cy) - Math.PI / 2) < TOL);
  });

  it('returns +/-PI for a point on the -x axis', () => {
    const angle = exitAngle(cx - 0.3, cy, cx, cy);
    assert.ok(
      Math.abs(Math.abs(angle) - Math.PI) < TOL,
      `expected |${angle}| to equal PI`
    );
  });
});

describe('criticalAlpha', () => {
  it('grows with (rMoving + rCenter)', () => {
    const Rspawn = 0.4;
    const small = criticalAlpha(0.02, 0.02, Rspawn);
    const large = criticalAlpha(0.05, 0.05, Rspawn);
    assert.ok(large > small, `expected large (${large}) > small (${small})`);
  });

  it('shrinks with Rspawn', () => {
    const rMoving = 0.03;
    const rCenter = 0.03;
    const near = criticalAlpha(rMoving, rCenter, 0.3);
    const far = criticalAlpha(rMoving, rCenter, 0.6);
    assert.ok(far < near, `expected far (${far}) < near (${near})`);
  });

  it('matches the asin(impact-parameter-ratio) closed form', () => {
    const rMoving = 0.03;
    const rCenter = 0.04;
    const Rspawn = 0.4;
    const expected = Math.asin((rMoving + rCenter) / Rspawn);
    const actual = criticalAlpha(rMoving, rCenter, Rspawn);
    assert.ok(Math.abs(actual - expected) < TOL);
  });
});

describe('gaussianCdf', () => {
  it('is 0.5 at z=0', () => {
    assert.ok(Math.abs(gaussianCdf(0) - 0.5) < 1e-4);
  });

  it('approaches 1 for large positive z and 0 for large negative z', () => {
    assert.ok(gaussianCdf(6) > 0.9999);
    assert.ok(gaussianCdf(-6) < 0.0001);
  });

  it('is monotonically increasing', () => {
    assert.ok(gaussianCdf(-1) < gaussianCdf(0));
    assert.ok(gaussianCdf(0) < gaussianCdf(1));
  });
});

describe('calibrateSigma round-trips through collisionProb', () => {
  const alphaThreshold = criticalAlpha(0.03, 0.04, 0.4);

  for (const targetRate of [0.3, 0.5, 0.7]) {
    it(`finds sigma whose collisionProb ~= ${targetRate}`, () => {
      const sigma = calibrateSigma(targetRate, alphaThreshold);
      const achievedRate = collisionProb(sigma, alphaThreshold);
      assert.ok(
        Math.abs(achievedRate - targetRate) < 1e-3,
        `expected achievedRate (${achievedRate}) to be within 1e-3 of ${targetRate}`
      );
    });
  }
});
