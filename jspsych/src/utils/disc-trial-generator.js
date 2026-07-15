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
    max_exit_frames: maxExitFrames = 600,
    alpha_levels_deg: alphaLevelsDeg = null,
    egress_levels: egressLevels = [0],
    overlap_levels: overlapLevels = [1],
    temporal_levels: temporalLevels = [0],
    mass_levels: massLevels = null,
    speed_levels: speedLevels = [1],
    distractors: distractorCfg = null,
    visible_post_collision_frames_levels: nVisLevels = [10],
    occlusion_fraction: occlusionFraction = null,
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

  // Shuffled-cycle factory for the per-trial manipulation levels. A
  // single-element level array consumes NO rng draws (Fisher-Yates on one
  // element is a no-op), so every neutral default is rng-neutral — enabling
  // a manipulation is a pure opt-in.
  function makeCycle(levels) {
    let order = [];
    let pos = 0;
    return function next() {
      if (pos >= order.length) {
        order = shuffle([...levels], rng);
        pos = 0;
      }
      return order[pos++];
    };
  }

  const nextMassRatioK = makeCycle(massRatioLevels);
  const nextEgressDeg = makeCycle(egressLevels);
  const nextOverlap = makeCycle(overlapLevels);
  const nextTemporal = makeCycle(temporalLevels);
  const nextMovingMass = Array.isArray(massLevels) && massLevels.length > 0
    ? makeCycle(massLevels)
    : null;
  const nextSpeedFactor = makeCycle(speedLevels);
  // Per-trial distractor-collision condition (rect metadata
  // distractor_collision parity). Drawn every trial once configured — even
  // when distractors are disabled — so toggling distractors.enabled never
  // shifts the main rng stream.
  const nextDistractorCollision =
    distractorCfg && Array.isArray(distractorCfg.collision_levels) && distractorCfg.collision_levels.length > 0
      ? makeCycle(distractorCfg.collision_levels)
      : null;
  const nextAlphaLevelRad = Array.isArray(alphaLevelsDeg) && alphaLevelsDeg.length > 0
    ? makeCycle(alphaLevelsDeg.map((d) => (d * Math.PI) / 180))
    : null;
  // Phase 7: visible_post_collision_frames (N) condition — appended AFTER
  // every existing cycle constructor above so a single-element default
  // ([10]) is rng-neutral (Fisher-Yates on one element draws zero rng
  // calls), keeping every currently-generated trial byte-for-byte
  // unchanged. NOT the occlusion_ms wall-clock trigger (Pitfall 1) — that
  // field lives separately in CONFIG.DISC.occlusion_ms and is consumed by
  // Plan 05's plugin branch, not here.
  const nextVisibleFrames = makeCycle(nVisLevels);

  const trials = [];

  const minAlphaRad = (minAlphaDeg * Math.PI) / 180;

  for (let t = 0; t < numTrials; t++) {
    const spawnIndex = nextSpawnIndex();
    const spawnJitter = (rng() * 2 - 1) * jitterMaxRad;
    const massRatioK = nextMassRatioK();
    const egressDeg = nextEgressDeg();
    const overlapLevel = nextOverlap();
    const temporalFrames = nextTemporal();
    const movingMass = nextMovingMass ? nextMovingMass() : null;
    const speedFactor = nextSpeedFactor();

    const spawnBase = spawnAngle(spawnIndex, numSpawnPositions, spawnJitter);
    const startX = centerEngineX + Rspawn * Math.cos(spawnBase);
    const startY = centerEngineY + Rspawn * Math.sin(spawnBase);

    // MASS-RATIO TRAP: scale DIAMETER by sqrt(k) — PhysicsEntity's
    // constructor derives mass = density * diameter^2, so the relative mass
    // ratio between two k levels equals k automatically (size+mass
    // coupled). The separate mass_levels condition instead sets an explicit
    // `mass` on the LAUNCHER, applied post-construction (rect parity) and
    // DECOUPLED from size.
    const centerDiameter = centerBaseDiameter * Math.sqrt(massRatioK);

    // Distractors (Phase 4 port): seeded per trial from a SEPARATE rng
    // stream (seed_base + t), so enabling/disabling them never perturbs the
    // main trial rng sequence above. Built once per trial — alpha resampling
    // below reuses the same layout.
    const distractorsEnabled = !!(distractorCfg && distractorCfg.enabled && distractorCfg.count > 0);
    const collisionThisTrial = nextDistractorCollision
      ? !!nextDistractorCollision()
      : !!(distractorCfg && distractorCfg.collision_enabled);
    const distractorCollisionEnabled = distractorsEnabled && collisionThisTrial;
    const distractorConfigs = distractorsEnabled
      ? generateDiscDistractors(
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
        )
      : null;

    // entity_config for a candidate alpha. Manipulation placement follows
    // the rect conventions (initial-conditions.js): the LAUNCHER carries
    // overlap + the decoupled mass override; the STRUCK CENTER BALL carries
    // egress + temporal.
    const makeEntityConfig = (alphaRad) => {
      // Inward-radial direction, rotated by alpha (impact-parameter offset).
      // speedFactor scales the launch speed only — the trajectory LINE (and
      // therefore the collision geometry / alpha calibration) is unchanged.
      const aimAngle = spawnBase + Math.PI + alphaRad;
      const launchSpeed = ballSpeed * speedFactor;
      const ec = {
        movingBall: {
          name: 'movingBall',
          diameter: movingDiameter,
          startX,
          startY,
          startVx: launchSpeed * Math.cos(aimAngle),
          startVy: launchSpeed * Math.sin(aimAngle),
          types: 'kinematic',
          overlap: overlapLevel,
          ...(movingMass != null && { mass: movingMass }),
        },
        centerBall: {
          name: 'centerBall',
          diameter: centerDiameter,
          startX: centerEngineX,
          startY: centerEngineY,
          startVx: 0,
          startVy: 0,
          types: 'kinematic',
          egress: egressDeg,
          temporal: temporalFrames,
        },
      };
      if (distractorConfigs) ec.distractors = distractorConfigs;
      return ec;
    };

    // Shadow-sim options (production stepDiscFrame physics, headless).
    // maxFrames doubles as the struck-ball exit BUDGET: exit_frame is null
    // when the center ball cannot reach the rim within max_exit_frames.
    const simOpts = {
      arenaCenter: { x: centerEngineX, y: centerEngineY },
      arenaRadius: Rspawn,
      distractorCollisionEnabled,
      maxFrames: maxExitFrames + temporalFrames,
    };

    // ── Alpha selection ───────────────────────────────────────────────────
    // Explicit alpha_levels_deg: the off-center impact angle is a designed
    // factor — take the next level verbatim (no resampling; will_collide /
    // exit_frame report what the level actually produces).
    // Gaussian mode: draw from the calibrated Gaussian; with collision_only,
    // reject until (a) |alpha| passes the analytic threshold/floor
    // pre-filter, and (b) the SIMULATED struck center ball exits the arena
    // within the max_exit_frames budget — glancing hits transfer too little
    // momentum and would leave the go-cue waiting indefinitely.
    let relativeAngleAlpha;
    let entity_config;
    let pvSim;
    if (nextAlphaLevelRad) {
      relativeAngleAlpha = nextAlphaLevelRad();
      entity_config = makeEntityConfig(relativeAngleAlpha);
      pvSim = simulateDiscTrial(entity_config, { ...simOpts });
    } else {
      const analyticOk = (a) =>
        Math.abs(a) <= alphaThreshold && Math.abs(a) >= minAlphaRad;
      let guard = 0;
      for (;;) {
        relativeAngleAlpha = gaussianSample(rng) * sigma;
        guard++;
        if (collisionOnly && !analyticOk(relativeAngleAlpha) && guard < 1000) {
          continue; // cheap pre-filter before paying for a simulation
        }
        entity_config = makeEntityConfig(relativeAngleAlpha);
        pvSim = simulateDiscTrial(entity_config, { ...simOpts });
        if (!collisionOnly) break;
        if (pvSim.exit_frame !== null) break; // struck ball exits in budget
        if (guard >= 1000) break; // pathological config; accept rather than hang
      }
    }

    // PA = physics-ALIGNED reference: the same trial with the struck ball's
    // egress forced to 0. PA == PV whenever egressDeg is 0, so the bias
    // interpolation in feedback-trial.js collapses to PV exactly.
    const paSim = egressDeg === 0
      ? pvSim
      : simulateDiscTrial(entity_config, { ...simOpts, egressOverride: 0 });

    // Drawn last (after every other rng-consuming draw this trial) so a
    // single-element default never perturbs the existing rng sequence.
    const visiblePostCollisionFrames = nextVisibleFrames();

    // Fraction-of-path occlusion (rect OCCLUSION.fraction analogue): when
    // occlusion_fraction is set, the visible window is computed per trial
    // from the SIMULATED post-collision path (collision_frame -> exit_frame),
    // so it self-adjusts to ball_speed, speed_factor, and the runtime
    // (DVA-sized) arena radius. The levels draw above still runs so toggling
    // this knob never shifts the main rng stream; the drawn level is the
    // fallback for trials with no simulated exit (no collision, or the
    // max_exit_frames budget was exceeded).
    const visibleFrames =
      occlusionFraction != null &&
      pvSim.collision_frame !== null &&
      pvSim.exit_frame !== null
        ? Math.round(occlusionFraction * (pvSim.exit_frame - pvSim.collision_frame))
        : visiblePostCollisionFrames;

    trials.push({
      spawn_index: spawnIndex,
      spawn_jitter: spawnJitter,
      relative_angle_alpha: relativeAngleAlpha,
      mass_ratio_k: massRatioK,
      egress_deg: egressDeg,
      overlap: overlapLevel,
      temporal: temporalFrames,
      moving_mass: movingMass,
      speed_factor: speedFactor,
      num_distractors: distractorsEnabled ? distractorCfg.count : 0,
      distractor_collision_enabled: distractorCollisionEnabled,
      // will_collide comes from the simulated run (exact); exit angles are
      // the STRUCK CENTER BALL's rim exits (Michotte launching semantics).
      will_collide: pvSim.collided,
      pv_exit_angle: pvSim.exit_angle,
      pa_exit_angle: paSim.exit_angle,
      collision_frame: pvSim.collision_frame,
      exit_frame: pvSim.exit_frame,
      visible_post_collision_frames: visibleFrames,
      entity_config,
    });
  }

  return trials;
}
