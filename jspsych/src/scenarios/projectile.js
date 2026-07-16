/**
 * scenarios/projectile.js
 *
 * Phase 10 scenario descriptor: the Projectile / Falling paired-rollout
 * generator (PROJ-01, PROJ-02, PROJ-03, PROJ-04, PROJ-05).
 *
 * generate() calls the SAME parameterized simulateProjectileTrial (10-01,
 * utils/projectile-physics.js) TWICE per trial: once with neutralTheta
 * (gravity_mult:1, drag_mult:1, drift_accel:0) to produce the ground-truth
 * (G) rollout, and once with the trial's actualTheta to produce the
 * displayed, physics-violating (V) rollout. Because x1 is lossless and
 * drift_accel=0 is proven exact (10-01), G reproduces an entirely-
 * unmodified rollout bit-for-bit — there is no `theta===0 ? reuse : resim`
 * shortcut anywhere in this file.
 *
 * entity_config carries BASE (unmultiplied) realGravity/drag values. The
 * theta mults are applied in exactly ONE place: inside
 * simulateProjectileTrial (10-01's contract). Baking a mult into
 * entity_config here would double-apply it — never do that.
 *
 * Ground-plane landing (PROJ-04): unlike Bouncing (which forces
 * boundary.catch_side = null so no wall ever catches), Projectile's
 * boundary.catch_side is 'down' — the ball MUST reach the ground catch.
 * This file SIMULATES-THEN-DERIVES end_frame from G's OWN landing frame
 * (kinematics-derived, mirroring bounce.js's classifyBounceWindow — NOT a
 * fixed window) and throws loudly (expected-vs-actual) if G never catches,
 * the INVERSE of bounce.js's no-catch guard (bounce requires NO catch;
 * projectile REQUIRES one).
 *
 * Occlusion is frame-index-gated (registry occlusion convention, never a
 * live per-frame flag): cutoff_index === occlusion_onset_frame, so
 * drift_accel's onset coincides exactly with occlusion onset (PROJ-05) —
 * the violation manifests entirely behind the occluder. occlusion_onset_frame/
 * end_frame/cutoff_index are plain integer fields on every trial row,
 * consumed verbatim by 10-02's live loop and trial-node payload.
 *
 * See scenarios/registry.js for the single-source-of-truth contract this
 * descriptor participates in (SCEN-01/02/05/08) and for the "frame-index
 * condition, never a live occlusion flag" convention (Pitfall 3) this
 * generator and 10-01's stepper both follow.
 */

import { simulateProjectileTrial, stepProjectileFrame } from '../utils/projectile-physics.js';
import { buildBounceEntities, renderBounceFrame, isClickInArena } from '../utils/scenario-arena.js';

/**
 * Mulberry32 seeded PRNG. Duplicated VERBATIM from disc-trial-generator.js
 * (module-private there, not exported) — own decoupled stream, never
 * CONFIG.DISC.seed or any other scenario's rng (Pitfall 4).
 *
 * @param {number} seed - 32-bit unsigned integer seed
 * @returns {function(): number} PRNG returning deterministic floats in [0, 1)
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
 * Fisher-Yates shuffle using a seeded rng, in place. Duplicated VERBATIM
 * from disc-trial-generator.js.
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
 * Path-length integral (sum of per-frame Euclidean step lengths, NOT the
 * chord) over the closed frame-index window [onsetFrame, endFrame].
 * Duplicated/adapted from bounce.js's occludedPathLength.
 *
 * @param {Array<{x: number, y: number}>} pathPositions
 * @param {number} onsetFrame
 * @param {number} endFrame
 * @returns {number}
 */
function occludedPathLength(pathPositions, onsetFrame, endFrame) {
  let dist = 0;
  for (let f = onsetFrame; f < endFrame; f++) {
    const a = pathPositions[f - 1];
    const b = pathPositions[f];
    if (!a || !b) continue;
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    dist += Math.sqrt(dx * dx + dy * dy);
  }
  return dist;
}

/**
 * Generate numTrials seeded Projectile trials: a paired ground-truth (G) /
 * violation (V) rollout per trial from ONE parameterized function
 * (simulateProjectileTrial), with end_frame kinematics-derived from G's own
 * ground-catch landing frame and cutoff_index === occlusion_onset_frame
 * (PROJ-05).
 *
 * @param {number} numTrials - number of trials to generate
 * @param {number} seed      - mulberry32 seed (same seed -> identical output)
 * @param {object} projectileConfig - shaped like CONFIG.SCENARIOS.projectile
 * @returns {Array<object>} array of per-trial theta/occlusion fields + entity_config
 */
export function generate(numTrials, seed, projectileConfig) {
  const {
    gravity_mult_levels: gravityMultLevels = [1],
    drag_mult_levels: dragMultLevels = [1],
    drift_accel_levels: driftAccelLevels = [0],
    base_gravity: baseGravity = 9.8,
    base_drag: baseDrag = 2.0,
    base_restitution: baseRestitution = 0.75,
    ball_diameter: ballDiameter = 0.08,
    ball_start: ballStart = { x: 0.2, y: 0.9, vx: 0.03, vy: 0.0 },
    ground_catch_side: groundCatchSide = 'down',
    occlusion_onset_frames: occlusionOnsetFrames = 15,
    max_frames: maxFrames = 120,
  } = projectileConfig ?? {};

  const occlusionOnsetFrame = occlusionOnsetFrames;
  if (!(Number.isInteger(occlusionOnsetFrame) && Number.isInteger(maxFrames) && occlusionOnsetFrame > 0 && occlusionOnsetFrame < maxFrames)) {
    throw new Error(
      `projectile.generate: expected integer 0 < occlusion_onset_frames < max_frames, got occlusion_onset_frames=${occlusionOnsetFrame}, max_frames=${maxFrames}`
    );
  }

  const rng = makeRng(seed);

  // Shuffled-cycle helper (disc-trial-generator.js/bounce.js parity):
  // guarantees full coverage of each manipulation level once per block,
  // seed-deterministic. A single-element level array consumes NO rng draws
  // (Fisher-Yates on one element is a no-op) — every neutral default is
  // rng-neutral.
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

  const nextGravityMult = makeCycle(gravityMultLevels);
  const nextDragMult = makeCycle(dragMultLevels);
  const nextDriftAccel = makeCycle(driftAccelLevels);

  const neutralTheta = { gravity_mult: 1, drag_mult: 1, drift_accel: 0 };
  const cutoff_index = occlusionOnsetFrame;

  const trials = [];

  for (let idx = 0; idx < numTrials; idx++) {
    const gravity_mult = nextGravityMult();
    const drag_mult = nextDragMult();
    const drift_accel = nextDriftAccel();
    const actualTheta = { gravity_mult, drag_mult, drift_accel };

    const entity_config = {
      ball: {
        name: 'ball',
        diameter: ballDiameter,
        startX: ballStart.x,
        startY: ballStart.y,
        startVx: ballStart.vx,
        startVy: ballStart.vy,
        types: 'dynamic',
        restitution: baseRestitution,
        realGravity: baseGravity,
        drag: baseDrag,
      },
      boundary: {
        name: 'boundary',
        restitution: baseRestitution,
        catch_side: groundCatchSide,
      },
    };

    // SIMULATE-THEN-DERIVE: run G against the maxFrames search budget and
    // require a genuine ground catch — projectile's whole premise is a
    // ball that lands, the INVERSE of bounce.js's no-catch guard.
    let G = simulateProjectileTrial(entity_config, neutralTheta, { maxFrames, cutoffIndex: cutoff_index });
    if (!G.sawCatch) {
      throw new Error(
        `projectile.generate: expected the ground-truth (G) rollout to reach the ground catch within max_frames (sawCatch must be true), got sawCatch=false for trial ${idx} (entity_config/ball_start/base_gravity may need tuning). max_frames=${maxFrames}`
      );
    }
    const end_frame = G.landingFrame;
    if (!(occlusionOnsetFrame > 0 && occlusionOnsetFrame < end_frame && end_frame <= maxFrames)) {
      throw new Error(
        `projectile.generate: expected 0 < occlusion_onset_frame < end_frame <= max_frames, got occlusion_onset_frame=${occlusionOnsetFrame}, end_frame=${end_frame}, max_frames=${maxFrames} for trial ${idx}`
      );
    }

    // Re-simulate G truncated to end_frame (deterministic — same
    // entities/theta, so this is an exact-prefix re-run, not a re-roll) so
    // G.final reflects the ball's position AT end_frame, matching V's
    // semantics below.
    G = simulateProjectileTrial(entity_config, neutralTheta, { maxFrames: end_frame, cutoffIndex: cutoff_index });

    // V uses the SAME entity_config with actualTheta — the paired rollout's
    // visible pre-occlusion history is identical to G's by construction
    // (same entities, same starting conditions) — simulated over this
    // trial's own derived end_frame.
    const V = simulateProjectileTrial(entity_config, actualTheta, { maxFrames: end_frame, cutoffIndex: cutoff_index });

    const occluded_distance = occludedPathLength(G.path_positions, occlusionOnsetFrame, end_frame);

    trials.push({
      gravity_mult,
      drag_mult,
      drift_accel,
      occlusion_onset_frame: occlusionOnsetFrame,
      end_frame,
      cutoff_index,
      entity_config,
      // V is what the participant SEES (physics-violating, displayed);
      // G is the physics-ALIGNED ground truth (bounce.js pv/pa endpoint
      // semantics, mirrored here for x/y landing endpoints).
      pv_endpoint: V.final,
      pa_endpoint: G.final,
      occluded_distance,
    });
  }

  return trials;
}

export const projectile = {
  // Which physics generator produces this scenario's trials.
  generate,

  // Render/response surface this scenario runs on (see CONFIG.ARENA_MODE) —
  // Projectile reuses the rect-arena canvas/black-background state machine,
  // same as Bouncing.
  arena: 'rect',

  // Reuses Bouncing's arena delegate UNCHANGED (utils/scenario-arena.js,
  // Plan 09-02) — buildBounceEntities/renderBounceFrame/isClickInArena are
  // generic despite the "Bounce" names (free-2D-click, black background,
  // dynamic-entity construction).
  delegate: { buildBounceEntities, renderBounceFrame, isClickInArena },

  // Plan 10-02: registry-resolved per-frame stepper for the live loop's
  // delegate branch (physics-trial.js). stepProjectileFrame(entities, theta,
  // frameIndex, cutoffIndex) applies the occlusion-gated drift_accel nudge.
  stepFrame: stepProjectileFrame,

  thetaKeys: ['gravity_mult', 'drag_mult', 'drift_accel'],
  neutralTheta: { gravity_mult: 1, drag_mult: 1, drift_accel: 0 },

  // The Projectile arena has no side/vert walls to bounce off in its
  // intended use (the ball falls to a ground catch) — distinct from
  // Bouncing's true, proven per-scenario, not a shared global flag.
  reject_wall_bounces: false,
};
