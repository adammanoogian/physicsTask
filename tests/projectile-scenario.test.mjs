/**
 * projectile-scenario.test.mjs
 *
 * Phase 10 (Projectile) TDD lock for jspsych/src/scenarios/projectile.js:
 *   - PROJ-01 HEADLINE: theta=0 bit-for-bit against an independently-stepped
 *     unmodified rollout (deepStrictEqual, never a tolerance) + teeth-check;
 *     G===V exactly when actualTheta===neutralTheta.
 *   - determinism (same seed -> identical trials) + seed-sensitivity.
 *   - descriptor shape (generate/arena/delegate/thetaKeys/neutralTheta/
 *     reject_wall_bounces) + registry.js wiring; delegate functions are the
 *     SAME references as scenario-arena.js exports (reused unchanged).
 *   - occlusion contract: every trial row carries integer
 *     occlusion_onset_frame/end_frame/cutoff_index with
 *     cutoff_index === occlusion_onset_frame and 0 < onset < end.
 *   - landing-x endpoint: pv_endpoint/pa_endpoint are finite {x,y}; the
 *     generator throws loudly if G never reaches the ground catch.
 *   - drift-behind-occluder: G[:cutoff_index] === V[:cutoff_index] exactly,
 *     but V.final.x !== G.final.x when drift_accel != 0.
 *   - no-literal check: projectile.js contains no bare 'projectile' string
 *     outside comments; registry.js is the only literal site.
 *
 * Usage:
 *   node --test tests/projectile-scenario.test.mjs
 */

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { projectile, generate } from '../jspsych/src/scenarios/projectile.js';
import { getScenario, SCENARIO_IDS } from '../jspsych/src/scenarios/registry.js';
import { simulateProjectileTrial } from '../jspsych/src/utils/projectile-physics.js';
import { buildBounceEntities, renderBounceFrame, isClickInArena } from '../jspsych/src/utils/scenario-arena.js';
import { Engine, PhysicsEntity, Boundary } from '../jspsych/src/engine/index.js';

const SEED = 20260716;
const PROJECTILE_CONFIG = {
  gravity_mult_levels: [1],
  drag_mult_levels: [1],
  drift_accel_levels: [0],
  base_gravity: 9.8,
  base_drag: 2.0,
  base_restitution: 0.75,
  ball_diameter: 0.08,
  ball_start: { x: 0.2, y: 0.9, vx: 0.03, vy: 0.0 },
  ground_catch_side: 'down',
  occlusion_onset_frames: 15,
  max_frames: 120,
};
const NUM_TRIALS = 12;

// ─────────────────────────────────────────────────────────────────────────
// PROJ-01 HEADLINE: theta=0 reproduces an unmodified rollout bit-for-bit
// ─────────────────────────────────────────────────────────────────────────

describe('PROJ-01 HEADLINE: theta=0 reproduces an unmodified rollout bit-for-bit', () => {
  const entityConfigBase = {
    ball: {
      name: 'ball',
      diameter: PROJECTILE_CONFIG.ball_diameter,
      startX: PROJECTILE_CONFIG.ball_start.x,
      startY: PROJECTILE_CONFIG.ball_start.y,
      startVx: PROJECTILE_CONFIG.ball_start.vx,
      startVy: PROJECTILE_CONFIG.ball_start.vy,
      types: 'dynamic',
      restitution: PROJECTILE_CONFIG.base_restitution,
      realGravity: PROJECTILE_CONFIG.base_gravity,
      drag: PROJECTILE_CONFIG.base_drag,
    },
    boundary: {
      name: 'boundary',
      restitution: PROJECTILE_CONFIG.base_restitution,
      catch_side: 'down',
    },
  };
  const neutralTheta = { gravity_mult: 1, drag_mult: 1, drift_accel: 0 };
  const MAX_FRAMES = 40; // well past landingFrame=34 for this fixture

  // Independently-constructed "entirely unmodified" rollout: steps the
  // completely unmodified Engine.step directly — NOT a call through
  // simulateProjectileTrial — with the SAME base gravity/drag entities.
  function unmodifiedRollout() {
    const ball = new PhysicsEntity({ ...entityConfigBase.ball });
    const boundary = new Boundary({ ...entityConfigBase.boundary });
    const entities = [ball, boundary];
    const frames = [];
    for (let f = 1; f <= MAX_FRAMES; f++) {
      Engine.step(entities, 0);
      frames.push({ x: ball.x, y: ball.y, vx: ball.vx, vy: ball.vy, collision_flag: ball.collision_flag });
    }
    return frames;
  }

  it('simulateProjectileTrial(entityConfigBase, neutralTheta) === an independently stepped unmodified rollout (positions AND velocities every frame)', () => {
    const G = simulateProjectileTrial(entityConfigBase, neutralTheta, { maxFrames: MAX_FRAMES });
    const reference = unmodifiedRollout();
    assert.deepStrictEqual(G.frames, reference);
  });

  it('G === V exactly when actualTheta === neutralTheta (the paired rollout collapses at theta=0)', () => {
    const G = simulateProjectileTrial(entityConfigBase, neutralTheta, { maxFrames: MAX_FRAMES });
    const V = simulateProjectileTrial(entityConfigBase, { ...neutralTheta }, { maxFrames: MAX_FRAMES });
    assert.deepStrictEqual(V.frames, G.frames);
    assert.deepStrictEqual(V, G);
  });

  it('TEETH CHECK: a perturbed clone of G FAILS deepStrictEqual against the original', () => {
    const G = simulateProjectileTrial(entityConfigBase, neutralTheta, { maxFrames: MAX_FRAMES });
    const perturbed = JSON.parse(JSON.stringify(G.frames));
    perturbed[10].vy += 1e-9; // sub-visual-threshold, exact equality must still catch it

    assert.notDeepStrictEqual(perturbed, G.frames);
    assert.throws(() => assert.deepStrictEqual(perturbed, G.frames), assert.AssertionError);
  });

  it('generate() with only-neutral levels produces trials where pv_endpoint === pa_endpoint exactly', () => {
    const neutralOnlyConfig = { ...PROJECTILE_CONFIG };
    const trials = generate(NUM_TRIALS, SEED, neutralOnlyConfig);
    for (const trial of trials) {
      assert.deepStrictEqual(trial.pv_endpoint, trial.pa_endpoint);
    }
  });
});

// ─────────────────────────────────────────────────────────────────────────
// Determinism / seed-sensitivity (Pitfall 4)
// ─────────────────────────────────────────────────────────────────────────

describe('projectile.generate: determinism and seed-sensitivity', () => {
  it('same seed -> identical trials (deepStrictEqual)', () => {
    const runA = generate(NUM_TRIALS, SEED, PROJECTILE_CONFIG);
    const runB = generate(NUM_TRIALS, SEED, PROJECTILE_CONFIG);
    assert.deepStrictEqual(runB, runA);
  });

  it('seed+1 produces different output from seed (given nontrivial theta levels)', () => {
    const varyingConfig = {
      ...PROJECTILE_CONFIG,
      drift_accel_levels: [-0.01, 0, 0.01],
      gravity_mult_levels: [0.5, 1, 2],
    };
    const runSeed = generate(NUM_TRIALS, SEED, varyingConfig);
    const runSeedPlus1 = generate(NUM_TRIALS, SEED + 1, varyingConfig);
    assert.notDeepEqual(runSeedPlus1, runSeed);
  });
});

// ─────────────────────────────────────────────────────────────────────────
// Registry descriptor shape + wiring
// ─────────────────────────────────────────────────────────────────────────

describe('projectile registry descriptor shape', () => {
  it("arena === 'rect'", () => {
    assert.equal(projectile.arena, 'rect');
  });

  it('delegate functions are the SAME references as scenario-arena.js exports (reused unchanged)', () => {
    assert.equal(projectile.delegate.buildBounceEntities, buildBounceEntities);
    assert.equal(projectile.delegate.renderBounceFrame, renderBounceFrame);
    assert.equal(projectile.delegate.isClickInArena, isClickInArena);
  });

  it("reject_wall_bounces === false", () => {
    assert.equal(projectile.reject_wall_bounces, false);
  });

  it("thetaKeys === ['gravity_mult', 'drag_mult', 'drift_accel']", () => {
    assert.deepEqual(projectile.thetaKeys, ['gravity_mult', 'drag_mult', 'drift_accel']);
  });

  it('neutralTheta === { gravity_mult: 1, drag_mult: 1, drift_accel: 0 }', () => {
    assert.deepEqual(projectile.neutralTheta, { gravity_mult: 1, drag_mult: 1, drift_accel: 0 });
  });

  it('generate is a function', () => {
    assert.equal(typeof projectile.generate, 'function');
  });
});

describe('registry wiring: getScenario(SCENARIO_IDS.PROJECTILE)', () => {
  it('returns the projectile descriptor', () => {
    assert.equal(getScenario(SCENARIO_IDS.PROJECTILE), projectile);
  });

  it("SCENARIO_IDS.PROJECTILE === 'projectile'", () => {
    assert.equal(SCENARIO_IDS.PROJECTILE, 'projectile');
  });
});

// ─────────────────────────────────────────────────────────────────────────
// Occlusion contract
// ─────────────────────────────────────────────────────────────────────────

describe('projectile.generate: occlusion frame-index contract', () => {
  const trials = generate(NUM_TRIALS, SEED, PROJECTILE_CONFIG);

  it(`generates ${NUM_TRIALS} trials`, () => {
    assert.equal(trials.length, NUM_TRIALS);
  });

  it('every trial carries integer occlusion_onset_frame/end_frame/cutoff_index with cutoff_index === occlusion_onset_frame and 0 < onset < end', () => {
    for (const trial of trials) {
      assert.ok(Number.isInteger(trial.occlusion_onset_frame));
      assert.ok(Number.isInteger(trial.end_frame));
      assert.ok(Number.isInteger(trial.cutoff_index));
      assert.equal(trial.cutoff_index, trial.occlusion_onset_frame);
      assert.ok(trial.occlusion_onset_frame > 0);
      assert.ok(trial.occlusion_onset_frame < trial.end_frame);
    }
  });

  it('every trial carries a finite occluded_distance >= 0', () => {
    for (const trial of trials) {
      assert.equal(typeof trial.occluded_distance, 'number');
      assert.ok(Number.isFinite(trial.occluded_distance));
      assert.ok(trial.occluded_distance >= 0);
    }
  });
});

// ─────────────────────────────────────────────────────────────────────────
// Landing-x endpoint (PROJ-04) + no-catch guard
// ─────────────────────────────────────────────────────────────────────────

describe('projectile.generate: landing-x endpoints + ground-catch guarantee', () => {
  it('every trial carries finite pv_endpoint/pa_endpoint {x,y}', () => {
    const trials = generate(NUM_TRIALS, SEED, PROJECTILE_CONFIG);
    for (const trial of trials) {
      assert.equal(typeof trial.pv_endpoint.x, 'number');
      assert.equal(typeof trial.pv_endpoint.y, 'number');
      assert.equal(typeof trial.pa_endpoint.x, 'number');
      assert.equal(typeof trial.pa_endpoint.y, 'number');
      assert.ok(Number.isFinite(trial.pv_endpoint.x) && Number.isFinite(trial.pv_endpoint.y));
      assert.ok(Number.isFinite(trial.pa_endpoint.x) && Number.isFinite(trial.pa_endpoint.y));
    }
  });

  it('throws loudly if G never reaches the ground catch within max_frames (ground-catch is REQUIRED, inverted from bounce\'s no-catch guard)', () => {
    const neverCatchesConfig = {
      ...PROJECTILE_CONFIG,
      occlusion_onset_frames: 2,
      max_frames: 5, // far too short for the ball to fall to the ground
    };
    assert.throws(() => generate(NUM_TRIALS, SEED, neverCatchesConfig), /sawCatch/);
  });
});

// ─────────────────────────────────────────────────────────────────────────
// Drift-behind-occluder
// ─────────────────────────────────────────────────────────────────────────

describe('projectile.generate: drift manifests entirely behind the occluder', () => {
  it('G[:cutoff_index] === V[:cutoff_index] exactly, but V.final.x !== G.final.x when drift_accel != 0', () => {
    const driftConfig = { ...PROJECTILE_CONFIG, drift_accel_levels: [0.01] };
    const trials = generate(NUM_TRIALS, SEED, driftConfig);

    const neutralTheta = { gravity_mult: 1, drag_mult: 1, drift_accel: 0 };
    for (const trial of trials) {
      const actualTheta = { gravity_mult: trial.gravity_mult, drag_mult: trial.drag_mult, drift_accel: trial.drift_accel };
      const G = simulateProjectileTrial(trial.entity_config, neutralTheta, { maxFrames: trial.end_frame, cutoffIndex: trial.cutoff_index });
      const V = simulateProjectileTrial(trial.entity_config, actualTheta, { maxFrames: trial.end_frame, cutoffIndex: trial.cutoff_index });

      const preOcclusionG = G.frames.slice(0, trial.cutoff_index - 1);
      const preOcclusionV = V.frames.slice(0, trial.cutoff_index - 1);
      assert.deepStrictEqual(preOcclusionV, preOcclusionG, 'pre-occlusion history must be identical');

      assert.notEqual(V.final.x, G.final.x, 'drift must have changed the landing-x');
    }
  });
});

// ─────────────────────────────────────────────────────────────────────────
// No bare 'projectile' string literal outside registry.js/config.js/tests/
// ─────────────────────────────────────────────────────────────────────────

describe('no-literal check: projectile.js contains no bare \'projectile\' string outside comments', () => {
  it('no quoted \'projectile\'/"projectile" string literal exists outside a comment line (identifiers like `export const projectile` are fine — only quoted string literals count)', () => {
    const modulePath = fileURLToPath(new URL('../jspsych/src/scenarios/projectile.js', import.meta.url));
    const source = readFileSync(modulePath, 'utf8');
    const lines = source.split('\n');
    const quotedLiteralPattern = /['"]projectile['"]/;

    for (const line of lines) {
      if (!quotedLiteralPattern.test(line)) continue;
      const trimmed = line.trim();
      const isComment = trimmed.startsWith('*') || trimmed.startsWith('//') || trimmed.startsWith('/**');
      assert.ok(isComment, `non-comment line contains a quoted 'projectile' string literal: ${line}`);
    }
  });
});
