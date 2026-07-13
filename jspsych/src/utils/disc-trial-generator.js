/**
 * disc-trial-generator.js
 *
 * Seeded runtime generation of Phase 6 radial-disc-arena trials: 12
 * jittered spawn positions, an analytically-calibrated alpha-Gaussian for a
 * config-driven target collision rate, and config-driven mass-ratio (k)
 * levels that scale the center ball's DIAMETER (not mass — see the
 * MASS-RATIO TRAP note below).
 *
 * No CSV, no Python — trials are generated entirely in JS from a seed at
 * experiment start, mirroring initial-conditions.js's entity_config shape.
 *
 * mulberry32 makeRng is duplicated verbatim from distractor-generator.js
 * (module-private there, not exported — Research Risk #6) to keep that
 * Phase-4 file at zero diff.
 */

import { spawnAngle, criticalAlpha, calibrateSigma } from './disc-geometry.js';
import { simulateDiscTrial } from './disc-physics.js';

/**
 * Mulberry32 seeded PRNG. Duplicated verbatim from distractor-generator.js
 * (private there). Returns a function that generates deterministic floats
 * in [0, 1).
 *
 * @param {number} seed - 32-bit unsigned integer seed
 * @returns {function} - PRNG function
 */
function makeRng(seed) {
  let s = seed >>> 0;
  return function () {
    s += 0x6D2B79F5;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Draw a standard-normal sample via the Box-Muller transform, using the
 * supplied seeded rng for both underlying uniforms.
 *
 * @param {function} rng - PRNG returning floats in [0, 1)
 * @returns {number} sample from N(0, 1)
 */
function gaussianSample(rng) {
  let u1 = 0;
  while (u1 === 0) u1 = rng(); // avoid log(0)
  const u2 = rng();
  return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
}

/**
 * Fisher-Yates shuffle using a seeded rng, in place.
 *
 * @param {Array} arr
 * @param {function} rng
 * @returns {Array} the same array, shuffled
 */
function shuffle(arr, rng) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}

/**
 * Generate seeded disc-mode distractor configs: grey task-irrelevant balls
 * placed uniformly inside the arena (rejection-sampled against the two task
 * balls, other distractors, and the rim) with a random drift direction at a
 * fixed speed. Disc analogue of distractor-generator.js::generateDistractors
 * (kept at zero diff — Phase 4 file discipline).
 *
 * Uses its OWN mulberry32 stream (seed), never the trial generator's — so
 * toggling distractors cannot change the main balls' seeded trajectories.
 *
 * @param {number} n - number of distractors
 * @param {number} seed - mulberry32 seed (same seed -> identical output)
 * @param {object} opts
 * @param {{x: number, y: number}} opts.arenaCenter - engine units
 * @param {number} opts.arenaRadius - engine units
 * @param {Array<{x: number, y: number, radius: number}>} opts.avoid - task-ball
 *   positions (engine units) new distractors must clear
 * @param {number} opts.diameter - distractor diameter, engine units
 * @param {number} opts.speed - drift speed, engine units/frame
 * @returns {Array<object>} PhysicsEntity param objects (name dist_0, dist_1, ...)
 */
export function generateDiscDistractors(n, seed, { arenaCenter, arenaRadius, avoid, diameter, speed }) {
  const rng = makeRng(seed);
  const radius = diameter * 0.5;
  // Placement disc: inside the rim with a one-radius margin so freshly
  // spawned distractors are not already in rim-reflection contact.
  const maxR = arenaRadius - 2 * radius;

  const placed = avoid.map((a) => ({ x: a.x, y: a.y, radius: a.radius }));
  const result = [];

  for (let i = 0; i < n; i++) {
    let x = arenaCenter.x;
    let y = arenaCenter.y;
    let attempts = 0;
    while (attempts < 200) {
      // Uniform over the placement disc via sqrt-radius sampling.
      const r = maxR * Math.sqrt(rng());
      const theta = rng() * 2 * Math.PI;
      x = arenaCenter.x + r * Math.cos(theta);
      y = arenaCenter.y + r * Math.sin(theta);
      attempts++;

      let valid = true;
      for (const ref of placed) {
        const dx = x - ref.x;
        const dy = y - ref.y;
        if (Math.sqrt(dx * dx + dy * dy) < (radius + ref.radius) * 1.5) {
          valid = false;
          break;
        }
      }
      if (valid) break;
    }

    const driftAngle = rng() * 2 * Math.PI;
    result.push({
      name: `dist_${i}`,
      startX: x,
      startY: y,
      startVx: speed * Math.cos(driftAngle),
      startVy: speed * Math.sin(driftAngle),
      diameter,
      types: 'kinematic',
    });
    placed.push({ x, y, radius });
  }

  return result;
}

/**
 * Generate numTrials seeded disc-arena trials.
 *
 * @param {number} numTrials - number of trials to generate
 * @param {number} seed      - mulberry32 seed (same seed -> identical output)
 * @param {object} discConfig - shaped like CONFIG.DISC:
 *   { arena_radius, center: {x, y}, moving_ball_diameter,
 *     center_ball_base_diameter, mass_ratio_levels, target_collision_rate,
 *     num_spawn_positions, spawn_jitter_deg, ball_speed }
 * @returns {Array<object>} array of per-trial disc params + entity_config
 */
export function generateDiscTrials(numTrials, seed, discConfig) {
  const {
    arena_radius: Rspawn,
    center = { x: 0, y: 0 },
    moving_ball_diameter: movingDiameter,
    center_ball_base_diameter: centerBaseDiameter,
    mass_ratio_levels: massRatioLevels,
    target_collision_rate: targetRate,
    num_spawn_positions: numSpawnPositions,
    spawn_jitter_deg: jitterDegMax,
    ball_speed: ballSpeed,
    collision_only: collisionOnly = false,
    min_alpha_deg: minAlphaDeg = 0,
    egress_levels: egressLevels = [0],
    distractors: distractorCfg = null,
  } = discConfig;

  const rng = makeRng(seed);

  const rMoving = movingDiameter * 0.5;
  const rCenterBase = centerBaseDiameter * 0.5;

  // alphaThreshold uses the BASE center diameter for the calibration target
  // (acceptable for the MVP per plan — per-k thresholds are a possible
  // future refinement, documented here rather than implemented).
  const alphaThreshold = criticalAlpha(rMoving, rCenterBase, Rspawn);
  const sigma = calibrateSigma(targetRate, alphaThreshold);

  const jitterMaxRad = (jitterDegMax * Math.PI) / 180;

  // Coordinate note (RESEARCH decision 3): engine [0,1] space; arena centre
  // = engine (0.5, 0.5) = norm (0, 0). discConfig.center is norm-centred.
  const centerEngineX = center.x + 0.5;
  const centerEngineY = center.y + 0.5;

  // Shuffled-cycle helpers guarantee full coverage of spawn positions (and
  // mass-ratio levels) once per block, while still being rng-driven and
  // deterministic from the seed.
  let spawnOrder = [];
  let spawnPos = 0;
  function nextSpawnIndex() {
    if (spawnPos >= spawnOrder.length) {
      spawnOrder = shuffle(
        Array.from({ length: numSpawnPositions }, (_, i) => i),
        rng
      );
      spawnPos = 0;
    }
    return spawnOrder[spawnPos++];
  }

  let massOrder = [];
  let massPos = 0;
  function nextMassRatioK() {
    if (massPos >= massOrder.length) {
      massOrder = shuffle([...massRatioLevels], rng);
      massPos = 0;
    }
    return massOrder[massPos++];
  }

  // False-egress cycle. With the default single level [0], shuffle of a
  // 1-element array consumes NO rng draws, so seeded output is bit-identical
  // to the pre-egress generator — enabling egress is a pure opt-in.
  let egressOrder = [];
  let egressPos = 0;
  function nextEgressDeg() {
    if (egressPos >= egressOrder.length) {
      egressOrder = shuffle([...egressLevels], rng);
      egressPos = 0;
    }
    return egressOrder[egressPos++];
  }

  const trials = [];

  for (let t = 0; t < numTrials; t++) {
    const spawnIndex = nextSpawnIndex();
    const spawnJitter = (rng() * 2 - 1) * jitterMaxRad;
    // collision_only: rejection-sample alpha from the same calibrated
    // Gaussian until it falls inside the collision threshold, so every trial
    // collides while the WITHIN-threshold alpha distribution is unchanged.
    // A min_alpha_deg floor excludes near-head-on hits: at equal mass a
    // (near-)head-on collision transfers (nearly) all momentum to the center
    // ball, leaving the moving ball too slow to reach the rim — the go-cue
    // waits on exit capture, so such trials would hang. Deterministic from
    // the seed (the rng sequence is consumed identically on every run).
    // Bounded: P(accept) ~= target_collision_rate minus the floor sliver, so
    // the expected resample count is ~1/rate.
    const minAlphaRad = (minAlphaDeg * Math.PI) / 180;
    let relativeAngleAlpha = gaussianSample(rng) * sigma;
    if (collisionOnly) {
      const accepted = (a) =>
        Math.abs(a) <= alphaThreshold && Math.abs(a) >= minAlphaRad;
      let guard = 0;
      while (!accepted(relativeAngleAlpha) && guard < 1000) {
        relativeAngleAlpha = gaussianSample(rng) * sigma;
        guard++;
      }
      if (guard >= 1000) {
        // Pathological config (empty acceptance band); clamp rather than hang.
        relativeAngleAlpha =
          Math.sign(relativeAngleAlpha || 1) *
          Math.min(Math.max(Math.abs(relativeAngleAlpha), minAlphaRad), alphaThreshold);
      }
    }
    const massRatioK = nextMassRatioK();
    const egressDeg = nextEgressDeg();

    const spawnBase = spawnAngle(spawnIndex, numSpawnPositions, spawnJitter);

    const startX = centerEngineX + Rspawn * Math.cos(spawnBase);
    const startY = centerEngineY + Rspawn * Math.sin(spawnBase);

    // Inward-radial direction, rotated by alpha (impact-parameter offset).
    const inwardAngle = spawnBase + Math.PI;
    const aimAngle = inwardAngle + relativeAngleAlpha;
    const startVx = ballSpeed * Math.cos(aimAngle);
    const startVy = ballSpeed * Math.sin(aimAngle);

    // MASS-RATIO TRAP: scale DIAMETER by sqrt(k); do NOT set a `mass`
    // override. PhysicsEntity's constructor derives mass = density *
    // diameter^2, so the relative mass ratio between two k levels ends up
    // equal to k automatically, without decoupling mass from size (the
    // opposite of rect mode's explicit post-construction mass override).
    const centerDiameter = centerBaseDiameter * Math.sqrt(massRatioK);

    const entity_config = {
      movingBall: {
        name: 'movingBall',
        diameter: movingDiameter,
        startX,
        startY,
        startVx,
        startVy,
        types: 'kinematic',
        egress: egressDeg,
      },
      centerBall: {
        name: 'centerBall',
        diameter: centerDiameter,
        startX: centerEngineX,
        startY: centerEngineY,
        startVx: 0,
        startVy: 0,
        types: 'kinematic',
      },
    };

    // Distractors (Phase 4 port): seeded per trial from a SEPARATE rng
    // stream (seed_base + t), so enabling/disabling them never perturbs the
    // main trial rng sequence above.
    const distractorsEnabled = !!(distractorCfg && distractorCfg.enabled && distractorCfg.count > 0);
    const distractorCollisionEnabled = distractorsEnabled && !!distractorCfg.collision_enabled;
    if (distractorsEnabled) {
      entity_config.distractors = generateDiscDistractors(
        distractorCfg.count,
        (distractorCfg.seed_base ?? 0) + t,
        {
          arenaCenter: { x: centerEngineX, y: centerEngineY },
          arenaRadius: Rspawn,
          avoid: [
            { x: startX, y: startY, radius: rMoving },
            { x: centerEngineX, y: centerEngineY, radius: centerDiameter * 0.5 },
          ],
          diameter: distractorCfg.diameter,
          speed: distractorCfg.speed,
        }
      );
    }

    // Shadow simulations (production stepDiscFrame physics, headless):
    //   PV = displayed run, configured egress — physics-VIOLATING when
    //        egress != 0; this is what the participant will see live.
    //   PA = physics-ALIGNED reference, egress forced to 0.
    // PA == PV whenever egressDeg is 0, so the bias interpolation in
    // feedback-trial.js collapses to PV exactly as before the manipulation.
    // When distractor collisions are enabled the sims include the
    // distractors (they can deflect the task balls); passthrough
    // distractors are skipped — they cannot alter the exit.
    const simOpts = {
      arenaCenter: { x: centerEngineX, y: centerEngineY },
      arenaRadius: Rspawn,
      distractorCollisionEnabled,
    };
    const pvSim = simulateDiscTrial(entity_config, { ...simOpts });
    const paSim = egressDeg === 0
      ? pvSim
      : simulateDiscTrial(entity_config, { ...simOpts, egressOverride: 0 });

    trials.push({
      spawn_index: spawnIndex,
      spawn_jitter: spawnJitter,
      relative_angle_alpha: relativeAngleAlpha,
      mass_ratio_k: massRatioK,
      egress_deg: egressDeg,
      num_distractors: distractorsEnabled ? distractorCfg.count : 0,
      distractor_collision_enabled: distractorCollisionEnabled,
      // will_collide comes from the simulated run (exact), which agrees with
      // the analytic |alpha| <= threshold check for equal-size straight-line
      // approaches but stays correct if geometry assumptions change.
      will_collide: pvSim.collided,
      pv_exit_angle: pvSim.exit_angle,
      pa_exit_angle: paSim.exit_angle,
      collision_frame: pvSim.collision_frame,
      exit_frame: pvSim.exit_frame,
      entity_config,
    });
  }

  return trials;
}
