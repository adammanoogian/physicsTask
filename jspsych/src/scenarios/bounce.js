/**
 * scenarios/bounce.js
 *
 * Phase 9 scenario descriptor: the Bouncing paired-rollout generator
 * (BNCE-01, BNCE-03, BNCE-05).
 *
 * generate() calls the SAME parameterized simulateBounceTrial (09-01,
 * utils/bounce-physics.js) TWICE per trial: once with neutralTheta
 * (restitution_mult:1, gravity_mult:1, reflection_deg:0) to produce the
 * ground-truth (G) rollout, and once with the trial's actualTheta to
 * produce the displayed, physics-violating (V) rollout. Because x1 is
 * lossless and reflection_deg=0 is proven exact (09-01), G reproduces an
 * entirely-unmodified rollout bit-for-bit — there is no
 * `theta===0 ? reuse : resim` shortcut anywhere in this file.
 *
 * entity_config carries BASE (unmultiplied) restitution/realGravity values.
 * The theta mults are applied in exactly ONE place: inside
 * simulateBounceTrial (09-01's contract). Baking a mult into entity_config
 * here would double-apply it — never do that.
 *
 * Bounce count (0/1/2) is a controlled difficulty level (Smith & Vul
 * design), not an unlogged emergent property: this file SIMULATES-THEN-
 * CLASSIFIES G's rollout, counting side/vert collision frames inside the
 * occlusion window, and reject-and-resamples (guard < 1000, disc
 * collision_only precedent) until G's count matches the trial's drawn
 * bounce_count_target — accepting the last attempt on guard exhaustion
 * (same precedent).
 *
 * Occlusion is frame-index-gated (registry occlusion convention, never a
 * live per-frame flag): occlusion_onset_frame/end_frame are plain integer
 * fields on every trial row, derived once from config (N frames after
 * trial start / the rollout's final frame) — the SAME window the BNCE-05
 * columns below are computed over, consumed verbatim by 09-04's live loop
 * and 09-05's trial-node payload.
 *
 * DELIBERATE, DOCUMENTED generalization (09-RESEARCH.md Open Q1):
 * gravity_mult / types:'dynamic' Bouncing goes beyond a strictly
 * gravity-free Smith & Vul replication, mirroring the Phase 6 disc-arena
 * precedent of extending past a literal paradigm port. Not a blocker.
 *
 * See scenarios/registry.js for the single-source-of-truth contract this
 * descriptor participates in (SCEN-01/02/05/08).
 */

import { simulateBounceTrial, stepBounceFrame } from '../utils/bounce-physics.js';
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
 * Count side/vert collision frames within the closed frame-index window
 * [onsetFrame, endFrame] (1-indexed, matching simulateBounceTrial's own
 * frame numbering: frames[i] is the state AFTER stepping frame i+1).
 *
 * @param {Array<{collision_flag: string|null}>} frames
 * @param {number} onsetFrame
 * @param {number} endFrame
 * @returns {number}
 */
function countBouncesInWindow(frames, onsetFrame, endFrame) {
  let count = 0;
  for (let f = onsetFrame; f <= endFrame; f++) {
    const frame = frames[f - 1];
    if (!frame) continue;
    if (frame.collision_flag === 'side' || frame.collision_flag === 'vert') count += 1;
  }
  return count;
}

// Frames of visible motion kept AFTER the bounce_count_target-th bounce (or
// after the onset frame, for a target of 0) before the rollout is cut off —
// module-private (not config-exposed): a small kinematics buffer, not a
// design-level manipulation knob.
const OCCLUSION_TAIL_FRAMES = 15;

/**
 * SIMULATE-THEN-CLASSIFY (research Open Q2 resolution): derive this trial's
 * end_frame directly from G's OWN kinematics rather than testing a fixed
 * window — under constant gravity, a fixed-length window can almost never
 * land on EXACTLY 0 bounces (the ball eventually falls to the floor
 * regardless of window length), so end_frame is instead placed just past the
 * bounce_count_target-th post-onset bounce (or just past onset itself for a
 * target of 0), which the resulting window is then verified to satisfy.
 *
 * @param {Array<{collision_flag: string|null}>} frames - G's frames (a
 *   maxFrames-budget rollout; the caller reject-and-resamples if this
 *   returns null)
 * @param {number} onsetFrame
 * @param {number} bounceCountTarget
 * @returns {{endFrame: number, numBounces: number}|null} null when this
 *   attempt cannot satisfy bounceCountTarget within the simulated budget
 */
function classifyBounceWindow(frames, onsetFrame, bounceCountTarget) {
  const postOnsetBounceFrames = [];
  for (let i = 0; i < frames.length; i++) {
    const flag = frames[i].collision_flag;
    if (flag !== 'side' && flag !== 'vert') continue;
    const frameNum = i + 1;
    if (frameNum >= onsetFrame) postOnsetBounceFrames.push(frameNum);
  }

  let candidateEnd;
  if (bounceCountTarget === 0) {
    candidateEnd = onsetFrame + OCCLUSION_TAIL_FRAMES;
  } else {
    if (postOnsetBounceFrames.length < bounceCountTarget) return null; // not enough bounces in the simulated budget
    candidateEnd = postOnsetBounceFrames[bounceCountTarget - 1] + OCCLUSION_TAIL_FRAMES;
  }
  if (candidateEnd > frames.length) return null; // tail runs past the simulated budget

  const numBounces = postOnsetBounceFrames.filter((f) => f <= candidateEnd).length;
  if (numBounces !== bounceCountTarget) return null; // an extra bounce landed inside the tail buffer

  return { endFrame: candidateEnd, numBounces };
}

/**
 * Path-length integral (sum of per-frame Euclidean step lengths, NOT the
 * chord) over the closed frame-index window [onsetFrame, endFrame].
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
 * Draw a ball start condition for one resample attempt. The FIRST attempt
 * (guard===0) uses the config's base ball_start verbatim; every resample
 * attempt jitters the launch ANGLE (keeping the configured speed) via the
 * trial's own rng stream, so reject-and-resample can actually explore
 * different bounce counts.
 *
 * @param {{x:number,y:number,vx:number,vy:number}} ballStart
 * @param {function(): number} rng
 * @param {number} guard - attempt index (0 = first attempt)
 * @returns {{x:number,y:number,vx:number,vy:number}}
 */
function drawBallStart(ballStart, rng, guard) {
  if (guard === 0) return { ...ballStart };
  const speed = Math.sqrt(ballStart.vx ** 2 + ballStart.vy ** 2);
  const angle = rng() * 2 * Math.PI;
  return {
    x: ballStart.x,
    y: ballStart.y,
    vx: speed * Math.cos(angle),
    vy: speed * Math.sin(angle),
  };
}

/**
 * Generate numTrials seeded Bouncing trials: a paired ground-truth (G) /
 * violation (V) rollout per trial from ONE parameterized function
 * (simulateBounceTrial), with bounce count (0/1/2) a controlled level.
 *
 * @param {number} numTrials - number of trials to generate
 * @param {number} seed      - mulberry32 seed (same seed -> identical output)
 * @param {object} bounceConfig - shaped like CONFIG.SCENARIOS.bounce
 * @returns {Array<object>} array of per-trial theta/BNCE-05 fields + entity_config
 */
export function generate(numTrials, seed, bounceConfig) {
  const {
    restitution_mult_levels: restitutionMultLevels = [1],
    reflection_deg_levels: reflectionDegLevels = [0],
    gravity_mult_levels: gravityMultLevels = [1],
    bounce_count_levels: bounceCountLevels = [0, 1, 2],
    base_restitution: baseRestitution = 0.75,
    base_gravity: baseGravity = 9.8,
    base_boundary_restitution: baseBoundaryRestitution = 0.75,
    ball_diameter: ballDiameter = 0.08,
    ball_start: ballStart = { x: 0.5, y: 0.5, vx: 0.03, vy: 0.02 },
    occlusion_onset_frames: occlusionOnsetFrames = 20,
    max_frames: maxFrames = 300,
  } = bounceConfig ?? {};

  const occlusionOnsetFrame = occlusionOnsetFrames;
  if (!(Number.isInteger(occlusionOnsetFrame) && Number.isInteger(maxFrames) && occlusionOnsetFrame > 0 && occlusionOnsetFrame < maxFrames)) {
    throw new Error(
      `bounce.generate: expected integer 0 < occlusion_onset_frames < max_frames, got occlusion_onset_frames=${occlusionOnsetFrame}, max_frames=${maxFrames}`
    );
  }

  const rng = makeRng(seed);

  // Shuffled-cycle helper (disc-trial-generator.js parity): guarantees full
  // coverage of each manipulation level once per block, seed-deterministic.
  // A single-element level array consumes NO rng draws (Fisher-Yates on one
  // element is a no-op) — every neutral default is rng-neutral.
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

  const nextRestitutionMult = makeCycle(restitutionMultLevels);
  const nextReflectionDeg = makeCycle(reflectionDegLevels);
  const nextGravityMult = makeCycle(gravityMultLevels);
  const nextBounceCountTarget = makeCycle(bounceCountLevels);

  const trials = [];

  for (let t = 0; t < numTrials; t++) {
    const restitution_mult = nextRestitutionMult();
    const reflection_deg = nextReflectionDeg();
    const gravity_mult = nextGravityMult();
    const bounce_count_target = nextBounceCountTarget();

    const neutralTheta = { restitution_mult: 1, gravity_mult: 1, reflection_deg: 0 };
    const actualTheta = { restitution_mult, gravity_mult, reflection_deg };

    // SIMULATE-THEN-CLASSIFY: build entity_config carrying BASE
    // (unmultiplied) restitution/realGravity, simulate G against the
    // maxFrames search budget, and derive end_frame from G's OWN kinematics
    // (classifyBounceWindow) so num_bounces matches bounce_count_target
    // exactly. Reject-and-resample (redraw the ball's start condition) when
    // the budget can't satisfy the target, guard < 1000 (disc collision_only
    // precedent) — accept the last attempt's best-effort classification on
    // guard exhaustion rather than hang.
    let entityConfigBase;
    let G;
    let classified = null;
    let guard = 0;
    do {
      const start = drawBallStart(ballStart, rng, guard);
      entityConfigBase = {
        ball: {
          name: 'ball',
          diameter: ballDiameter,
          startX: start.x,
          startY: start.y,
          startVx: start.vx,
          startVy: start.vy,
          types: 'dynamic',
          restitution: baseRestitution,
          realGravity: baseGravity,
        },
        boundary: {
          name: 'boundary',
          restitution: baseBoundaryRestitution,
          catch_side: null,
        },
      };

      G = simulateBounceTrial(entityConfigBase, neutralTheta, { maxFrames });
      classified = classifyBounceWindow(G.frames, occlusionOnsetFrame, bounce_count_target);
      guard += 1;
    } while (classified === null && guard < 1000);

    // Guard exhaustion fallback (disc precedent): accept the last attempt's
    // rollout, classified over the full simulated budget rather than left
    // undefined.
    if (classified === null) {
      classified = {
        endFrame: maxFrames,
        numBounces: countBouncesInWindow(G.frames, occlusionOnsetFrame, maxFrames),
      };
    }
    const endFrame = classified.endFrame;
    const num_bounces = classified.numBounces;

    // Re-simulate G truncated to this trial's own derived end_frame (deterministic
    // — same entities/theta, so this is an exact-prefix re-run, not a re-roll)
    // so G.final reflects the ball's position AT end_frame, matching V's
    // semantics below, rather than the full maxFrames search-budget position.
    G = simulateBounceTrial(entityConfigBase, neutralTheta, { maxFrames: endFrame });

    // V uses the SAME entityConfigBase (accepted attempt) with actualTheta —
    // the paired rollout's visible pre-occlusion history is identical to G's
    // by construction (same entities, same starting conditions) — simulated
    // over this trial's own derived end_frame.
    const V = simulateBounceTrial(entityConfigBase, actualTheta, { maxFrames: endFrame });
    const v_num_bounces = countBouncesInWindow(V.frames, occlusionOnsetFrame, endFrame);

    if (G.sawCatch || V.sawCatch) {
      throw new Error(
        `bounce.generate: expected no 'catch' collision_flag (boundary.catch_side must stay null), got G.sawCatch=${G.sawCatch}, V.sawCatch=${V.sawCatch}`
      );
    }

    const occluded_distance = occludedPathLength(G.path_positions, occlusionOnsetFrame, endFrame);

    trials.push({
      restitution_mult,
      reflection_deg,
      gravity_mult,
      bounce_count_target,
      num_bounces,
      v_num_bounces,
      occluded_distance,
      occlusion_onset_frame: occlusionOnsetFrame,
      end_frame: endFrame,
      entity_config: entityConfigBase,
      // V is what the participant SEES (physics-violating, displayed);
      // G is the physics-ALIGNED ground truth (disc pv/pa exit-angle
      // semantics, mirrored here for x/y endpoints).
      pv_endpoint: V.final,
      pa_endpoint: G.final,
    });
  }

  return trials;
}

export const bounce = {
  // Which physics generator produces this scenario's trials.
  generate,

  // Render/response surface this scenario runs on (see CONFIG.ARENA_MODE) —
  // Bouncing reuses the rect-arena canvas/black-background state machine.
  arena: 'rect',

  // Bouncing is the FIRST scenario to populate registry.js's delegate field
  // (see utils/scenario-arena.js, Plan 09-02).
  delegate: { buildBounceEntities, renderBounceFrame, isClickInArena },

  // Plan 10-02: registry-resolved per-frame stepper for the live loop's
  // delegate branch (physics-trial.js). stepBounceFrame(entities, theta)
  // simply IGNORES the extra (frameIndex, cutoffIndex) positional args a
  // Projectile-shaped call passes — Bouncing behavior stays byte-identical.
  stepFrame: stepBounceFrame,

  thetaKeys: ['restitution_mult', 'reflection_deg', 'gravity_mult'],
  neutralTheta: { restitution_mult: 1, reflection_deg: 0, gravity_mult: 1 },

  // Bouncing's whole premise is wall bounces (Pitfall 5) — distinct from
  // Michotte's true, proven per-scenario, not a shared global flag.
  reject_wall_bounces: false,
};
