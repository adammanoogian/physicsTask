/**
 * angular.test.mjs
 *
 * Node.js unit tests for wrap-safe circular-angle math utilities used by
 * the Phase 6 radial disc arena (angular error scoring + bias interpolation).
 *
 * WRAPAROUND TRAP (Research Risk #5): the Phase-5 bias formula
 * PV + bias*(PA-PV) is a LINEAR interpolation that breaks on angles at the
 * +/-180 deg wrap. angleLerp MUST compute the wrapped difference first,
 * then interpolate, then re-wrap — these tests explicitly cover that.
 *
 * Usage:
 *   node --test tests/angular.test.mjs
 *   node --test tests/       (runs alongside all other test files)
 */

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { wrapAngle, angularError, angleLerp } from '../jspsych/src/utils/angular.js';

const TOL = 1e-9;

function deg2rad(deg) {
  return (deg * Math.PI) / 180;
}

describe('wrapAngle', () => {
  it('maps 0 to 0', () => {
    assert.ok(Math.abs(wrapAngle(0) - 0) < TOL);
  });

  it('maps PI to PI (boundary is inclusive on the positive side)', () => {
    assert.ok(Math.abs(wrapAngle(Math.PI) - Math.PI) < TOL);
  });

  it('wraps an angle greater than PI back into (-PI, PI]', () => {
    const wrapped = wrapAngle(deg2rad(190));
    assert.ok(wrapped > -Math.PI && wrapped <= Math.PI);
    assert.ok(Math.abs(wrapped - deg2rad(-170)) < TOL);
  });

  it('wraps a large multi-turn angle back into (-PI, PI]', () => {
    const wrapped = wrapAngle(deg2rad(30) + 4 * 2 * Math.PI);
    assert.ok(Math.abs(wrapped - deg2rad(30)) < TOL);
  });
});

describe('angularError', () => {
  it('returns 0 for identical angles', () => {
    assert.ok(Math.abs(angularError(0, 0) - 0) < TOL);
  });

  it('returns PI for angles exactly opposite', () => {
    assert.ok(Math.abs(angularError(0, Math.PI) - Math.PI) < TOL);
  });

  it('WRAP BOUNDARY: angularError(170deg, -170deg) is 20deg, not 340deg', () => {
    const err = angularError(deg2rad(170), deg2rad(-170));
    assert.ok(
      Math.abs(err - deg2rad(20)) < TOL,
      `expected ~${deg2rad(20)} (20deg), got ${err} (${(err * 180) / Math.PI}deg)`
    );
    assert.ok(err < deg2rad(340), 'error must not be the naive unwrapped 340deg');
  });

  it('is always in [0, PI]', () => {
    const err1 = angularError(deg2rad(10), deg2rad(-175));
    const err2 = angularError(deg2rad(-90), deg2rad(90));
    assert.ok(err1 >= 0 && err1 <= Math.PI + TOL);
    assert.ok(err2 >= 0 && err2 <= Math.PI + TOL);
  });
});

describe('angleLerp', () => {
  it('bias=0 returns wrapAngle(pv)', () => {
    const pv = deg2rad(40);
    const pa = deg2rad(100);
    const result = angleLerp(pv, pa, 0);
    assert.ok(Math.abs(result - wrapAngle(pv)) < TOL);
  });

  it('bias=1 returns wrapAngle(pa)', () => {
    const pv = deg2rad(40);
    const pa = deg2rad(100);
    const result = angleLerp(pv, pa, 1);
    assert.ok(Math.abs(result - wrapAngle(pa)) < TOL);
  });

  it('WRAP BOUNDARY: pv=170deg, pa=-170deg, bias=0.5 crosses the short way (through +/-180), not back through 0', () => {
    const pv = deg2rad(170);
    const pa = deg2rad(-170);
    const result = angleLerp(pv, pa, 0.5);

    // The short way from 170 to -170 passes through 180/-180, landing near
    // +/-PI. It must NOT be near 0 (which is what a naive linear
    // interpolation pv + bias*(pa-pv) would incorrectly produce, since
    // 170 + 0.5*(-170-170) = 170 - 170 = 0).
    const distFromWrapBoundary = angularError(result, Math.PI);
    const distFromZero = angularError(result, 0);

    assert.ok(
      distFromWrapBoundary < deg2rad(1),
      `expected result (${(result * 180) / Math.PI}deg) near +/-180deg, ` +
        `distance from boundary was ${(distFromWrapBoundary * 180) / Math.PI}deg`
    );
    assert.ok(
      distFromZero > deg2rad(170),
      `expected result to NOT be near 0deg (naive-lerp bug), got distance ${(distFromZero * 180) / Math.PI}deg from 0`
    );
  });

  it('result is idempotent under wrapAngle (already in (-PI, PI])', () => {
    const pv = deg2rad(170);
    const pa = deg2rad(-170);
    const result = angleLerp(pv, pa, 0.5);
    assert.ok(Math.abs(result - wrapAngle(result)) < TOL);
    assert.ok(result > -Math.PI && result <= Math.PI);
  });

  it('interpolates smoothly for a non-wrapping case', () => {
    const pv = deg2rad(10);
    const pa = deg2rad(50);
    const result = angleLerp(pv, pa, 0.25);
    assert.ok(Math.abs(result - deg2rad(20)) < TOL);
  });
});
