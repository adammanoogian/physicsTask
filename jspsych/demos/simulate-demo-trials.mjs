/**
 * simulate-demo-trials.mjs
 *
 * Simulate one disc-arena trial per demo type using the PRODUCTION physics
 * path (PhysicsEntity + stepDiscFrame — the same one-shot collision code
 * physics-trial.js runs) and dump per-frame trajectories to JSON for the
 * matplotlib GIF renderer (render_demo_gifs.py).
 *
 * Every type is simulated twice from identical initial conditions:
 *   - PV (displayed) run: movingBall.egress as configured — what the
 *     participant sees. A nonzero egress rotates the post-collision velocity
 *     delta (solver semantics), producing a physics-VIOLATING exit.
 *   - PA (reference) run: egress forced to 0 — what un-manipulated physics
 *     would do. PA == PV whenever egress is 0.
 *
 * Usage:  node jspsych/demos/simulate-demo-trials.mjs
 * Output: jspsych/demos/demo-trials.json
 */

import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { PhysicsEntity } from '../src/engine/index.js';
import { stepDiscFrame } from '../src/utils/disc-physics.js';
import { checkDiscExit, exitAngle, criticalAlpha } from '../src/utils/disc-geometry.js';
import { generateDiscDistractors } from '../src/utils/disc-trial-generator.js';

const HERE = dirname(fileURLToPath(import.meta.url));

// Mirrors CONFIG.DISC (equal-size balls, k = 1) — keep in sync with config.js.
const R = 0.4;                 // arena radius, engine units
const BALL_DIAMETER = 0.06;    // both balls (equal size for now)
const BALL_SPEED = 0.01;       // engine units / frame
const CX = 0.5;
const CY = 0.5;
const SPAWN_ANGLE_DEG = 135;   // same spawn for every type — endpoints comparable
const OCCLUSION_FRAME = 60;    // occlusion_ms 1000 @ 60 fps
const MAX_FRAMES = 600;        // slow post-collision exits (equal-mass) need headroom

const alphaThresholdRad = criticalAlpha(BALL_DIAMETER / 2, BALL_DIAMETER / 2, R);
const alphaThresholdDeg = (alphaThresholdRad * 180) / Math.PI;

// Demo trial types. alpha_deg = impact-parameter angle off pure-inward aim;
// egress_deg = false-egress rotation applied to the STRUCK CENTER BALL's
// launch direction in the DISPLAYED run only (Michotte semantics: the trial
// endpoint is the struck ball's rim exit, so the manipulation lives on it).
const TRIAL_TYPES = [
  { name: 'collision_near_headon', alpha_deg: 3,   egress_deg: 0 },
  { name: 'collision_glancing_up', alpha_deg: 6,   egress_deg: 0 },
  { name: 'collision_glancing_dn', alpha_deg: -6,  egress_deg: 0 },
  { name: 'false_egress_plus25',   alpha_deg: 5,   egress_deg: 25 },
  { name: 'false_egress_minus25',  alpha_deg: 5,   egress_deg: -25 },
  { name: 'miss_excluded',         alpha_deg: 12,  egress_deg: 0 },
];

// Distractors: mirrors CONFIG.DISC.distractors (2 grey passthrough balls,
// seeded per trial type). typeIndex offsets the seed so each demo type shows
// a distinct distractor layout, like seed_base + trial index in the task.
const NUM_DISTRACTORS = 2;
const DISTRACTOR_SEED_BASE = 777;

function buildEntities(alphaDeg, egressDeg, typeIndex) {
  const spawn = (SPAWN_ANGLE_DEG * Math.PI) / 180;
  const alpha = (alphaDeg * Math.PI) / 180;
  const startX = CX + R * Math.cos(spawn);
  const startY = CY + R * Math.sin(spawn);
  const aim = spawn + Math.PI + alpha; // inward, rotated by alpha
  const moving = new PhysicsEntity({
    name: 'movingBall', diameter: BALL_DIAMETER,
    startX, startY,
    startVx: BALL_SPEED * Math.cos(aim),
    startVy: BALL_SPEED * Math.sin(aim),
    types: 'kinematic',
  });
  const center = new PhysicsEntity({
    name: 'centerBall', diameter: BALL_DIAMETER,
    startX: CX, startY: CY, startVx: 0, startVy: 0,
    types: 'kinematic', egress: egressDeg,
  });
  const distractorConfigs = generateDiscDistractors(
    NUM_DISTRACTORS,
    DISTRACTOR_SEED_BASE + typeIndex,
    {
      arenaCenter: { x: CX, y: CY },
      arenaRadius: R,
      avoid: [
        { x: startX, y: startY, radius: BALL_DIAMETER / 2 },
        { x: CX, y: CY, radius: BALL_DIAMETER / 2 },
      ],
      diameter: BALL_DIAMETER,
      speed: BALL_SPEED,
    }
  );
  return [moving, center, ...distractorConfigs.map((c) => new PhysicsEntity(c))];
}

/** Run one trial to arena exit; return frames + collision/exit metadata. */
function simulate(alphaDeg, egressDeg, typeIndex) {
  const entities = buildEntities(alphaDeg, egressDeg, typeIndex);
  const [moving, center] = entities;
  const state = { collided: false };
  // Passthrough distractors (collision_enabled false, the task default):
  // rim-reflected visual clutter that cannot alter the task-ball physics.
  const stepOpts = {
    distractorCollisionEnabled: false,
    arenaCenter: { x: CX, y: CY },
    arenaRadius: R,
  };
  const frames = [];
  let collisionFrame = null;
  let exitFrame = null;
  let exit_angle = null;
  let hasLeftSpawn = false;

  const snap = () => ({
    mx: moving.x, my: moving.y, cx: center.x, cy: center.y,
    d: entities.slice(2).map((e) => [e.x, e.y]),
  });
  frames.push(snap());

  for (let f = 1; f <= MAX_FRAMES; f++) {
    const collidedBefore = state.collided;
    stepDiscFrame(entities, state, stepOpts);
    if (!collidedBefore && state.collided) collisionFrame = f;
    frames.push(snap());

    // Michotte endpoint: the STRUCK CENTER BALL's rim exit (only meaningful
    // once struck — it spawns at the centre, so no spawn guard needed).
    if (
      state.collided && exitFrame === null &&
      checkDiscExit(center.x, center.y, center.radius, CX, CY, R)
    ) {
      exitFrame = f;
      exit_angle = exitAngle(center.x, center.y, CX, CY);
    }
    // Miss trials have no struck-ball exit — end the clip when the launcher
    // leaves the arena instead (visual completeness only).
    const d = Math.sqrt((moving.x - CX) ** 2 + (moving.y - CY) ** 2);
    if (!hasLeftSpawn && d < R - 2 * moving.radius) hasLeftSpawn = true;
    const launcherGone =
      !state.collided && hasLeftSpawn &&
      checkDiscExit(moving.x, moving.y, moving.radius, CX, CY, R);
    // Keep a short tail after exit so the GIF shows the crossing, then stop.
    if (exitFrame !== null && f >= exitFrame + 8) break;
    if (launcherGone && f > 8) {
      if (exitFrame === null) frames.push(snap());
      break;
    }
  }

  return {
    frames,
    collision_frame: collisionFrame,
    exit_frame: exitFrame,
    exit_angle,
    collided: state.collided,
  };
}

const out = {
  meta: {
    arena_radius: R,
    ball_diameter: BALL_DIAMETER,
    ball_speed: BALL_SPEED,
    center: { x: CX, y: CY },
    spawn_angle_deg: SPAWN_ANGLE_DEG,
    occlusion_frame: OCCLUSION_FRAME,
    alpha_threshold_deg: alphaThresholdDeg,
    num_distractors: NUM_DISTRACTORS,
    generated_by: 'jspsych/demos/simulate-demo-trials.mjs (production stepDiscFrame physics)',
  },
  trials: TRIAL_TYPES.map((t, ti) => {
    const pv = simulate(t.alpha_deg, t.egress_deg, ti); // displayed (physics-violating if egress != 0)
    const pa = simulate(t.alpha_deg, 0, ti);            // physics-aligned reference
    return {
      ...t,
      pv,
      pa,
      pa_exit_angle: pa.exit_angle,
      pv_exit_angle: pv.exit_angle,
    };
  }),
};

mkdirSync(join(HERE, 'gifs'), { recursive: true });
const outPath = join(HERE, 'demo-trials.json');
writeFileSync(outPath, JSON.stringify(out));
console.log(`wrote ${outPath}`);
for (const t of out.trials) {
  const pa = t.pa_exit_angle === null ? 'none' : ((t.pa_exit_angle * 180) / Math.PI).toFixed(1);
  const pv = t.pv_exit_angle === null ? 'none' : ((t.pv_exit_angle * 180) / Math.PI).toFixed(1);
  console.log(
    `${t.name.padEnd(24)} alpha=${String(t.alpha_deg).padStart(3)}deg egress=${String(t.egress_deg).padStart(3)}deg ` +
    `collided=${t.pv.collided ? 'Y' : 'n'} PA_exit=${pa}deg PV_exit=${pv}deg frames=${t.pv.frames.length}`
  );
}
