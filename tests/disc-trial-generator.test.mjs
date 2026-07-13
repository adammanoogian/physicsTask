/**
 * disc-trial-generator.test.mjs
 *
 * Node.js unit tests for the seeded runtime disc-trial generator: determinism,
 * spawn-position coverage, mass-ratio assignment, and — critically — the
 * mass-ratio-SIZE (not mass) inversion trap plus the spawn-guard correctness
 * gap documented in Research Risk #3 and the plan's PREMATURE-TRIGGER note.
 *
 * Usage:
 *   node --test tests/disc-trial-generator.test.mjs
 *   node --test tests/       (runs alongside all other test files)
 */

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { generateDiscTrials } from '../jspsych/src/utils/disc-trial-generator.js';
import { Engine, PhysicsEntity } from '../jspsych/src/engine/index.js';
import { checkDiscExit } from '../jspsych/src/utils/disc-geometry.js';

const TOL = 1e-9;

// Mirrors the CONFIG.DISC shape (config.js) — passed as a plain parameter,
// no CONFIG import (Plan 06-01 owns config.js and may be running in parallel).
const BASE_CONFIG = {
  center: { x: 0, y: 0 },
  arena_radius: 0.4,
  moving_ball_diameter: 0.06,
  center_ball_base_diameter: 0.08,
  mass_ratio_levels: [3.375, 1, 0.422],
  target_collision_rate: 0.5,
  num_spawn_positions: 12,
  spawn_jitter_deg: 5,
  ball_speed: 0.01,
};

describe('generateDiscTrials determinism', () => {
  it('two calls with the same (numTrials, seed, config) deep-equal', () => {
    const a = generateDiscTrials(24, 12345, BASE_CONFIG);
    const b = generateDiscTrials(24, 12345, BASE_CONFIG);
    assert.deepEqual(a, b);
  });

  it('different seeds produce different alpha/spawn sequences', () => {
    const a = generateDiscTrials(24, 12345, BASE_CONFIG);
    const b = generateDiscTrials(24, 99999, BASE_CONFIG);
    assert.notDeepEqual(a, b);
  });
});

describe('generateDiscTrials spawn coverage', () => {
  it('12 distinct spawn_index values appear across enough trials', () => {
    const trials = generateDiscTrials(24, 12345, BASE_CONFIG);
    const seen = new Set(trials.map((t) => t.spawn_index));
    assert.equal(seen.size, 12);
    for (const idx of seen) {
      assert.ok(idx >= 0 && idx < 12);
    }
  });
});

describe('generateDiscTrials mass ratio assignment', () => {
  it('mass_ratio_k values are all drawn from mass_ratio_levels', () => {
    const trials = generateDiscTrials(30, 12345, BASE_CONFIG);
    for (const trial of trials) {
      assert.ok(BASE_CONFIG.mass_ratio_levels.includes(trial.mass_ratio_k));
    }
  });
});

describe('MASS-RATIO-SIZE trap (inversion of rect-mode mass override)', () => {
  it('centerBall diameter ratio between k levels equals sqrt(k); no mass field emitted', () => {
    const trials = generateDiscTrials(30, 12345, BASE_CONFIG);
    const trialK1 = trials.find((t) => t.mass_ratio_k === 1);
    const trialK375 = trials.find((t) => t.mass_ratio_k === 3.375);

    assert.ok(trialK1, 'expected a trial with mass_ratio_k === 1');
    assert.ok(trialK375, 'expected a trial with mass_ratio_k === 3.375');

    // Trap: generator must NOT emit a `mass` override on centerBall.
    assert.equal(trialK1.entity_config.centerBall.mass, undefined);
    assert.equal(trialK375.entity_config.centerBall.mass, undefined);

    const ratio = trialK375.entity_config.centerBall.diameter
      / trialK1.entity_config.centerBall.diameter;
    assert.ok(
      Math.abs(ratio - Math.sqrt(3.375)) < TOL,
      `expected diameter ratio (${ratio}) to equal sqrt(3.375)`
    );
  });

  it('PhysicsEntity reconstruction derives mass from diameter^2, matching the k ratio', () => {
    const trials = generateDiscTrials(30, 12345, BASE_CONFIG);
    const trialK1 = trials.find((t) => t.mass_ratio_k === 1);
    const trialK375 = trials.find((t) => t.mass_ratio_k === 3.375);

    const centerK1 = new PhysicsEntity(trialK1.entity_config.centerBall);
    const centerK375 = new PhysicsEntity(trialK375.entity_config.centerBall);

    // Constructor derives mass = density * diameter^2 (PhysicsEntity.js:59).
    assert.ok(
      Math.abs(centerK1.mass - centerK1.density * (centerK1.diameter ** 2)) < 1e-12
    );
    assert.ok(
      Math.abs(centerK375.mass - centerK375.density * (centerK375.diameter ** 2)) < 1e-12
    );

    const massRatio = centerK375.mass / centerK1.mass;
    assert.ok(
      Math.abs(massRatio - 3.375) < TOL,
      `expected mass ratio (${massRatio}) to equal 3.375`
    );
  });
});

describe('movingBall spawn position', () => {
  it('lies on the arena rim (dist(start, center) approx arena_radius)', () => {
    const trials = generateDiscTrials(5, 12345, BASE_CONFIG);
    const cx = BASE_CONFIG.center.x + 0.5;
    const cy = BASE_CONFIG.center.y + 0.5;
    for (const trial of trials) {
      const { startX, startY } = trial.entity_config.movingBall;
      const dist = Math.sqrt((startX - cx) ** 2 + (startY - cy) ** 2);
      assert.ok(
        Math.abs(dist - BASE_CONFIG.arena_radius) < TOL,
        `expected dist (${dist}) to equal arena_radius (${BASE_CONFIG.arena_radius})`
      );
    }
  });
});

describe('SPAWN-GUARD (Research correctness gap — mandatory)', () => {
  it('raw checkDiscExit is true at spawn; guarded predicate stays false until the ball leaves the spawn radius, and correctly fires on a later legitimate exit', () => {
    const trials = generateDiscTrials(1, 12345, BASE_CONFIG);
    const trial = trials[0];

    const cx = BASE_CONFIG.center.x + 0.5;
    const cy = BASE_CONFIG.center.y + 0.5;
    const R = BASE_CONFIG.arena_radius;

    const movingBall = new PhysicsEntity(trial.entity_config.movingBall);
    const centerBall = new PhysicsEntity(trial.entity_config.centerBall);

    // Frame 0 (spawn): raw predicate is TRUE (dist == R). Documents the
    // premature-trigger risk — checkDiscExit is a pure geometric test with
    // NO built-in spawn guard.
    const rawAtSpawn = checkDiscExit(
      movingBall.x, movingBall.y, movingBall.radius, cx, cy, R
    );
    assert.equal(rawAtSpawn, true);

    let hasLeftSpawn = false;
    const spawnGuardRadius = R - 2 * movingBall.radius;

    const rawResults = [];
    const guardedResults = [];

    const NUM_FRAMES = 150;
    for (let frame = 0; frame < NUM_FRAMES; frame++) {
      const dist = Math.sqrt(
        (movingBall.x - cx) ** 2 + (movingBall.y - cy) ** 2
      );
      if (dist < spawnGuardRadius) hasLeftSpawn = true;

      const raw = checkDiscExit(
        movingBall.x, movingBall.y, movingBall.radius, cx, cy, R
      );
      const guarded = hasLeftSpawn && raw;

      rawResults.push(raw);
      guardedResults.push(guarded);

      Engine.step([movingBall, centerBall], 1);
    }

    // Guarded predicate never fires at spawn.
    assert.equal(guardedResults[0], false);

    // The ball moves inward and raw checkDiscExit becomes false (interior)
    // within a handful of frames.
    const firstInteriorIdx = rawResults.findIndex((r) => r === false);
    assert.ok(
      firstInteriorIdx > 0 && firstInteriorIdx < 20,
      `expected ball to move inside the arena within 20 frames, got index ${firstInteriorIdx}`
    );

    // Guarded predicate stays false for every frame before the ball has left
    // the spawn radius.
    for (let i = 0; i < firstInteriorIdx; i++) {
      assert.equal(guardedResults[i], false);
    }

    // Eventually the ball reaches the rim again (far side, possibly after an
    // elastic bounce off the center ball) — a legitimate exit. The guarded
    // predicate must correctly fire there, proving the latch does not
    // permanently suppress real exits.
    let exitIdx = -1;
    for (let i = firstInteriorIdx + 1; i < rawResults.length; i++) {
      if (rawResults[i] === true) {
        exitIdx = i;
        break;
      }
    }
    assert.ok(
      exitIdx !== -1,
      'expected the ball to reach the arena rim again within 150 frames'
    );
    assert.equal(guardedResults[exitIdx], true);
  });
});

describe('collision_only mode', () => {
  it('every trial has |alpha| within the collision threshold and will_collide=true', async () => {
    const { criticalAlpha } = await import('../jspsych/src/utils/disc-geometry.js');
    const cfg = {
      ...BASE_CONFIG,
      center_ball_base_diameter: 0.06,
      mass_ratio_levels: [1],
      collision_only: true,
      min_alpha_deg: 2,
    };
    const thresh = criticalAlpha(0.03, 0.03, cfg.arena_radius);
    const minAlpha = (2 * Math.PI) / 180;
    const trials = generateDiscTrials(48, 12345, cfg);
    for (const t of trials) {
      assert.ok(
        Math.abs(t.relative_angle_alpha) <= thresh + TOL,
        `alpha ${t.relative_angle_alpha} exceeds threshold ${thresh}`
      );
      assert.ok(
        Math.abs(t.relative_angle_alpha) >= minAlpha - TOL,
        `alpha ${t.relative_angle_alpha} below min_alpha floor ${minAlpha} — near-head-on equal-mass trials stall the exit`
      );
      assert.equal(t.will_collide, true);
    }
  });

  it('is deterministic and default-off (misses still occur without the flag)', () => {
    const a = generateDiscTrials(24, 777, { ...BASE_CONFIG, collision_only: true });
    const b = generateDiscTrials(24, 777, { ...BASE_CONFIG, collision_only: true });
    assert.deepEqual(a, b);

    const withMisses = generateDiscTrials(48, 12345, BASE_CONFIG);
    assert.ok(
      withMisses.some((t) => t.will_collide === false),
      'default config (rate 0.5) should still produce designed misses'
    );
  });
});

describe('false-egress levels + PV/PA shadow simulation', () => {
  const COLLIDE_CFG = {
    ...BASE_CONFIG,
    center_ball_base_diameter: 0.06,
    mass_ratio_levels: [1],
    collision_only: true,
    min_alpha_deg: 2,
  };

  it('default egress_levels [0]: every trial honest, PA === PV, rng-neutral', () => {
    const withDefault = generateDiscTrials(24, 12345, COLLIDE_CFG);
    const withExplicit = generateDiscTrials(24, 12345, { ...COLLIDE_CFG, egress_levels: [0] });
    for (const t of withDefault) {
      assert.equal(t.egress_deg, 0);
      assert.equal(t.entity_config.centerBall.egress, 0);
      assert.equal(t.pa_exit_angle, t.pv_exit_angle);
    }
    // Omitting the key and passing [0] must produce identical seeded output.
    assert.deepEqual(withDefault, withExplicit);
  });

  it('egress cycle covers every level once per cycle length', () => {
    const levels = [-25, 0, 25];
    const trials = generateDiscTrials(12, 12345, { ...COLLIDE_CFG, egress_levels: levels });
    for (let start = 0; start + levels.length <= trials.length; start += levels.length) {
      const cycle = trials.slice(start, start + levels.length).map((t) => t.egress_deg).sort((a, b) => a - b);
      assert.deepEqual(cycle, [-25, 0, 25]);
    }
  });

  it('nonzero egress: PA and PV exit angles diverge; zero egress: identical', () => {
    const trials = generateDiscTrials(12, 12345, { ...COLLIDE_CFG, egress_levels: [-25, 0, 25] });
    for (const t of trials) {
      assert.equal(typeof t.pv_exit_angle, 'number', 'collision_only trial must exit (PV)');
      assert.equal(typeof t.pa_exit_angle, 'number', 'collision_only trial must exit (PA)');
      if (t.egress_deg === 0) {
        assert.equal(t.pa_exit_angle, t.pv_exit_angle);
      } else {
        assert.ok(
          Math.abs(t.pa_exit_angle - t.pv_exit_angle) > 1e-6,
          `egress ${t.egress_deg}deg must separate PA (${t.pa_exit_angle}) from PV (${t.pv_exit_angle})`
        );
      }
    }
  });

  it('simulated will_collide agrees with the analytic threshold check', async () => {
    const { criticalAlpha } = await import('../jspsych/src/utils/disc-geometry.js');
    const cfg = { ...BASE_CONFIG, center_ball_base_diameter: 0.06, mass_ratio_levels: [1] };
    const thresh = criticalAlpha(0.03, 0.03, cfg.arena_radius);
    const trials = generateDiscTrials(48, 12345, cfg);
    for (const t of trials) {
      assert.equal(
        t.will_collide,
        Math.abs(t.relative_angle_alpha) <= thresh,
        `sim collided=${t.will_collide} vs analytic |alpha|<=thresh for alpha=${t.relative_angle_alpha}`
      );
    }
  });
});

describe('disc distractors (Phase 4 port)', () => {
  const DIST_CFG = {
    ...BASE_CONFIG,
    center_ball_base_diameter: 0.06,
    mass_ratio_levels: [1],
    collision_only: true,
    min_alpha_deg: 2,
    distractors: { enabled: true, count: 2, diameter: 0.06, speed: 0.01, collision_enabled: false, seed_base: 777 },
  };

  it('generateDiscDistractors is deterministic and respects arena/avoid constraints', async () => {
    const { generateDiscDistractors } = await import('../jspsych/src/utils/disc-trial-generator.js');
    const opts = {
      arenaCenter: { x: 0.5, y: 0.5 },
      arenaRadius: 0.4,
      avoid: [
        { x: 0.5 + 0.4, y: 0.5, radius: 0.03 },
        { x: 0.5, y: 0.5, radius: 0.03 },
      ],
      diameter: 0.06,
      speed: 0.01,
    };
    const a = generateDiscDistractors(3, 777, opts);
    const b = generateDiscDistractors(3, 777, opts);
    assert.deepEqual(a, b);
    assert.equal(a.length, 3);
    for (const d of a) {
      const r = Math.sqrt((d.startX - 0.5) ** 2 + (d.startY - 0.5) ** 2);
      assert.ok(r <= 0.4 - 0.06, `distractor spawned too close to the rim (r=${r})`);
      for (const ref of opts.avoid) {
        const dd = Math.sqrt((d.startX - ref.x) ** 2 + (d.startY - ref.y) ** 2);
        assert.ok(dd >= (0.03 + ref.radius) * 1.5 - TOL, `distractor overlaps avoid point (d=${dd})`);
      }
      const speed = Math.sqrt(d.startVx ** 2 + d.startVy ** 2);
      assert.ok(Math.abs(speed - 0.01) < TOL, `drift speed ${speed} != configured 0.01`);
    }
  });

  it('enabling passthrough distractors changes neither main trajectories nor PA/PV', () => {
    const bare = generateDiscTrials(12, 12345, { ...DIST_CFG, distractors: null });
    const withD = generateDiscTrials(12, 12345, DIST_CFG);
    for (let i = 0; i < bare.length; i++) {
      assert.deepEqual(withD[i].entity_config.movingBall, bare[i].entity_config.movingBall);
      assert.equal(withD[i].pv_exit_angle, bare[i].pv_exit_angle);
      assert.equal(withD[i].pa_exit_angle, bare[i].pa_exit_angle);
      assert.equal(withD[i].entity_config.distractors.length, 2);
      assert.equal(withD[i].num_distractors, 2);
      assert.equal(withD[i].distractor_collision_enabled, false);
    }
  });

  it('rim reflection keeps distractors inside the arena over 1000 frames', async () => {
    const { stepDiscFrame } = await import('../jspsych/src/utils/disc-physics.js');
    const trials = generateDiscTrials(1, 12345, DIST_CFG);
    const ec = trials[0].entity_config;
    const entities = [
      new PhysicsEntity(ec.movingBall),
      new PhysicsEntity(ec.centerBall),
      ...ec.distractors.map((d) => new PhysicsEntity(d)),
    ];
    const state = { collided: false };
    const opts = { distractorCollisionEnabled: false, arenaCenter: { x: 0.5, y: 0.5 }, arenaRadius: 0.4 };
    for (let f = 0; f < 1000; f++) {
      stepDiscFrame(entities, state, opts);
      for (let d = 2; d < entities.length; d++) {
        const r = Math.sqrt((entities[d].x - 0.5) ** 2 + (entities[d].y - 0.5) ** 2);
        assert.ok(
          r <= 0.4 + 0.01,
          `frame ${f}: distractor ${d - 2} escaped the arena (r=${r.toFixed(4)})`
        );
      }
    }
  });

  it('collision_enabled: distractor-ball collision conserves momentum, no grind-through', async () => {
    const { stepDiscFrame } = await import('../jspsych/src/utils/disc-physics.js');
    // Head-on: distractor drifting right, moving ball drifting left toward it.
    const mk = (cfg) => new PhysicsEntity(cfg);
    const entities = [
      mk({ name: 'movingBall', diameter: 0.06, startX: 0.6, startY: 0.5, startVx: -0.01, startVy: 0, types: 'kinematic' }),
      mk({ name: 'centerBall', diameter: 0.06, startX: 0.5, startY: 0.9, startVx: 0, startVy: 0, types: 'kinematic' }), // parked far away
      mk({ name: 'dist_0',     diameter: 0.06, startX: 0.4, startY: 0.5, startVx: 0.01, startVy: 0, types: 'kinematic' }),
    ];
    const state = { collided: false };
    const opts = { distractorCollisionEnabled: true, arenaCenter: { x: 0.5, y: 0.5 }, arenaRadius: 0.4 };
    const pxBefore = entities[0].mass * entities[0].vx + entities[2].mass * entities[2].vx;
    let collided = false;
    // 15 frames: contact happens ~frame 7; stop well before the reflected
    // distractor reaches the rim (~frame 41), which would flip vx again.
    for (let f = 0; f < 15; f++) {
      stepDiscFrame(entities, state, opts);
      if (state.distractorContacts && state.distractorContacts.size > 0) collided = true;
    }
    assert.ok(collided, 'distractor and moving ball should have collided');
    const pxAfter = entities[0].mass * entities[0].vx + entities[2].mass * entities[2].vx;
    // Solver-parity equal-mass branch uses dot/(mag_sq + 1e-6), so momentum
    // is conserved only up to the epsilon's relative error (~3e-4) — same
    // tolerance class as the equal-mass exchange itself.
    assert.ok(Math.abs(pxAfter - pxBefore) < 5e-4, `x-momentum not conserved: ${pxBefore} -> ${pxAfter}`);
    // Equal-mass head-on exchange: velocities swap — they separate, no grind-through.
    assert.ok(entities[0].vx > 0 && entities[2].vx < 0, 'equal-mass head-on should swap directions');
  });

  it('collision_enabled is honoured; sims run under distractor dynamics', () => {
    const trialsOn = generateDiscTrials(4, 12345, {
      ...DIST_CFG,
      distractors: { ...DIST_CFG.distractors, collision_enabled: true },
    });
    // NOTE: with collision_enabled the shadow sims include the distractors:
    // a distractor can intercept the launcher or deflect the struck ball, so
    // even collision_only can end a trial with no struck-ball exit after
    // guard exhaustion (accepted as-is). Assert the flag propagates and that
    // the regime still yields exits for at least some trials.
    for (const t of trialsOn) {
      assert.equal(t.distractor_collision_enabled, true);
      assert.equal(typeof t.will_collide, 'boolean');
    }
    assert.ok(
      trialsOn.some((t) => typeof t.pv_exit_angle === 'number'),
      'no trial produced a struck-ball exit under distractor dynamics'
    );
  });
});


describe('visible_post_collision_frames (N) shuffled-cycle level', () => {
  it('default single-element N is rng-neutral: every pre-existing field is byte-for-byte identical to a baseline without the key, and N === 10 on every trial', () => {
    const withDefault = generateDiscTrials(24, 12345, BASE_CONFIG);
    const baseline = generateDiscTrials(24, 12345, { ...BASE_CONFIG });
    for (let i = 0; i < withDefault.length; i++) {
      const { visible_post_collision_frames, ...restWithDefault } = withDefault[i];
      const { visible_post_collision_frames: baselineN, ...restBaseline } = baseline[i];
      assert.deepEqual(restWithDefault, restBaseline);
      assert.equal(visible_post_collision_frames, 10);
      assert.equal(baselineN, 10);
    }
    // Explicitly passing the single-element default must match omitting the key.
    const explicit = generateDiscTrials(24, 12345, { ...BASE_CONFIG, visible_post_collision_frames_levels: [10] });
    assert.deepEqual(explicit, withDefault);
  });

  // W4 (joint-cell coverage note): this generator shuffles each *_levels axis
  // INDEPENDENTLY. With 2+ condition axes (e.g. egress_deg x
  // visible_post_collision_frames), per-axis balance is guaranteed within
  // each axis's own cycle length, but the JOINT condition cells are balanced
  // only in EXPECTATION as trial count grows — the staircase bank (Plan 03)
  // reorders and WARNS on under-covered cells but cannot manufacture
  // coverage this generator did not produce.
  it('multi-level N cycle yields full coverage of all levels and is seed-reproducible', () => {
    const levels = [0, 10, 20];
    const a = generateDiscTrials(12, 12345, { ...BASE_CONFIG, visible_post_collision_frames_levels: levels });
    const b = generateDiscTrials(12, 12345, { ...BASE_CONFIG, visible_post_collision_frames_levels: levels });
    assert.deepEqual(a, b);
    for (const t of a) {
      assert.ok(levels.includes(t.visible_post_collision_frames));
    }
    // Full coverage per cycle of 3.
    for (let start = 0; start + levels.length <= a.length; start += levels.length) {
      const cycle = a.slice(start, start + levels.length).map((t) => t.visible_post_collision_frames).sort((x, y) => x - y);
      assert.deepEqual(cycle, [0, 10, 20]);
    }
  });
});

describe('condition parameterization (alpha levels, overlap, temporal, mass)', () => {
  const COLLIDE_CFG = {
    ...BASE_CONFIG,
    center_ball_base_diameter: 0.06,
    mass_ratio_levels: [1],
    collision_only: true,
    max_exit_frames: 300,
  };

  it('alpha_levels_deg makes the off-center impact an explicit cycled factor', () => {
    const levels = [-8, -4, 4, 8];
    const trials = generateDiscTrials(8, 12345, { ...COLLIDE_CFG, alpha_levels_deg: levels });
    const degs = trials.map((t) => (t.relative_angle_alpha * 180) / Math.PI);
    for (const d of degs) {
      assert.ok(
        levels.some((l) => Math.abs(l - d) < 1e-9),
        `alpha ${d} deg is not one of the designed levels`
      );
    }
    // Full coverage per cycle of 4.
    for (let start = 0; start + levels.length <= degs.length; start += levels.length) {
      const cycle = degs.slice(start, start + levels.length).sort((a, b) => a - b);
      assert.deepEqual(cycle.map(Math.round), [-8, -4, 4, 8]);
    }
  });

  it('collision_only guarantees a struck-ball exit within max_exit_frames', () => {
    const trials = generateDiscTrials(24, 12345, COLLIDE_CFG);
    for (const t of trials) {
      assert.equal(t.will_collide, true);
      assert.equal(typeof t.pv_exit_angle, 'number', 'struck ball must exit (PV)');
      assert.ok(
        t.exit_frame !== null && t.exit_frame <= 300,
        `struck-ball exit_frame ${t.exit_frame} exceeds the 300-frame budget`
      );
    }
  });

  it('overlap levels ride on the launcher; temporal on the struck ball', () => {
    const trials = generateDiscTrials(6, 12345, {
      ...COLLIDE_CFG,
      overlap_levels: [0.75, 1, 1.25],
      temporal_levels: [0, 10],
    });
    for (const t of trials) {
      assert.equal(t.entity_config.movingBall.overlap, t.overlap);
      assert.equal(t.entity_config.centerBall.temporal, t.temporal);
      assert.ok([0.75, 1, 1.25].includes(t.overlap));
      assert.ok([0, 10].includes(t.temporal));
    }
  });

  it('temporal delay shifts collision/exit frames without changing the exit angle', () => {
    const base = generateDiscTrials(4, 999, COLLIDE_CFG);
    const delayed = generateDiscTrials(4, 999, { ...COLLIDE_CFG, temporal_levels: [15] });
    for (let i = 0; i < base.length; i++) {
      assert.equal(delayed[i].collision_frame, base[i].collision_frame + 15);
      assert.ok(Math.abs(delayed[i].pv_exit_angle - base[i].pv_exit_angle) < 1e-9);
    }
  });

  it('mass_levels sets a decoupled launcher mass override honoured by the sims', () => {
    const trials = generateDiscTrials(4, 12345, { ...COLLIDE_CFG, mass_levels: [0.5, 2] });
    for (const t of trials) {
      assert.equal(t.entity_config.movingBall.mass, t.moving_mass);
      assert.ok([0.5, 2].includes(t.moving_mass));
      // Size untouched: the override is mass-only.
      assert.equal(t.entity_config.movingBall.diameter, 0.06);
    }
    // Unequal masses change the struck ball's exit relative to equal mass.
    const equal = generateDiscTrials(4, 12345, COLLIDE_CFG);
    assert.ok(
      trials.some((t, i) => Math.abs(t.pv_exit_angle - equal[i].pv_exit_angle) > 1e-6),
      'launcher-mass override should alter at least one struck-ball exit'
    );
  });

  it('speed_levels scales the launch speed without changing the aim line', () => {
    const levels = [0.75, 1.5];
    const trials = generateDiscTrials(6, 12345, { ...COLLIDE_CFG, speed_levels: levels });
    for (const t of trials) {
      assert.ok(levels.includes(t.speed_factor));
      const { startVx, startVy } = t.entity_config.movingBall;
      const speed = Math.hypot(startVx, startVy);
      const expected = BASE_CONFIG.ball_speed * t.speed_factor;
      assert.ok(
        Math.abs(speed - expected) < 1e-12,
        `launch speed ${speed}, expected ball_speed*factor = ${expected}`
      );
    }
    // Full coverage per cycle of 2.
    for (let start = 0; start + levels.length <= trials.length; start += levels.length) {
      const cycle = trials.slice(start, start + levels.length).map((t) => t.speed_factor).sort();
      assert.deepEqual(cycle, [0.75, 1.5]);
    }
  });

  it('default speed_levels [1] is rng-neutral (trajectories unchanged)', () => {
    const a = generateDiscTrials(6, 4242, COLLIDE_CFG);
    const b = generateDiscTrials(6, 4242, { ...COLLIDE_CFG, speed_levels: [1] });
    for (let i = 0; i < a.length; i++) {
      assert.equal(b[i].relative_angle_alpha, a[i].relative_angle_alpha);
      assert.equal(b[i].speed_factor, 1);
      assert.deepEqual(b[i].entity_config.movingBall, a[i].entity_config.movingBall);
    }
  });

  it('distractor collision_levels cycles the per-trial collision condition', () => {
    const trials = generateDiscTrials(6, 12345, {
      ...COLLIDE_CFG,
      distractors: {
        enabled: true,
        count: 2,
        diameter: 0.06,
        speed: 0.01,
        collision_enabled: false, // overridden by the levels cycle
        collision_levels: [false, true],
        seed_base: 777,
      },
    });
    for (const t of trials) {
      assert.equal(t.num_distractors, 2);
      assert.equal(typeof t.distractor_collision_enabled, 'boolean');
    }
    // Full coverage per cycle of 2: each consecutive pair has one of each.
    for (let start = 0; start + 2 <= trials.length; start += 2) {
      const pair = trials.slice(start, start + 2).map((t) => t.distractor_collision_enabled);
      assert.deepEqual(pair.slice().sort(), [false, true]);
    }
  });

  it('collision_levels draws survive distractors.enabled=false (rng stream stable)', () => {
    // The cycle is consumed whether or not distractors are on, so toggling
    // enabled must not shift the main-trial rng stream. All-false levels keep
    // the shadow sims equivalent (passthrough distractors cannot touch the
    // task balls), isolating the cycle-consumption property; a true level
    // would legitimately change alpha resampling via the colliding sims.
    const base = {
      count: 2, diameter: 0.06, speed: 0.01,
      collision_enabled: false, collision_levels: [false, false, false], seed_base: 777,
    };
    const off = generateDiscTrials(6, 12345, {
      ...COLLIDE_CFG, distractors: { ...base, enabled: false },
    });
    const on = generateDiscTrials(6, 12345, {
      ...COLLIDE_CFG, distractors: { ...base, enabled: true },
    });
    for (let i = 0; i < off.length; i++) {
      assert.equal(off[i].num_distractors, 0);
      assert.equal(off[i].distractor_collision_enabled, false);
      assert.equal(on[i].spawn_index, off[i].spawn_index);
      assert.equal(on[i].spawn_jitter, off[i].spawn_jitter);
    }
  });
});
