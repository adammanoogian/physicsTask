/**
 * Initial condition computation for live-mode physics trials.
 *
 * Ports the Python coordinate math (physicsTask/utils/coordinates.py) and
 * setup_initial_conditions logic (physicsTask/experiment/runner.py) so the
 * JS engine can set up trials from config parameters alone — no precomputed
 * CSV dependency.
 *
 * All positions are in engine [0, 1] space (origin bottom-left, y+ up).
 * All velocities are per-frame deltas in the same space.
 */

// ── Coordinate helpers (ported from physicsTask/utils/coordinates.py) ────────

/**
 * Calculate starting position and velocity for Ball A to hit a target
 * at a given approach angle.
 *
 * Mirrors Python `angle_starting_coordinates`.
 *
 * @param {number} angleDeg   - Approach angle in degrees (e.g. 60, -75, 90)
 * @param {number} targetX    - Target x in engine space (default 0.5)
 * @param {number} targetY    - Target y in engine space (default 0.5)
 * @param {number} startY     - Starting y in engine space (default 0.1)
 * @param {number} flightTime - Frames to reach target (default 50)
 * @returns {{ startX: number, startY: number, vx: number, vy: number }}
 */
function angleStartingCoordinates(
  angleDeg,
  targetX = 0.5,
  targetY = 0.5,
  startY = 0.1,
  flightTime = 50,
) {
  const angleRad = (angleDeg * Math.PI) / 180;
  const vy = (targetY - startY) / flightTime;
  const vx = -vy / Math.tan(angleRad);
  const startX = targetX - vx * flightTime;
  return { startX, startY, vx, vy };
}

/**
 * Calculate starting coordinates for a two-ball approach from opposite
 * sides (Type 3 / two_random block type).
 *
 * Mirrors Python `type_3_collision_starting_coordinates`.
 *
 * @param {number} startX1    - Ball A starting x (default 0.25)
 * @param {number} startX2    - Ball B starting x (default 0.75)
 * @param {number} flightTime - Frames to collision (default 50)
 * @returns {{ startX1, startY1, vx1, vy1, startX2, startY2, vx2, vy2 }}
 */
function twoRandomStartingCoordinates(
  startX1 = 0.25,
  startX2 = 0.75,
  flightTime = 50,
) {
  const startY1 = -0.65;
  const targetX1 = 0.5;
  const targetY1 = -0.1;

  const startY2 = -0.65;
  const targetX2 = 0.5;
  const targetY2 = -0.1;

  const vx1 = (targetX1 - startX1) / flightTime;
  const vy1 = (targetY1 - startY1) / flightTime;
  const vx2 = (targetX2 - startX2) / flightTime;
  const vy2 = (targetY2 - startY2) / flightTime;

  return { startX1, startY1, vx1, vy1, startX2, startY2, vx2, vy2 };
}

// ── Main setup function ─────────────────────────────────────────────────────

/**
 * Compute entity_config for a trial based on its metadata parameters.
 *
 * This is the JS equivalent of Python runner.setup_initial_conditions +
 * apply_physics_conditions, producing everything the PhysicsEntity
 * constructor needs.
 *
 * @param {object} meta - Trial metadata row with:
 *   block_type, michotte_angle, speed_factor, overlap, egress,
 *   temporal, mass, size, cueSizeA, cueSizeB
 * @returns {object} entity_config shaped for physics-trial.js:
 *   { cubeA: {...}, cubeB: {...}, boundary: {...} }
 */
export function buildEntityConfig(meta) {
  const {
    block_type: blockType,
    michotte_angle: michotteAngle,
    speed_factor: speedFactor = 1.0,
    overlap = 1.0,
    egress = 0.0,
    temporal = 0,
    mass: massRatio = 1.0,
    size: sizeRatio = 1.0,
    cueSizeA,
    cueSizeB,
  } = meta;

  let aX, aY, aVx, aVy;
  let bX, bY, bVx, bVy;

  if (blockType === 'michotte') {
    // Classic Michotte: Ball A launches straight up toward Ball B at centre
    aX = 0.5;
    aY = 0.1;
    aVx = 0;
    aVy = 0.01 * speedFactor;
    bX = 0.5;
    bY = 0.5;
    bVx = 0;
    bVy = 0;
  } else if (blockType === 'michotte_angle') {
    // Angled approach: Ball A approaches Ball B at a specified angle
    const coords = angleStartingCoordinates(
      michotteAngle, 0.5, 0.5, 0.1, 50,
    );
    aX = coords.startX;
    aY = 0.1;
    aVx = coords.vx * speedFactor;
    aVy = coords.vy * speedFactor;
    bX = 0.5;
    bY = 0.5;
    bVx = 0;
    bVy = 0;
  } else if (blockType === 'two_random') {
    // Two-ball approach from opposite sides
    const coords = twoRandomStartingCoordinates(0.25, 0.75, 50);
    aX = coords.startX1;
    aY = 0.1;
    aVx = coords.vx1 * speedFactor;
    aVy = coords.vy1 * speedFactor;
    bX = coords.startX2;
    bY = 0.1;
    bVx = coords.vx2 * speedFactor;
    bVy = coords.vy2 * speedFactor;
  } else {
    // Fallback: straight-up michotte
    aX = 0.5;
    aY = 0.1;
    aVx = 0;
    aVy = 0.01 * speedFactor;
    bX = 0.5;
    bY = 0.5;
    bVx = 0;
    bVy = 0;
  }

  return {
    cubeA: {
      name: 'cubeA',
      diameter: cueSizeA,
      startX: aX,
      startY: aY,
      startVx: aVx,
      startVy: aVy,
      types: 'kinematic',
      overlap,
      egress: 0.0, // egress is applied to Ball B
      temporal: 0,
      mass: massRatio,
    },
    cubeB: {
      name: 'cubeB',
      diameter: cueSizeB,
      startX: bX,
      startY: bY,
      startVx: bVx,
      startVy: bVy,
      types: 'kinematic',
      overlap: 1.0,
      egress,
      temporal,
      mass: 1.0,
    },
    boundary: { restitution: 0.95, catch_side: 'top' },
  };
}

export { angleStartingCoordinates, twoRandomStartingCoordinates };
