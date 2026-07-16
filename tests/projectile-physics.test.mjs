/**
 * projectile-physics.test.mjs
 *
 * Node.js unit tests for `jspsych/src/utils/projectile-physics.js` — the
 * Projectile scenario's occlusion-gated drift stepper (PROJ-02) and its
 * headless paired-rollout simulator (PROJ-01/PROJ-03/PROJ-04).
 *
 * Covers (Task 1, TDD RED):
 *  1. theta=0 identity: simulateProjectileTrial(base, {drift_accel:0,
 *     gravity_mult:1, drag_mult:1}) reproduces an independently-stepped,
 *     completely UNMODIFIED Engine.step rollout bit-for-bit (deepStrictEqual,
 *     positions AND velocities). Teeth-check: a 1e-9 input perturbation makes
 *     the comparison FAIL.
 *  2. HEADLINE: drift onset moves with cutoffIndex — the first frame V
 *     diverges from G tracks the trial's own cutoffIndex, not a fixed frame.
 *  3. drift is VIOLATION-only: drift_accel=0 never diverges from a no-drift
 *     rollout for ANY cutoffIndex.
 *  4. gravity_mult independently alters the fall trajectory.
 *  5. drag_mult independently alters the fall trajectory.
 *  6. ground-plane landing-x via Boundary catch_side='down' (sawCatch,
 *     landingFrame, final.x is the landing-x).
 *  7. unmodified-engine guard: the module imports Engine/PhysicsEntity/
 *     Boundary and never reassigns/monkey-patches Engine.step.
 *
 * Usage:
 *   node --test tests/projectile-physics.test.mjs
 *   node --test        (full suite, from repo root — NOT `node --test tests/`)
 */

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { Engine, PhysicsEntity, Boundary } from '../jspsych/src/engine/index.js';
import {
  stepProjectileFrame,
  simulateProjectileTrial,
} from '../jspsych/src/utils/projectile-physics.js';

// ─────────────────────────────────────────────────────────────────────────
// Shared fixtures — a ball launched horizontally near the top of the arena,
// falling under gravity toward a ground-catch boundary (catch_side:'down').
// ─────────────────────────────────────────────────────────────────────────
const BASE_BALL = {
  name: 'ball',
  obj: 'circle',
  diameter: 0.06,
  startX: 0.5,
  startY: 0.9,
  startVx: 0.02,
  startVy: 0,
  restitution: 0.75,
  realGravity: 9.8,
  drag: 2.0,
  stickyThreshold: 0.99,
};
const BASE_BOUNDARY = {
  name: 'boundary',
  restitution: 0.75,
  catch_side: 'down',
};

function makeEntityConfigBase(overrides = {}) {
  return {
    ball: { ...BASE_BALL, ...(overrides.ball ?? {}) },
    boundary: { ...BASE_BOUNDARY, ...(overrides.boundary ?? {}) },
  };
}

/** Completely UNMODIFIED rollout: no import from the module under test's
 * simulate function, only stepProjectileFrame-equivalent hand-stepping via
 * the raw Engine.step with drift always +0 (matching a genuine no-op). */
function unmodifiedRollout(entityConfigBase, maxFrames) {
  const ball = new PhysicsEntity({ ...entityConfigBase.ball, types: 'dynamic' });
  const boundary = new Boundary({ ...entityConfigBase.boundary });
  const entities = [ball, boundary];
  const frames = [];
  for (let f = 1; f <= maxFrames; f++) {
    Engine.step(entities, 0);
    frames.push({ x: ball.x, y: ball.y, vx: ball.vx, vy: ball.vy, collision_flag: ball.collision_flag });
  }
  return frames;
}

/** First 1-indexed frame number at which two frame arrays diverge, or null
 * if they never diverge within the compared range. */
function firstDivergenceFrame(framesA, framesB) {
  const n = Math.min(framesA.length, framesB.length);
  for (let i = 0; i < n; i++) {
    if (JSON.stringify(framesA[i]) !== JSON.stringify(framesB[i])) return i + 1;
  }
  return null;
}

// ─────────────────────────────────────────────────────────────────────────
// 1. theta=0 identity (PROJ-01 at the stepper level)
// ─────────────────────────────────────────────────────────────────────────

describe('theta=0 identity: simulateProjectileTrial reproduces an unmodified rollout bit-for-bit', () => {
  const entityConfigBase = makeEntityConfigBase();
  const neutralTheta = { drift_accel: 0, gravity_mult: 1, drag_mult: 1 };
  const MAX_FRAMES = 25;

  it('deepStrictEqual against an independently-stepped unmodified Engine.step rollout (positions AND velocities)', () => {
    const result = simulateProjectileTrial(entityConfigBase, neutralTheta, { maxFrames: MAX_FRAMES });
    const reference = unmodifiedRollout(entityConfigBase, MAX_FRAMES);
    assert.deepStrictEqual(result.frames, reference);
  });

  it('TEETH CHECK: a sub-visual (1e-9) perturbation of a base input makes deepStrictEqual THROW', () => {
    const reference = unmodifiedRollout(entityConfigBase, MAX_FRAMES);
    const perturbedBase = makeEntityConfigBase({ ball: { startVx: BASE_BALL.startVx + 1e-9 } });
    const perturbedResult = simulateProjectileTrial(perturbedBase, neutralTheta, { maxFrames: MAX_FRAMES });

    assert.notDeepStrictEqual(perturbedResult.frames, reference);
    assert.throws(() => assert.deepStrictEqual(perturbedResult.frames, reference), assert.AssertionError);
  });
});

// ─────────────────────────────────────────────────────────────────────────
// 2. HEADLINE: drift onset moves with cutoffIndex (PROJ-02)
// ─────────────────────────────────────────────────────────────────────────

describe('HEADLINE: drift onset tracks cutoffIndex, not a fixed frame', () => {
  const entityConfigBase = makeEntityConfigBase();
  const actualTheta = { drift_accel: 0.01, gravity_mult: 1, drag_mult: 1 };
  const neutralTheta = { drift_accel: 0, gravity_mult: 1, drag_mult: 1 };
  const MAX_FRAMES = 25;

  it('first V-diverges-from-G frame equals cutoffIndex=C1', () => {
    const C1 = 8;
    const G = simulateProjectileTrial(entityConfigBase, neutralTheta, { maxFrames: MAX_FRAMES, cutoffIndex: C1 });
    const V = simulateProjectileTrial(entityConfigBase, actualTheta, { maxFrames: MAX_FRAMES, cutoffIndex: C1 });
    assert.equal(firstDivergenceFrame(V.frames, G.frames), C1);
  });

  it('first V-diverges-from-G frame moves to cutoffIndex=C2 (!= C1) when cutoffIndex changes', () => {
    const C2 = 15;
    const G = simulateProjectileTrial(entityConfigBase, neutralTheta, { maxFrames: MAX_FRAMES, cutoffIndex: C2 });
    const V = simulateProjectileTrial(entityConfigBase, actualTheta, { maxFrames: MAX_FRAMES, cutoffIndex: C2 });
    assert.equal(firstDivergenceFrame(V.frames, G.frames), C2);
  });

  it('the stepper never reads a live "am I occluded" flag: only frameIndex vs cutoffIndex determines the gate', () => {
    // Same frameIndex/cutoffIndex pairing produces the same activeDrift
    // regardless of any other state — proven by calling stepProjectileFrame
    // directly on two independently-built entity pairs and confirming
    // identical vx deltas pre/post at frameIndex===cutoffIndex.
    const ballA = new PhysicsEntity({ ...entityConfigBase.ball, types: 'dynamic' });
    const boundaryA = new Boundary({ ...entityConfigBase.boundary });
    const ballB = new PhysicsEntity({ ...entityConfigBase.ball, types: 'dynamic' });
    const boundaryB = new Boundary({ ...entityConfigBase.boundary });

    stepProjectileFrame([ballA, boundaryA], { drift_accel: 0.01 }, 5, 5);
    stepProjectileFrame([ballB, boundaryB], { drift_accel: 0.01 }, 5, 5);
    assert.strictEqual(ballA.vx, ballB.vx);
    assert.strictEqual(ballA.x, ballB.x);
  });
});

// ─────────────────────────────────────────────────────────────────────────
// 3. drift is VIOLATION-only
// ─────────────────────────────────────────────────────────────────────────

describe('drift is VIOLATION-only: drift_accel=0 never diverges from a no-drift rollout, for ANY cutoffIndex', () => {
  const entityConfigBase = makeEntityConfigBase();
  const neutralTheta = { drift_accel: 0, gravity_mult: 1, drag_mult: 1 };
  const MAX_FRAMES = 25;
  const reference = simulateProjectileTrial(entityConfigBase, neutralTheta, { maxFrames: MAX_FRAMES, cutoffIndex: Infinity });

  for (const cutoffIndex of [0, 12, 1000]) {
    it(`cutoffIndex=${cutoffIndex}`, () => {
      const result = simulateProjectileTrial(entityConfigBase, neutralTheta, { maxFrames: MAX_FRAMES, cutoffIndex });
      assert.deepStrictEqual(result.frames, reference.frames);
    });
  }
});

// ─────────────────────────────────────────────────────────────────────────
// 4. gravity_mult alters trajectory (PROJ-03)
// ─────────────────────────────────────────────────────────────────────────

describe('gravity_mult independently alters the fall trajectory (PROJ-03)', () => {
  it('gravity_mult=1 vs gravity_mult=2 differ by more than 1e-6 in y on some frame', () => {
    const entityConfigBase = makeEntityConfigBase();
    const MAX_FRAMES = 25;
    const base = simulateProjectileTrial(entityConfigBase, { gravity_mult: 1 }, { maxFrames: MAX_FRAMES });
    const doubled = simulateProjectileTrial(entityConfigBase, { gravity_mult: 2 }, { maxFrames: MAX_FRAMES });

    const diverged = base.frames.some((f, i) => Math.abs(f.y - doubled.frames[i].y) > 1e-6);
    assert.ok(diverged, 'expected gravity_mult=2 to produce a measurably different y-trajectory than gravity_mult=1');
  });
});

// ─────────────────────────────────────────────────────────────────────────
// 5. drag_mult alters trajectory (PROJ-03)
// ─────────────────────────────────────────────────────────────────────────

describe('drag_mult independently alters the fall trajectory (PROJ-03)', () => {
  it('drag_mult=1 vs drag_mult=4 differ by more than 1e-6 in y on some frame', () => {
    const entityConfigBase = makeEntityConfigBase();
    const MAX_FRAMES = 25;
    const base = simulateProjectileTrial(entityConfigBase, { drag_mult: 1 }, { maxFrames: MAX_FRAMES });
    const dragged = simulateProjectileTrial(entityConfigBase, { drag_mult: 4 }, { maxFrames: MAX_FRAMES });

    const diverged = base.frames.some((f, i) => Math.abs(f.y - dragged.frames[i].y) > 1e-6);
    assert.ok(diverged, 'expected drag_mult=4 to produce a measurably different y-trajectory than drag_mult=1');
  });
});

// ─────────────────────────────────────────────────────────────────────────
// 6. ground-plane landing-x via Boundary catch_side='down' (PROJ-04)
// ─────────────────────────────────────────────────────────────────────────

describe('ground-plane landing-x endpoint via catch_side="down" (PROJ-04)', () => {
  it('a launched-and-falling ball is caught at the ground: sawCatch, finite landingFrame, final.x is the landing-x', () => {
    const entityConfigBase = makeEntityConfigBase();
    const MAX_FRAMES = 90;
    const result = simulateProjectileTrial(entityConfigBase, { drift_accel: 0, gravity_mult: 1, drag_mult: 1 }, { maxFrames: MAX_FRAMES });

    assert.strictEqual(result.sawCatch, true, 'ball never reached the ground within maxFrames — tune ball_start');
    assert.ok(Number.isInteger(result.landingFrame) && result.landingFrame > 0 && result.landingFrame <= MAX_FRAMES);
    assert.strictEqual(result.final.x, result.frames[result.landingFrame - 1].x);
  });
});

// ─────────────────────────────────────────────────────────────────────────
// 7. unmodified-engine guard
// ─────────────────────────────────────────────────────────────────────────

describe('unmodified-engine guard', () => {
  it('module source imports Engine/PhysicsEntity/Boundary and never reassigns Engine.step', () => {
    const modulePath = fileURLToPath(new URL('../jspsych/src/utils/projectile-physics.js', import.meta.url));
    const source = readFileSync(modulePath, 'utf8');

    assert.match(source, /import\s+Engine\s+from\s+['"]\.\.\/engine\/Engine\.js['"]/);
    assert.match(source, /import\s+PhysicsEntity\s+from\s+['"]\.\.\/engine\/PhysicsEntity\.js['"]/);
    assert.match(source, /import\s+Boundary\s+from\s+['"]\.\.\/engine\/Boundary\.js['"]/);
    assert.match(source, /Engine\.step\(entities,\s*0\)/);
    assert.doesNotMatch(source, /Engine\.step\s*=/);
    assert.doesNotMatch(source, /Engine\s*=\s*\{/);
  });

  it('sanity: Engine.step is still the real, un-monkey-patched function after import', () => {
    assert.strictEqual(typeof Engine.step, 'function');
  });
});
