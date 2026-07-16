/**
 * bounce-scenario.test.mjs
 *
 * Phase 9 (Bouncing) TDD lock for jspsych/src/scenarios/bounce.js:
 *   - generate() is deterministic (same seed -> identical trials) and
 *     seed-sensitive (seed+1 differs) — Pitfall 4, decoupled rng streams.
 *   - the `bounce` registry descriptor shape (arena/delegate/thetaKeys/
 *     neutralTheta/reject_wall_bounces) and its registry.js wiring.
 *   - BNCE-05: num_bounces (0/1/2) is a CONTROLLED difficulty level via
 *     reject-and-resample, occluded_distance is a path-length integral, and
 *     every trial row carries integer occlusion_onset_frame/end_frame with
 *     0 < onset < end (the generator<->plugin occlusion contract).
 *   - no trial ever produces a 'catch' collision_flag.
 *
 * BNCE-01 headline (Task 3, appended below): theta=0 reproduces an
 * unmodified rollout bit-for-bit (deepStrictEqual, never a tolerance).
 *
 * Usage:
 *   node --test tests/bounce-scenario.test.mjs
 */

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { bounce, generate } from '../jspsych/src/scenarios/bounce.js';
import { getScenario, SCENARIO_IDS } from '../jspsych/src/scenarios/registry.js';
import { simulateBounceTrial, applyReflectionDeg } from '../jspsych/src/utils/bounce-physics.js';
import { Engine, PhysicsEntity, Boundary } from '../jspsych/src/engine/index.js';

const SEED = 424242;
const BOUNCE_CONFIG = {
  restitution_mult_levels: [1],
  reflection_deg_levels: [0],
  gravity_mult_levels: [1],
  bounce_count_levels: [0, 1, 2],
  base_restitution: 0.75,
  base_gravity: 9.8,
  base_boundary_restitution: 0.75,
  ball_diameter: 0.08,
  ball_start: { x: 0.5, y: 0.5, vx: 0.03, vy: 0.02 },
  occlusion_onset_frames: 20,
  max_frames: 90,
};
const NUM_TRIALS = 12;

// ─────────────────────────────────────────────────────────────────────────
// Determinism / seed-sensitivity (Pitfall 4)
// ─────────────────────────────────────────────────────────────────────────

describe('bounce.generate: determinism and seed-sensitivity', () => {
  it('same seed -> identical trials (deepStrictEqual)', () => {
    const runA = generate(NUM_TRIALS, SEED, BOUNCE_CONFIG);
    const runB = generate(NUM_TRIALS, SEED, BOUNCE_CONFIG);
    assert.deepStrictEqual(runB, runA);
  });

  it('seed+1 produces different output from seed', () => {
    const runSeed = generate(NUM_TRIALS, SEED, BOUNCE_CONFIG);
    const runSeedPlus1 = generate(NUM_TRIALS, SEED + 1, BOUNCE_CONFIG);
    assert.notDeepEqual(runSeedPlus1, runSeed);
  });
});

// ─────────────────────────────────────────────────────────────────────────
// Registry descriptor shape
// ─────────────────────────────────────────────────────────────────────────

describe('bounce registry descriptor shape', () => {
  it("arena === 'rect'", () => {
    assert.equal(bounce.arena, 'rect');
  });

  it('delegate is a non-null object with the three arena-delegate functions', () => {
    assert.notEqual(bounce.delegate, null);
    assert.equal(typeof bounce.delegate.buildBounceEntities, 'function');
    assert.equal(typeof bounce.delegate.renderBounceFrame, 'function');
    assert.equal(typeof bounce.delegate.isClickInArena, 'function');
  });

  it('reject_wall_bounces === false (Bouncing\'s whole premise is wall bounces)', () => {
    assert.equal(bounce.reject_wall_bounces, false);
  });

  it("thetaKeys === ['restitution_mult', 'reflection_deg', 'gravity_mult']", () => {
    assert.deepEqual(bounce.thetaKeys, ['restitution_mult', 'reflection_deg', 'gravity_mult']);
  });

  it('neutralTheta === { restitution_mult: 1, reflection_deg: 0, gravity_mult: 1 }', () => {
    assert.deepEqual(bounce.neutralTheta, { restitution_mult: 1, reflection_deg: 0, gravity_mult: 1 });
  });

  it('generate is a function', () => {
    assert.equal(typeof bounce.generate, 'function');
  });
});

describe('registry wiring: getScenario("bounce")', () => {
  it('returns the bounce descriptor', () => {
    assert.equal(getScenario('bounce'), bounce);
  });

  it("SCENARIO_IDS.BOUNCE === 'bounce'", () => {
    assert.equal(SCENARIO_IDS.BOUNCE, 'bounce');
  });
});

// ─────────────────────────────────────────────────────────────────────────
// BNCE-05: controlled bounce-count difficulty + occluded_distance + the
// occlusion frame-index contract
// ─────────────────────────────────────────────────────────────────────────

describe('bounce.generate: BNCE-05 controlled bounce-count difficulty + occluded_distance', () => {
  const trials = generate(NUM_TRIALS, SEED, BOUNCE_CONFIG);

  it(`generates ${NUM_TRIALS} trials`, () => {
    assert.equal(trials.length, NUM_TRIALS);
  });

  it('every trial num_bounces is in {0,1,2} and matches its own bounce_count_target', () => {
    for (const trial of trials) {
      assert.ok([0, 1, 2].includes(trial.num_bounces));
      assert.equal(trial.num_bounces, trial.bounce_count_target);
    }
  });

  it('every trial occluded_distance is a finite number >= 0', () => {
    for (const trial of trials) {
      assert.equal(typeof trial.occluded_distance, 'number');
      assert.ok(Number.isFinite(trial.occluded_distance));
      assert.ok(trial.occluded_distance >= 0);
    }
  });

  it('every trial carries integer occlusion_onset_frame and end_frame with 0 < onset < end', () => {
    for (const trial of trials) {
      assert.ok(Number.isInteger(trial.occlusion_onset_frame));
      assert.ok(Number.isInteger(trial.end_frame));
      assert.ok(trial.occlusion_onset_frame > 0);
      assert.ok(trial.occlusion_onset_frame < trial.end_frame);
    }
  });

  it('entity_config.boundary.catch_side is always null (structural guard)', () => {
    for (const trial of trials) {
      assert.equal(trial.entity_config.boundary.catch_side, null);
    }
  });

  it('re-simulating G and V from the stored entity_config never produces sawCatch', () => {
    const neutralTheta = { restitution_mult: 1, gravity_mult: 1, reflection_deg: 0 };
    for (const trial of trials) {
      const actualTheta = {
        restitution_mult: trial.restitution_mult,
        gravity_mult: trial.gravity_mult,
        reflection_deg: trial.reflection_deg,
      };
      const G = simulateBounceTrial(trial.entity_config, neutralTheta, { maxFrames: trial.end_frame });
      const V = simulateBounceTrial(trial.entity_config, actualTheta, { maxFrames: trial.end_frame });
      assert.equal(G.sawCatch, false);
      assert.equal(V.sawCatch, false);
    }
  });

  it('every trial carries pv_endpoint (V.final, displayed) and pa_endpoint (G.final, ground truth)', () => {
    for (const trial of trials) {
      assert.equal(typeof trial.pv_endpoint.x, 'number');
      assert.equal(typeof trial.pv_endpoint.y, 'number');
      assert.equal(typeof trial.pa_endpoint.x, 'number');
      assert.equal(typeof trial.pa_endpoint.y, 'number');
    }
  });
});

// ─────────────────────────────────────────────────────────────────────────
// BNCE-01 headline (Task 3): theta=0 reproduces an unmodified rollout
// bit-for-bit (deepStrictEqual, never a tolerance).
// ─────────────────────────────────────────────────────────────────────────

describe('BNCE-01 headline: theta=0 reproduces an unmodified rollout bit-for-bit', () => {
  const entityConfigBase = {
    ball: {
      name: 'ball',
      diameter: 0.08,
      startX: 0.5,
      startY: 0.5,
      startVx: 0.03,
      startVy: 0.02,
      types: 'dynamic',
      restitution: 0.75,
      realGravity: 9.8,
    },
    boundary: {
      name: 'boundary',
      restitution: 0.75,
      catch_side: null,
    },
  };
  const neutralTheta = { restitution_mult: 1, gravity_mult: 1, reflection_deg: 0 };
  const MAX_FRAMES = 90;

  // Independently-constructed "entirely unmodified" rollout: steps the
  // completely unmodified Engine.step + applyReflectionDeg(ball, 0) — NOT a
  // call through simulateBounceTrial — with the SAME base restitution/
  // gravity entities.
  function unmodifiedRollout() {
    const ball = new PhysicsEntity({ ...entityConfigBase.ball });
    const boundary = new Boundary({ ...entityConfigBase.boundary });
    const entities = [ball, boundary];
    const frames = [];
    for (let f = 1; f <= MAX_FRAMES; f++) {
      Engine.step(entities, 0);
      applyReflectionDeg(ball, 0);
      frames.push({ x: ball.x, y: ball.y, vx: ball.vx, vy: ball.vy, collision_flag: ball.collision_flag });
    }
    return frames;
  }

  it('simulateBounceTrial(entityConfigBase, neutralTheta) === an independently stepped unmodified rollout (positions AND velocities every frame)', () => {
    const G = simulateBounceTrial(entityConfigBase, neutralTheta, { maxFrames: MAX_FRAMES });
    const reference = unmodifiedRollout();
    assert.deepStrictEqual(G.frames, reference);
  });

  it('G === V exactly when actualTheta === neutralTheta (the paired rollout collapses at theta=0)', () => {
    const G = simulateBounceTrial(entityConfigBase, neutralTheta, { maxFrames: MAX_FRAMES });
    const V = simulateBounceTrial(entityConfigBase, { ...neutralTheta }, { maxFrames: MAX_FRAMES });
    assert.deepStrictEqual(V.frames, G.frames);
    assert.deepStrictEqual(V, G);
  });

  it('TEETH CHECK: a perturbed clone of G FAILS deepStrictEqual against the original (proves detection power)', () => {
    const G = simulateBounceTrial(entityConfigBase, neutralTheta, { maxFrames: MAX_FRAMES });
    const perturbed = JSON.parse(JSON.stringify(G.frames));
    perturbed[10].vy += 1e-9; // sub-visual-threshold, exact equality must still catch it

    assert.notDeepStrictEqual(perturbed, G.frames);
    assert.throws(() => assert.deepStrictEqual(perturbed, G.frames), assert.AssertionError);
  });
});
