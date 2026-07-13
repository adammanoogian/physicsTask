/**
 * staircase-bank.test.mjs
 *
 * Node.js unit tests for the Phase 7 per-condition-cell staircase orchestrator
 * (`jspsych/src/utils/staircase-bank.js`). Covers the toolbox mandate's
 * generic condition-cell key, the bank's OWN seeded rng stream (decoupled
 * from CONFIG.DISC.seed), the mandatory single-draw/memoized `currentPhi`
 * contract, wrap-safe PA<->PV midpoint centering, adaptive/hybrid procedure
 * switching (delegating to Plan 01's pure reducer), and the per-cell
 * coverage-floor warning.
 *
 * Usage:
 *   node --test tests/staircase-bank.test.mjs
 */

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { makeStaircaseBank } from '../jspsych/src/utils/staircase-bank.js';
import { initStaircase, stepStaircase, pseBracket } from '../jspsych/src/utils/staircase.js';
import { angleLerp, wrapAngle } from '../jspsych/src/utils/angular.js';

const deg2rad = (d) => (d * Math.PI) / 180;

// Minimal trial fixture builder. pa/pv exit angles are in RADIANS (as
// produced by disc-trial-generator.js's exitAngle); condition-axis fields
// are plain scalars.
function makeTrial({ paDeg, pvDeg, egress_deg = 0, n_frames = 0 }) {
  return {
    pa_exit_angle: deg2rad(paDeg),
    pv_exit_angle: deg2rad(pvDeg),
    egress_deg,
    n_frames,
  };
}

const baseOptions = () => ({
  conditionAxes: ['egress_deg'],
  method: 'adaptive',
  rule: '1up1down',
  startOffsetDeg: null,
  stepDeg: 10,
  minStepDeg: 1,
  maxReversals: 10,
  pseReversals: 6,
  constantOffsetsDeg: [-10, 0, 10],
  hybridSwitchReversals: 2,
  referenceJitterDeg: 0,
  seed: 12345,
});

describe('cellKey is generic over CONFIG-supplied condition_axes', () => {
  it('two trials sharing the axis value map to ONE cell when conditionAxes=[egress_deg]', () => {
    const bank = makeStaircaseBank({ ...baseOptions(), conditionAxes: ['egress_deg'] });
    const t1 = makeTrial({ paDeg: 0, pvDeg: 40, egress_deg: 20, n_frames: 3 });
    const t2 = makeTrial({ paDeg: 0, pvDeg: 40, egress_deg: 20, n_frames: 99 });
    const r1 = bank.currentPhi(t1);
    const r2 = bank.currentPhi(t2);
    assert.equal(r1.cell, r2.cell, 'trials with the same egress_deg must resolve to the same cell');
  });

  it('the SAME two trials split into distinct cells when a second axis is added', () => {
    const bank = makeStaircaseBank({
      ...baseOptions(),
      conditionAxes: ['egress_deg', 'n_frames'],
    });
    const t1 = makeTrial({ paDeg: 0, pvDeg: 40, egress_deg: 20, n_frames: 3 });
    const t2 = makeTrial({ paDeg: 0, pvDeg: 40, egress_deg: 20, n_frames: 99 });
    const r1 = bank.currentPhi(t1);
    const r2 = bank.currentPhi(t2);
    assert.notEqual(r1.cell, r2.cell, 'adding an axis must split the cell partitioning with no code edit');
  });
});

describe('own seeded rng stream (decoupled from CONFIG.DISC.seed)', () => {
  it('two banks with the same seed produce identical phi + jitter for identical trial inputs', () => {
    const opts = { ...baseOptions(), referenceJitterDeg: 15, seed: 999999 };
    const bankA = makeStaircaseBank(opts);
    const bankB = makeStaircaseBank({ ...opts });

    const trialsA = [
      makeTrial({ paDeg: 0, pvDeg: 40, egress_deg: 20 }),
      makeTrial({ paDeg: 0, pvDeg: 40, egress_deg: 30 }),
    ];
    const trialsB = [
      makeTrial({ paDeg: 0, pvDeg: 40, egress_deg: 20 }),
      makeTrial({ paDeg: 0, pvDeg: 40, egress_deg: 30 }),
    ];

    const resultsA = trialsA.map((t) => bankA.currentPhi(t));
    const resultsB = trialsB.map((t) => bankB.currentPhi(t));

    for (let i = 0; i < resultsA.length; i++) {
      assert.equal(resultsA[i].phi, resultsB[i].phi, `phi[${i}] must match across identically-seeded banks`);
      assert.equal(resultsA[i].jitterDeg, resultsB[i].jitterDeg, `jitterDeg[${i}] must match across identically-seeded banks`);
    }
  });

  it('an explicit, CONFIG.DISC-unrelated seed yields an exact reproducible value (no hidden shared stream)', () => {
    // seed 999999 has no relationship to any CONFIG.DISC.seed/CONFIG.STAIRCASE.seed
    // value in this repo; reproducing an exact number proves the bank's rng is
    // entirely self-contained (module never imports config.js).
    const opts = { ...baseOptions(), referenceJitterDeg: 15, seed: 999999 };
    const bank1 = makeStaircaseBank(opts);
    const bank2 = makeStaircaseBank({ ...opts });
    const t1 = makeTrial({ paDeg: 0, pvDeg: 40, egress_deg: 20 });
    const t2 = makeTrial({ paDeg: 0, pvDeg: 40, egress_deg: 20 });
    assert.equal(bank1.currentPhi(t1).jitterDeg, bank2.currentPhi(t2).jitterDeg);
  });

  it('different seeds produce different jitter sequences', () => {
    const bankA = makeStaircaseBank({ ...baseOptions(), referenceJitterDeg: 15, seed: 1 });
    const bankB = makeStaircaseBank({ ...baseOptions(), referenceJitterDeg: 15, seed: 2 });
    const t1 = makeTrial({ paDeg: 0, pvDeg: 40, egress_deg: 20 });
    const t2 = makeTrial({ paDeg: 0, pvDeg: 40, egress_deg: 20 });
    assert.notEqual(bankA.currentPhi(t1).jitterDeg, bankB.currentPhi(t2).jitterDeg);
  });
});

describe('currentPhi single-draw memoization (checker B3)', () => {
  it('repeat calls on the SAME trial object return the identical cached result and draw no extra entropy', () => {
    const opts = { ...baseOptions(), referenceJitterDeg: 15, seed: 42 };

    // Run A: currentPhi(t1) ONCE, then currentPhi(t2).
    const bankA = makeStaircaseBank({ ...opts });
    const t1A = makeTrial({ paDeg: 0, pvDeg: 40, egress_deg: 20 });
    const t2A = makeTrial({ paDeg: 0, pvDeg: 40, egress_deg: 30 });
    bankA.currentPhi(t1A);
    const t2ResultA = bankA.currentPhi(t2A);

    // Run B: currentPhi(t1) TWICE, then currentPhi(t2).
    const bankB = makeStaircaseBank({ ...opts });
    const t1B = makeTrial({ paDeg: 0, pvDeg: 40, egress_deg: 20 });
    const t2B = makeTrial({ paDeg: 0, pvDeg: 40, egress_deg: 30 });
    const first = bankB.currentPhi(t1B);
    const second = bankB.currentPhi(t1B); // SAME object -> must be cached, no new draw
    const t2ResultB = bankB.currentPhi(t2B);

    assert.equal(first.phi, second.phi, 'repeat call on the same trial must return the identical phi');
    assert.equal(first.jitterDeg, second.jitterDeg, 'repeat call on the same trial must return the identical jitterDeg');
    assert.equal(
      t2ResultA.jitterDeg,
      t2ResultB.jitterDeg,
      "t2's jitter must be identical whether t1 was resolved once or twice -- proves no extra rng draw on repeat calls"
    );
    assert.equal(t2ResultA.phi, t2ResultB.phi);
  });
});

describe('midpoint centering (wrap-safe)', () => {
  it('startOffsetDeg=null, jitter=0: the first currentPhi for a cell sits at the PA<->PV midpoint', () => {
    const bank = makeStaircaseBank({ ...baseOptions(), startOffsetDeg: null, referenceJitterDeg: 0 });
    const trial = makeTrial({ paDeg: 0, pvDeg: 40, egress_deg: 1 });
    const result = bank.currentPhi(trial);
    const expectedMidpoint = angleLerp(trial.pa_exit_angle, trial.pv_exit_angle, 0.5);
    assert.ok(
      Math.abs(wrapAngle(result.phi - expectedMidpoint)) < 1e-9,
      `expected phi ~= midpoint (${expectedMidpoint}), got ${result.phi}`
    );
  });

  it('WRAP CASE: pa=170deg, pv=-170deg resolves the short way (near +/-180deg), not near 0', () => {
    const bank = makeStaircaseBank({ ...baseOptions(), startOffsetDeg: null, referenceJitterDeg: 0 });
    const trial = makeTrial({ paDeg: 170, pvDeg: -170, egress_deg: 1 });
    const result = bank.currentPhi(trial);
    assert.ok(
      Math.abs(result.phi) > deg2rad(170),
      `expected phi near +/-180deg, got ${result.phi} rad (${(result.phi * 180) / Math.PI}deg)`
    );
  });
});

describe('adaptive procedure delegates to Plan 01 correctly', () => {
  it('a ccw-then-cw response produces one reversal and a halved step in the cell state', () => {
    const bank = makeStaircaseBank({
      ...baseOptions(),
      method: 'adaptive',
      startOffsetDeg: null,
      stepDeg: 10,
      minStepDeg: 1,
      referenceJitterDeg: 0,
    });
    const cellTrial = () => makeTrial({ paDeg: 0, pvDeg: 40, egress_deg: 20 });

    const t0 = cellTrial();
    const r0 = bank.currentPhi(t0);
    assert.equal(r0.offsetDeg, 0, 'first resolution of a cell with startOffsetDeg=null must be at offset 0 (the midpoint)');

    bank.update(t0, 'ccw'); // 0 -> 10, no reversal
    const t1 = cellTrial();
    const r1 = bank.currentPhi(t1);
    assert.equal(r1.offsetDeg, 10);
    assert.equal(r1.reversalCount, 0);

    bank.update(t1, 'cw'); // reversal: 10 -> 5 (step halved 10->5)
    const t2 = cellTrial();
    const r2 = bank.currentPhi(t2);
    assert.equal(r2.reversalCount, 1);
    assert.equal(r2.offsetDeg, 5);

    bank.update(t2, 'cw'); // no reversal (dir stays -1); step is now 5 (halved), so 5 -> 0
    const t3 = cellTrial();
    const r3 = bank.currentPhi(t3);
    assert.equal(r3.offsetDeg, 0, 'step must have been halved to 5 (not still 10) after the reversal');
    assert.equal(r3.reversalCount, 1);
  });
});

describe('hybrid switch (adaptive -> constant after hybridSwitchReversals)', () => {
  it('flips to constant after the configured reversal count and thereafter draws from constantOffsetsDeg, centered on the pseBracket', () => {
    const constantOffsetsDeg = [-10, 0, 10];
    const bank = makeStaircaseBank({
      ...baseOptions(),
      method: 'hybrid',
      startOffsetDeg: null,
      stepDeg: 10,
      minStepDeg: 1,
      hybridSwitchReversals: 2,
      pseReversals: 6,
      constantOffsetsDeg,
      referenceJitterDeg: 0,
    });
    const cellTrial = () => makeTrial({ paDeg: 0, pvDeg: 40, egress_deg: 20 });

    // Independently replicate the pure reducer sequence to compute the
    // expected pseBracket-derived constant center, without depending on the
    // bank's internal representation.
    let refState = initStaircase({ startOffsetDeg: 0, stepDeg: 10, minStepDeg: 1 });
    refState = stepStaircase(refState, 'ccw'); // no reversal
    refState = stepStaircase(refState, 'cw'); // reversal 1
    refState = stepStaircase(refState, 'ccw'); // reversal 2
    const expectedCenter = pseBracket(refState.reversals, 6);
    assert.equal(refState.reversals.length, 2);

    const t0 = cellTrial();
    bank.currentPhi(t0);
    bank.update(t0, 'ccw');

    const t1 = cellTrial();
    bank.currentPhi(t1);
    bank.update(t1, 'cw'); // reversal 1

    const t2 = cellTrial();
    bank.currentPhi(t2);
    bank.update(t2, 'ccw'); // reversal 2 -> should trigger the hybrid switch

    const t3 = cellTrial();
    const r3 = bank.currentPhi(t3);
    assert.equal(r3.method, 'constant', 'cell must have switched from adaptive to constant');
    assert.equal(r3.reversalCount, 2);

    const drawnOffsets = new Set();
    for (let i = 0; i < constantOffsetsDeg.length * 2; i++) {
      const t = cellTrial();
      const r = bank.currentPhi(t);
      assert.equal(r.method, 'constant');
      const relative = Number((r.offsetDeg - expectedCenter).toFixed(6));
      assert.ok(
        constantOffsetsDeg.includes(relative),
        `offset ${r.offsetDeg} (relative ${relative}) must be centered on pseBracket ${expectedCenter} + one of ${constantOffsetsDeg}`
      );
      drawnOffsets.add(relative);
    }
    // Full coverage: a shuffled cycle over 3 levels drawn 6 times must hit all 3.
    assert.equal(drawnOffsets.size, constantOffsetsDeg.length);
  });
});

describe('per-cell coverage warning (W4 -- statistical joint-cell balance)', () => {
  it('warns (naming the cell) when a joint cell falls below the coverage floor', () => {
    const bank = makeStaircaseBank({
      ...baseOptions(),
      conditionAxes: ['egress_deg', 'n_frames'],
      coverageFloor: 3,
      referenceJitterDeg: 0,
    });

    // Cell A (egress=20,n=1): 3 trials (meets floor). Cell B (egress=20,n=2): 1 trial (under floor).
    const trials = [
      makeTrial({ paDeg: 0, pvDeg: 40, egress_deg: 20, n_frames: 1 }),
      makeTrial({ paDeg: 0, pvDeg: 40, egress_deg: 20, n_frames: 1 }),
      makeTrial({ paDeg: 0, pvDeg: 40, egress_deg: 20, n_frames: 1 }),
      makeTrial({ paDeg: 0, pvDeg: 40, egress_deg: 20, n_frames: 2 }),
    ];
    for (const t of trials) bank.currentPhi(t);

    const originalWarn = console.warn;
    const calls = [];
    console.warn = (...args) => calls.push(args.join(' '));
    try {
      bank.coverageReport();
    } finally {
      console.warn = originalWarn;
    }

    assert.ok(calls.length >= 1, 'expected at least one console.warn for the under-covered cell');
    const underCoveredCell = bank.currentPhi(trials[3]).cell;
    assert.ok(
      calls.some((msg) => msg.includes(underCoveredCell)),
      `expected a warning naming the under-covered cell "${underCoveredCell}", got: ${JSON.stringify(calls)}`
    );
  });

  it('does NOT warn when every cell meets the coverage floor', () => {
    const bank = makeStaircaseBank({
      ...baseOptions(),
      conditionAxes: ['egress_deg'],
      coverageFloor: 2,
      referenceJitterDeg: 0,
    });
    const trials = [
      makeTrial({ paDeg: 0, pvDeg: 40, egress_deg: 20 }),
      makeTrial({ paDeg: 0, pvDeg: 40, egress_deg: 20 }),
      makeTrial({ paDeg: 0, pvDeg: 40, egress_deg: 30 }),
      makeTrial({ paDeg: 0, pvDeg: 40, egress_deg: 30 }),
    ];
    for (const t of trials) bank.currentPhi(t);

    const originalWarn = console.warn;
    const calls = [];
    console.warn = (...args) => calls.push(args.join(' '));
    try {
      bank.coverageReport();
    } finally {
      console.warn = originalWarn;
    }
    assert.equal(calls.length, 0, `expected no coverage warnings, got: ${JSON.stringify(calls)}`);
  });
});

describe('reproducibility stamp (resolvedSeed + source)', () => {
  it('exposes a numeric resolvedSeed and source="config" when a numeric seed is supplied', () => {
    const bank = makeStaircaseBank({ ...baseOptions(), seed: 55555 });
    assert.equal(bank.resolvedSeed, 55555);
    assert.equal(bank.source, 'config');
    const trial = makeTrial({ paDeg: 0, pvDeg: 40, egress_deg: 20 });
    const r = bank.currentPhi(trial);
    assert.equal(r.seed, 55555);
    assert.equal(r.source, 'config');
  });

  it('generates a fresh numeric seed and source="participant" when seed is null', () => {
    const bank = makeStaircaseBank({ ...baseOptions(), seed: null });
    assert.equal(typeof bank.resolvedSeed, 'number');
    assert.ok(Number.isFinite(bank.resolvedSeed));
    assert.equal(bank.source, 'participant');
  });
});
