// Tests for disc-physics.js — one-shot collision resolution for the disc arena.
//
// Regression target: with raw Engine.step, slow disc-speed collisions can be
// re-detected while the balls still overlap and each re-resolution exactly
// undoes the previous one, so the moving ball passes THROUGH the center ball
// (observed on seeded trials 1 and 16 of the default config). stepDiscFrame
// must never allow deep interpenetration on any colliding trial.

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  stepDiscFrame,
  resolveDiscCollision,
  discBallsTouching,
  DISC_PASSTHROUGH_PAIRS,
} from '../jspsych/src/utils/disc-physics.js';
import { PhysicsEntity } from '../jspsych/src/engine/index.js';
import { generateDiscTrials } from '../jspsych/src/utils/disc-trial-generator.js';
import { criticalAlpha, exitAngle } from '../jspsych/src/utils/disc-geometry.js';

const DISC_CONFIG = {
  center: { x: 0, y: 0 },
  arena_radius: 0.4,
  moving_ball_diameter: 0.06,
  center_ball_base_diameter: 0.06,
  mass_ratio_levels: [1],
  target_collision_rate: 0.5,
  num_spawn_positions: 12,
  spawn_jitter_deg: 5,
  ball_speed: 0.01,
};

const CX = 0.5;
const CY = 0.5;

function makePair({ speed = 0.01, movingDiameter = 0.06, centerDiameter = 0.06, egress = 0 } = {}) {
  const moving = new PhysicsEntity({
    name: 'movingBall', diameter: movingDiameter,
    startX: 0.1, startY: 0.5, startVx: speed, startVy: 0,
    types: 'kinematic', egress,
  });
  const center = new PhysicsEntity({
    name: 'centerBall', diameter: centerDiameter,
    startX: CX, startY: CY, startVx: 0, startVy: 0,
    types: 'kinematic',
  });
  return [moving, center];
}

/** Run a trial's entity pair to arena exit; return trajectory stats. */
function runToExit(entities, { maxFrames = 800, R = DISC_CONFIG.arena_radius } = {}) {
  const [moving, center] = entities;
  const state = { collided: false };
  const touch = moving.radius + center.radius;
  let minDist = Infinity;
  let hasLeftSpawn = false;
  let exited = false;
  let frames = 0;
  while (!exited && frames < maxFrames) {
    stepDiscFrame(entities, state);
    frames++;
    const dc = Math.sqrt((moving.x - center.x) ** 2 + (moving.y - center.y) ** 2);
    minDist = Math.min(minDist, dc);
    const d = Math.sqrt((moving.x - CX) ** 2 + (moving.y - CY) ** 2);
    if (!hasLeftSpawn && d < R - 2 * moving.radius) hasLeftSpawn = true;
    if (hasLeftSpawn && d >= R - moving.radius) exited = true;
  }
  return {
    collided: state.collided,
    minDist,
    touch,
    exited,
    exit_angle: exitAngle(moving.x, moving.y, CX, CY),
  };
}

describe('discBallsTouching', () => {
  it('matches collideCirc semantics (dist <= sum of overlap-scaled radii)', () => {
    const [moving, center] = makePair();
    moving.x = CX - (moving.radius + center.radius);
    moving.y = CY;
    assert.equal(discBallsTouching(moving, center), true);
    moving.x -= 0.001;
    assert.equal(discBallsTouching(moving, center), false);
  });
});

describe('resolveDiscCollision', () => {
  it('equal-mass head-on: moving ball stops, center ball carries the momentum', () => {
    const [moving, center] = makePair();
    moving.x = CX - (moving.radius + center.radius);
    resolveDiscCollision(moving, center);
    assert.ok(Math.abs(moving.vx) < 1e-4, `moving.vx expected ~0, got ${moving.vx}`);
    assert.ok(Math.abs(center.vx - 0.01) < 1e-4, `center.vx expected ~0.01, got ${center.vx}`);
  });

  it('conserves momentum for unequal masses', () => {
    const [moving, center] = makePair({ centerDiameter: 0.11 });
    moving.x = CX - (moving.radius + center.radius);
    const before = moving.mass * moving.vx + center.mass * center.vx;
    resolveDiscCollision(moving, center);
    const after = moving.mass * moving.vx + center.mass * center.vx;
    assert.ok(Math.abs(before - after) < 1e-9, `momentum drift: ${before} -> ${after}`);
  });

  it('egress rotation on the moving ball changes its post-collision direction', () => {
    const honest = makePair();
    honest[0].x = CX - (honest[0].radius + honest[1].radius);
    resolveDiscCollision(honest[0], honest[1]);

    const biased = makePair({ egress: 30 });
    biased[0].x = CX - (biased[0].radius + biased[1].radius);
    resolveDiscCollision(biased[0], biased[1]);

    const honestDir = Math.atan2(honest[0].vy, honest[0].vx);
    const biasedDir = Math.atan2(biased[0].vy, biased[0].vx);
    assert.notEqual(honest[0].vx, biased[0].vx);
    assert.ok(
      Math.abs(honestDir - biasedDir) > 1e-3 ||
      Math.abs(Math.sqrt(honest[0].vx ** 2 + honest[0].vy ** 2) -
               Math.sqrt(biased[0].vx ** 2 + biased[0].vy ** 2)) > 1e-6,
      'egress must alter the moving ball post-collision velocity'
    );
    // Center ball stays honest regardless of the moving ball's egress
    assert.ok(Math.abs(honest[1].vx - biased[1].vx) < 1e-12);
    assert.ok(Math.abs(honest[1].vy - biased[1].vy) < 1e-12);
  });
});

describe('stepDiscFrame — pass-through regression', () => {
  it('resolves exactly once (latch) and never lets the balls deeply interpenetrate', () => {
    const [moving, center] = makePair();
    const entities = [moving, center];
    const state = { collided: false };
    let minDist = Infinity;
    for (let f = 0; f < 200; f++) {
      stepDiscFrame(entities, state);
      const d = Math.sqrt((moving.x - center.x) ** 2 + (moving.y - center.y) ** 2);
      minDist = Math.min(minDist, d);
    }
    const touch = moving.radius + center.radius;
    assert.equal(state.collided, true);
    // Penetration on the resolution frame is bounded by one frame of travel.
    assert.ok(
      minDist >= touch - 0.011,
      `expected minDist >= ${(touch - 0.011).toFixed(4)} (touch - one frame), got ${minDist.toFixed(4)}`
    );
    // Moving ball must NOT end up past the center (it stopped; center flew on)
    assert.ok(moving.x < CX, `moving ball passed through: x=${moving.x}`);
  });

  it('no generated colliding trial passes through (seeded sweep, incl. old bad trials 1 and 16)', () => {
    const trials = generateDiscTrials(24, 12345, {
      ...DISC_CONFIG,
      center_ball_base_diameter: 0.08,
      mass_ratio_levels: [3.375, 1, 0.422],
    });
    let collidingTrials = 0;
    for (const t of trials) {
      const entities = [
        new PhysicsEntity(t.entity_config.movingBall),
        new PhysicsEntity(t.entity_config.centerBall),
      ];
      const { collided, minDist, touch } = runToExit(entities);
      // Per-trial threshold from the ACTUAL sqrt(k)-scaled center diameter
      // (a base-diameter threshold over/under-predicts for k != 1 trials).
      const alphaThresh = criticalAlpha(
        0.03, t.entity_config.centerBall.diameter / 2, DISC_CONFIG.arena_radius
      );
      if (Math.abs(t.relative_angle_alpha) <= alphaThresh) {
        collidingTrials++;
        assert.equal(collided, true, `designed hit did not collide (alpha=${t.relative_angle_alpha})`);
        assert.ok(
          minDist >= touch - 0.011,
          `pass-through on designed hit: minDist=${minDist.toFixed(4)} touch=${touch.toFixed(4)}`
        );
      }
    }
    assert.ok(collidingTrials >= 5, `sweep needs colliding trials to be meaningful, got ${collidingTrials}`);
  });

  it('a collision changes the exit angle relative to an uncollided straight run', () => {
    // Slightly off-center hit: exit angle must differ from the ballistic line.
    const hit = makePair();
    hit[0].y = CY + 0.02; // impact parameter 0.02 < touch 0.06
    const hitResult = runToExit(hit);
    assert.equal(hitResult.collided, true);

    const miss = makePair();
    miss[0].y = CY + 0.2; // way above — never touches
    const missResult = runToExit(miss);
    assert.equal(missResult.collided, false);

    assert.ok(
      Math.abs(hitResult.exit_angle - missResult.exit_angle) > 0.05,
      `collision should deflect the exit: hit=${hitResult.exit_angle.toFixed(3)} miss=${missResult.exit_angle.toFixed(3)}`
    );
  });

  it('exports the passthrough pair set for both directions', () => {
    assert.ok(DISC_PASSTHROUGH_PAIRS.has('movingBall:centerBall'));
    assert.ok(DISC_PASSTHROUGH_PAIRS.has('centerBall:movingBall'));
  });
});

describe('simulateDiscTrial — headless PV/PA shadow simulation', () => {
  const R = 0.4;
  const D = 0.06;
  const SPEED = 0.01;

  function entityConfig(alphaDeg, egressDeg) {
    const spawn = (135 * Math.PI) / 180;
    const alpha = (alphaDeg * Math.PI) / 180;
    const aim = spawn + Math.PI + alpha;
    return {
      movingBall: {
        name: 'movingBall', diameter: D,
        startX: 0.5 + R * Math.cos(spawn), startY: 0.5 + R * Math.sin(spawn),
        startVx: SPEED * Math.cos(aim), startVy: SPEED * Math.sin(aim),
        types: 'kinematic',
      },
      // Michotte retarget: egress manipulates the STRUCK center ball's
      // launch direction; the sim's exit_angle is the center ball's exit.
      centerBall: {
        name: 'centerBall', diameter: D,
        startX: 0.5, startY: 0.5, startVx: 0, startVy: 0,
        types: 'kinematic', egress: egressDeg,
      },
    };
  }

  const OPTS = { arenaCenter: { x: 0.5, y: 0.5 }, arenaRadius: R };

  it('returns exit metadata for a colliding trial', async () => {
    const { simulateDiscTrial } = await import('../jspsych/src/utils/disc-physics.js');
    const out = simulateDiscTrial(entityConfig(5, 0), { ...OPTS });
    assert.equal(out.collided, true);
    assert.equal(typeof out.exit_angle, 'number');
    assert.ok(out.collision_frame > 0);
    assert.ok(out.exit_frame > out.collision_frame);
  });

  it('egressOverride 0 neutralises the configured egress (PA run == honest run)', async () => {
    const { simulateDiscTrial } = await import('../jspsych/src/utils/disc-physics.js');
    const pa = simulateDiscTrial(entityConfig(5, 25), { ...OPTS, egressOverride: 0 });
    const honest = simulateDiscTrial(entityConfig(5, 0), { ...OPTS });
    assert.equal(pa.exit_angle, honest.exit_angle);

    const pv = simulateDiscTrial(entityConfig(5, 25), { ...OPTS });
    assert.ok(
      Math.abs(pv.exit_angle - pa.exit_angle) > 1e-6,
      'configured egress must deflect the PV exit away from the PA exit'
    );
  });

  it('does not mutate the entity_config it is given', async () => {
    const { simulateDiscTrial } = await import('../jspsych/src/utils/disc-physics.js');
    const cfg = entityConfig(5, 25);
    const snapshot = JSON.stringify(cfg);
    simulateDiscTrial(cfg, { ...OPTS, egressOverride: 0 });
    assert.equal(JSON.stringify(cfg), snapshot);
  });

  it('miss trial: no collision, struck ball never exits (no endpoint)', async () => {
    const { simulateDiscTrial } = await import('../jspsych/src/utils/disc-physics.js');
    const out = simulateDiscTrial(entityConfig(12, 0), { ...OPTS });
    assert.equal(out.collided, false);
    assert.equal(out.collision_frame, null);
    assert.equal(out.exit_angle, null);
    assert.equal(out.exit_frame, null);
  });

  it('temporal freeze: both balls halt at contact, then the struck ball launches', async () => {
    const { simulateDiscTrial, stepDiscFrame } = await import('../jspsych/src/utils/disc-physics.js');
    const cfg = entityConfig(5, 0);
    cfg.centerBall.temporal = 12;
    const delayed = simulateDiscTrial(cfg, { ...OPTS });
    const immediate = simulateDiscTrial(entityConfig(5, 0), { ...OPTS });
    assert.equal(delayed.collided, true);
    // Collision resolves `temporal` frames after contact -> everything shifts.
    assert.equal(delayed.collision_frame, immediate.collision_frame + 12);
    assert.equal(delayed.exit_frame, immediate.exit_frame + 12);
    // Same launch direction once released (freeze preserves the contact state).
    assert.ok(
      Math.abs(delayed.exit_angle - immediate.exit_angle) < 1e-9,
      `freeze must not change the exit angle: ${delayed.exit_angle} vs ${immediate.exit_angle}`
    );

    // During the freeze both balls are stationary.
    const ents = [
      new PhysicsEntity(cfg.movingBall),
      new PhysicsEntity(cfg.centerBall),
    ];
    const state = { collided: false };
    while (!state.temporalPending) stepDiscFrame(ents, state);
    const frozen = [ents[0].x, ents[0].y, ents[1].x, ents[1].y];
    for (let f = 0; f < 5; f++) stepDiscFrame(ents, state);
    assert.deepEqual([ents[0].x, ents[0].y, ents[1].x, ents[1].y], frozen);
  });
});
