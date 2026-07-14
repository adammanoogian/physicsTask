/**
 * staircase.test.mjs
 *
 * Node.js unit tests for the pure 1-up/1-down staircase reducer used by the
 * Phase 7 discrete reference-discrimination response mode. Ported verbatim
 * from the approved prototype `jspsych/disc-staircase-demo.html`
 * (respond() ~lines 244-264, pseEstimate() ~lines 265-270).
 *
 * Covers: non-mutating reducer semantics, reversal/step-halving convergence
 * rule, reversal-based PSE bracket, and the wrap-safe PA-bias index
 * (0 = PV, +1 = PA; including the +/-180deg wrap-boundary case).
 *
 * Usage:
 *   node --test tests/staircase.test.mjs
 */

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  initStaircase,
  stepStaircase,
  pseBracket,
  paBias,
  isConverged,
} from '../jspsych/src/utils/staircase.js';

describe('initStaircase', () => {
  it('returns the documented shape', () => {
    const params = { startOffsetDeg: 15, stepDeg: 10, minStepDeg: 1 };
    const state = initStaircase(params);
    assert.deepEqual(state, {
      offsetDeg: 15,
      stepDeg: 10,
      minStepDeg: 1,
      lastDir: 0,
      reversals: [],
      trial: 0,
    });
  });

  it('does not mutate the input params object', () => {
    const params = { startOffsetDeg: 15, stepDeg: 10, minStepDeg: 1 };
    const snapshot = { ...params };
    initStaircase(params);
    assert.deepEqual(params, snapshot);
  });
});

describe('stepStaircase', () => {
  it('does not mutate the passed-in state; returns a fresh object', () => {
    const state = initStaircase({ startOffsetDeg: 15, stepDeg: 10, minStepDeg: 1 });
    const snapshot = JSON.parse(JSON.stringify(state));
    const next = stepStaircase(state, 'ccw');
    assert.deepEqual(state, snapshot, 'original state must be unchanged');
    assert.notEqual(next, state, 'a fresh object must be returned');
  });

  it("'ccw' increases offsetDeg by stepDeg (no reversal on first response)", () => {
    const state = initStaircase({ startOffsetDeg: 15, stepDeg: 10, minStepDeg: 1 });
    const next = stepStaircase(state, 'ccw');
    assert.equal(next.offsetDeg, 25);
    assert.equal(next.stepDeg, 10);
    assert.equal(next.lastDir, 1);
    assert.deepEqual(next.reversals, []);
    assert.equal(next.trial, 1);
  });

  it("'cw' decreases offsetDeg by stepDeg (no reversal on first response)", () => {
    const state = initStaircase({ startOffsetDeg: 15, stepDeg: 10, minStepDeg: 1 });
    const next = stepStaircase(state, 'cw');
    assert.equal(next.offsetDeg, 5);
    assert.equal(next.stepDeg, 10);
    assert.equal(next.lastDir, -1);
    assert.deepEqual(next.reversals, []);
    assert.equal(next.trial, 1);
  });

  it('a ccw-then-cw sequence triggers exactly one reversal, halves the step, and records the reversal offset', () => {
    let state = initStaircase({ startOffsetDeg: 15, stepDeg: 10, minStepDeg: 1 });
    state = stepStaircase(state, 'ccw'); // 15 -> 25, lastDir=1, no reversal
    const beforeReversal = state.offsetDeg; // 25
    state = stepStaircase(state, 'cw'); // reversal: dir=-1 !== lastDir=1
    assert.deepEqual(state.reversals, [beforeReversal]);
    assert.equal(state.stepDeg, 5); // halved from 10
    assert.equal(state.offsetDeg, beforeReversal - 5); // 20
    assert.equal(state.lastDir, -1);
    assert.equal(state.trial, 2);
  });

  it('step never drops below minStepDeg after repeated reversals', () => {
    let state = initStaircase({ startOffsetDeg: 0, stepDeg: 4, minStepDeg: 1 });
    // Alternate directions every trial to force a reversal every step after the first.
    const sides = ['ccw', 'cw', 'ccw', 'cw', 'ccw', 'cw', 'ccw', 'cw'];
    for (const side of sides) {
      state = stepStaircase(state, side);
      assert.ok(state.stepDeg >= 1, `stepDeg ${state.stepDeg} dropped below minStepDeg`);
    }
    // 4 -> 2 -> 1 -> 1 -> 1 ... (floored)
    assert.equal(state.stepDeg, 1);
  });
});

describe('pseBracket', () => {
  it('returns null for fewer than 2 reversals', () => {
    assert.equal(pseBracket([]), null);
    assert.equal(pseBracket([10]), null);
  });

  it('returns the mean of exactly 2 reversals', () => {
    assert.equal(pseBracket([10, 20]), 15);
  });

  it('returns the mean of the LAST k (default 6) reversals when more are present', () => {
    const reversals = [100, 100, 100, 10, 20, 30, 40, 50]; // last 6: 100,10,20,30,40,50
    const expected = (100 + 10 + 20 + 30 + 40 + 50) / 6;
    assert.equal(pseBracket(reversals), expected);
  });

  it('honors an explicit k argument', () => {
    const reversals = [10, 20, 30, 40];
    assert.equal(pseBracket(reversals, 2), 35); // mean of last 2: 30,40
  });
});

describe('isConverged', () => {
  it('is false before the reversal-count target is reached', () => {
    const state = { ...initStaircase({ startOffsetDeg: 0, stepDeg: 5, minStepDeg: 1 }), reversals: [1, 2, 3] };
    assert.equal(isConverged(state, 8), false);
  });

  it('is true once reversal count reaches the configured target', () => {
    const state = { ...initStaircase({ startOffsetDeg: 0, stepDeg: 5, minStepDeg: 1 }), reversals: [1, 2, 3, 4, 5, 6, 7, 8] };
    assert.equal(isConverged(state, 8), true);
  });
});

describe('paBias', () => {
  it('is 0 when pse === pv (at the displayed stimulus / ground truth)', () => {
    assert.equal(paBias(40, 0, 40), 0);
  });

  it('is +1 when pse === pa (fully at the physics-aligned reference)', () => {
    assert.equal(paBias(0, 0, 40), 1);
  });

  it('is 0.5 at the PV/PA midpoint', () => {
    assert.equal(paBias(20, 0, 40), 0.5);
  });

  it('WRAP CASE: pa=170deg, pv=-170deg (egress +20deg the short way), pse=180deg -> ~0.5', () => {
    const result = paBias(180, 170, -170);
    assert.ok(
      Math.abs(result - 0.5) < 1e-9,
      `expected ~0.5, got ${result}`
    );
  });

  it('returns NaN when pv === pa (degenerate egress)', () => {
    const result = paBias(10, 5, 5);
    assert.ok(Number.isNaN(result));
  });
});
