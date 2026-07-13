/**
 * bias-sampler.test.mjs
 *
 * Node.js unit tests for the feedback-bias assignment channels: stratified
 * sampling (sampleFeedbackBias), designed levels (sampleBiasLevels), and the
 * seeded-rng reproducibility contract (makeSeededRng) that lets a fixed
 * CONFIG.FEEDBACK.bias_seed replay the identical assignment for every
 * participant.
 *
 * Usage:
 *   node --test tests/bias-sampler.test.mjs
 */

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  sampleFeedbackBias,
  sampleBiasLevels,
  makeSeededRng,
} from '../jspsych/src/utils/bias-sampler.js';

describe('makeSeededRng', () => {
  it('same seed produces the identical sequence', () => {
    const a = makeSeededRng(12345);
    const b = makeSeededRng(12345);
    for (let i = 0; i < 100; i++) {
      assert.equal(a(), b());
    }
  });

  it('outputs stay in [0, 1)', () => {
    const rng = makeSeededRng(777);
    for (let i = 0; i < 1000; i++) {
      const v = rng();
      assert.ok(v >= 0 && v < 1, `rng output ${v} outside [0, 1)`);
    }
  });
});

describe('sampleFeedbackBias (stratified)', () => {
  it('seeded rng makes the draw fully reproducible', () => {
    const a = sampleFeedbackBias(24, [0, 0.25], makeSeededRng(42));
    const b = sampleFeedbackBias(24, [0, 0.25], makeSeededRng(42));
    assert.deepEqual(a, b);
  });

  it('different seeds give different assignments', () => {
    const a = sampleFeedbackBias(24, [0, 0.25], makeSeededRng(1));
    const b = sampleFeedbackBias(24, [0, 0.25], makeSeededRng(2));
    assert.notDeepEqual(a, b);
  });

  it('covers the range with exactly one draw per stratification bin', () => {
    const n = 10;
    const [lo, hi] = [0, 0.25];
    const draws = sampleFeedbackBias(n, [lo, hi], makeSeededRng(99));
    assert.equal(draws.length, n);
    const binWidth = (hi - lo) / n;
    const binCounts = new Array(n).fill(0);
    for (const d of draws) {
      assert.ok(d >= lo && d < hi + 1e-12, `draw ${d} outside [${lo}, ${hi})`);
      binCounts[Math.min(n - 1, Math.floor((d - lo) / binWidth))] += 1;
    }
    assert.deepEqual(binCounts, new Array(n).fill(1));
  });

  it('rejects invalid nTrials and biasRange (expected error messages)', () => {
    assert.throws(() => sampleFeedbackBias(0, [0, 1]), /positive integer/);
    assert.throws(() => sampleFeedbackBias(5, [1, 0]), /min <= max/);
  });
});

describe('sampleBiasLevels (designed shuffled cycles)', () => {
  it('seeded rng makes the assignment fully reproducible', () => {
    const levels = [0, 0.125, 0.25];
    const a = sampleBiasLevels(12, levels, makeSeededRng(42));
    const b = sampleBiasLevels(12, levels, makeSeededRng(42));
    assert.deepEqual(a, b);
  });

  it('every consecutive cycle contains each level exactly once', () => {
    const levels = [0, 0.125, 0.25];
    const out = sampleBiasLevels(12, levels, makeSeededRng(7));
    assert.equal(out.length, 12);
    for (let start = 0; start < out.length; start += levels.length) {
      const cycle = out.slice(start, start + levels.length).sort((x, y) => x - y);
      assert.deepEqual(cycle, levels);
    }
  });

  it('handles nTrials not divisible by the cycle length (balanced to within one cycle)', () => {
    const levels = [0, 0.25];
    const out = sampleBiasLevels(7, levels, makeSeededRng(3));
    assert.equal(out.length, 7);
    const count0 = out.filter((v) => v === 0).length;
    assert.ok(Math.abs(count0 - (7 - count0)) <= 1, `unbalanced counts: ${count0} vs ${7 - count0}`);
  });

  it('rejects invalid nTrials and empty levels (expected error messages)', () => {
    assert.throws(() => sampleBiasLevels(0, [0.1]), /positive integer/);
    assert.throws(() => sampleBiasLevels(5, []), /non-empty levels/);
  });
});
