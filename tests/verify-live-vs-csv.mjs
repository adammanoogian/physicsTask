/**
 * Verify that the JS live-mode engine (with config-driven initial conditions)
 * produces trajectories matching the precomputed CSV paths from the Python engine.
 *
 * Usage:  node tests/verify-live-vs-csv.mjs
 *
 * For each of the 81 trials:
 *   1. Read trial metadata (block_type, angle, speed_factor, physics conditions)
 *   2. Compute initial conditions via buildEntityConfig()
 *   3. Run the JS engine for 120 frames
 *   4. Compare Ball A and Ball B positions against the CSV at every frame
 *   5. Report per-trial max error and flag any that exceed tolerance
 */

import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

// ── Resolve project root ────────────────────────────────────────────────────
const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const ROOT = join(__dirname, '..');

// ── Inline engine imports (no bundler — copy the logic) ─────────────────────
// We can't import from jspsych/src/*.js directly because they use browser
// globals (jsPsych, Papa, etc.). Instead, load the raw engine modules.

// Constants
const KINEMATIC = 'kinematic';
const DYNAMIC = 'dynamic';
const CATCH = 'catch';
const CIRCLE = 'circle';
const BOUND = 'bound';
const REAL_GRAVITY = 9.8;
const fps = 60;
const MAP_GRAVITY = REAL_GRAVITY / (100 * fps);
const X_BOUND = 1;
const Y_BOUND = 1;

// ── PhysicsEntity (minimal port) ────────────────────────────────────────────
class PhysicsEntity {
  constructor({
    name = 'entity', diameter = 0.125, startX = 0.5, startY = 0.5,
    startVx = 0, startVy = 0, restitution = 0.75, density = 1.74,
    drag = 2.0, obj = CIRCLE, types = KINEMATIC,
    overlap = 1.0, egress = 0.0, temporal = 0, mass = 1.0,
    collision_flag = null, realGravity = 9.8, stickyThreshold = 0.99,
  } = {}) {
    this.name = name;
    this.types = types;
    this.obj = obj;
    this.diameter = diameter;
    this.radius = diameter * 0.5;
    this.overlap = overlap;
    this.egress = egress;
    this.temporal = temporal;
    this.temporal_counter = 0;
    this.temporal_state = null;
    this.mass = mass;
    this.stickyThreshold = stickyThreshold;
    this.realGravity = realGravity;
    this.density = density;
    this.drag = drag;
    this.mass = this.density * (this.diameter ** 2); // matches JS constructor
    this.mapGravity = this.realGravity / (100 * fps);
    this.gravityX = this.mapGravity / 5;
    this.gravityY = this.mapGravity;
    this.tv = Math.sqrt((2 * this.mass * this.mapGravity) / (this.density * (this.diameter ** 2) * this.drag));
    this.restitution = restitution;
    this.collision_flag = collision_flag;
    this.redu_vx = true;
    this.redu_vy = true;
    this.x = startX;
    this.y = startY;
    this.vx = startVx;
    this.vy = startVy;
  }
  getTop() { return this.y + this.radius; }
  getLeft() { return this.x - this.radius; }
  getRight() { return this.x + this.radius; }
  getBottom() { return this.y - this.radius; }
  gravity() {
    if (Math.abs(this.vy) < this.stickyThreshold && this.getBottom() <= -Y_BOUND) {
      this.vy = 0; this.gravityY = 0; this.redu_vy = false;
    }
    if (this.redu_vy && Math.abs(this.vy) <= this.tv) { this.vy -= this.gravityY; }
    if (this.redu_vx && this.vx > 0) {
      this.vx -= this.gravityX;
      if (this.vx < 0) { this.vx = 0; this.gravityX = 0; this.redu_vx = false; }
    } else if (this.redu_vx && this.vx < 0) {
      this.vx += this.gravityX;
      if (this.vx > 0) { this.vx = 0; this.gravityX = 0; this.redu_vx = false; }
    }
  }
}

// ── Boundary ────────────────────────────────────────────────────────────────
class Boundary {
  constructor({ name = 'bound', restitution = 0.75, catch_side = null } = {}) {
    this.name = name;
    this.obj = BOUND;
    this.widthLimit = X_BOUND;
    this.heightLimit = Y_BOUND;
    this.x = this.widthLimit * 0.5;
    this.y = this.heightLimit * 0.5;
    this.restitution = restitution;
    this.catch_side = catch_side;
    this.collision_flag = null;
  }
  getTop() { return this.heightLimit; }
  getLeft() { return 0; }
  getRight() { return this.widthLimit; }
  getBottom() { return 0; }
}

// ── CollisionDetector ───────────────────────────────────────────────────────
class CollisionDetector {
  static collideCirc(collider, collidee) {
    const dx = collider.x - collidee.x;
    const dy = collider.y - collidee.y;
    const distance = Math.sqrt(dx * dx + dy * dy);
    const diam_sum = (collider.radius * collider.overlap) + (collidee.radius * collidee.overlap);
    return [distance <= diam_sum, 'circ'];
  }
  static collideBound(collider, collidee) {
    if (collider.getRight() > collidee.getRight()) {
      collider.x = collidee.getRight() - collider.radius;
      return collidee.catch_side === 'right' ? [true, 'catch'] : [true, 'side'];
    } else if (collider.getLeft() < collidee.getLeft()) {
      collider.x = collidee.getLeft() + collider.radius;
      return collidee.catch_side === 'left' ? [true, 'catch'] : [true, 'side'];
    } else if (collider.getTop() > collidee.getTop()) {
      collider.y = collidee.getTop() - collider.radius;
      return collidee.catch_side === 'top' ? [true, 'catch'] : [true, 'vert'];
    } else if (collider.getBottom() < collidee.getBottom()) {
      collider.y = collidee.getBottom() + collider.radius;
      return collidee.catch_side === 'down' ? [true, 'catch'] : [true, 'vert'];
    }
    return [false, null];
  }
  static detect(collider, collidee) {
    if (collider.obj === CIRCLE && collidee.obj === CIRCLE) {
      if (collidee.temporal_counter === 0) {
        collidee.temporal_counter = collidee.temporal;
      }
      return CollisionDetector.collideCirc(collider, collidee);
    } else {
      return CollisionDetector.collideBound(collider, collidee);
    }
  }
}

// ── OnBounce ────────────────────────────────────────────────────────────────
class OnBounce {
  static side(player, entity) {
    player.vx = -player.vx * entity.restitution;
  }
  static vert(player, entity) {
    player.vy = -player.vy * entity.restitution;
  }
}

// ── Solver ───────────────────────────────────────────────────────────────────
class Solver {
  static resolve(player, entity, collision_type) {
    if (entity.temporal_counter !== undefined && entity.temporal_counter > 0) {
      Solver._temporal(player, entity); return;
    }
    if (collision_type === 'circ') Solver._circle(player, entity);
    else if (collision_type === 'catch') Solver._catch(player);
    else if (collision_type === 'side') OnBounce.side(player, entity);
    else if (collision_type === 'vert') OnBounce.vert(player, entity);
  }
  static _circle(player, entity) {
    const p12 = [entity.x - player.x, entity.y - player.y];
    const v12 = [player.vx - entity.vx, player.vy - entity.vy];
    const dot = v12[0]*p12[0] + v12[1]*p12[1];
    const mag_sq = p12[0]*p12[0] + p12[1]*p12[1];
    let d_player, d_entity;
    if (player.mass === entity.mass) {
      const scale = dot / (mag_sq + 0.000001);
      d_player = [scale*p12[0], scale*p12[1]];
      d_entity = [scale*p12[0], scale*p12[1]];
    } else {
      const scaleA = (2*entity.mass / (player.mass+entity.mass)) * (dot/mag_sq);
      d_player = [scaleA*p12[0], scaleA*p12[1]];
      const scaleB = (2*player.mass / (player.mass+entity.mass)) * (dot/mag_sq);
      d_entity = [scaleB*p12[0], scaleB*p12[1]];
    }
    if (player.egress !== 0) {
      const a = player.egress * Math.PI/180;
      const c = Math.cos(a), s = Math.sin(a);
      player.vx -= d_player[0]*c - d_player[1]*s;
      player.vy -= d_player[0]*s + d_player[1]*c;
    } else { player.vx -= d_player[0]; player.vy -= d_player[1]; }
    if (entity.egress !== 0) {
      const a = entity.egress * Math.PI/180;
      const c = Math.cos(a), s = Math.sin(a);
      entity.vx += d_entity[0]*c - d_entity[1]*s;
      entity.vy += d_entity[0]*s + d_entity[1]*c;
    } else { entity.vx += d_entity[0]; entity.vy += d_entity[1]; }
  }
  static _catch(player) {
    player.vx = 0; player.vy = 0;
    player.gravityX = 0; player.gravityY = 0;
    player.redu_vx = false; player.redu_vy = false;
  }
  static _temporal(player, entity) {
    if (player.temporal_state === null) {
      player.temporal_state = { x: player.x, y: player.y, vx: player.vx, vy: player.vy };
    }
    if (entity.temporal_state === null) {
      entity.temporal_state = { x: entity.x, y: entity.y, vx: entity.vx, vy: entity.vy };
    }
    entity.temporal_counter -= 1;
    if (entity.temporal_counter === 0) {
      player.x = player.temporal_state.x; player.y = player.temporal_state.y;
      player.vx = player.temporal_state.vx; player.vy = player.temporal_state.vy;
      player.temporal_state = null;
      entity.x = entity.temporal_state.x; entity.y = entity.temporal_state.y;
      entity.vx = entity.temporal_state.vx; entity.vy = entity.temporal_state.vy;
      entity.temporal_state = null;
    } else {
      player.vx = 0; player.vy = 0;
      entity.vx = 0; entity.vy = 0;
    }
  }
}

// ── Engine.step ─────────────────────────────────────────────────────────────
function engineStep(entities) {
  for (let i = 0; i < entities.length; i++) {
    const entity = entities[i];
    entity.collision_flag = null;
    if (!entity.obj.includes(BOUND)) {
      if (entity.types.includes(DYNAMIC)) {
        entity.gravity();
        entity.x += entity.vx;
        entity.y += entity.vy;
      } else if (entity.types.includes(KINEMATIC)) {
        entity.x += entity.vx;
        entity.y += entity.vy;
      }
      const others = entities.filter((_, j) => j !== i);
      for (const other of others) {
        const [collision, collisionType] = CollisionDetector.detect(entity, other);
        if (collision) {
          entity.collision_flag = collisionType;
          Solver.resolve(entity, other, collisionType);
        }
      }
    }
  }
}

// ── Initial conditions (port of initial-conditions.js) ──────────────────────
function angleStartingCoordinates(angleDeg, targetX=0.5, targetY=0.5, startY=0.1, flightTime=50) {
  const angleRad = angleDeg * Math.PI / 180;
  const vy = (targetY - startY) / flightTime;
  const vx = -vy / Math.tan(angleRad);
  const startX = targetX - vx * flightTime;
  return { startX, startY, vx, vy };
}

function twoRandomStartingCoordinates(startX1=0.25, startX2=0.75, flightTime=50) {
  const startY1 = -0.65, targetX1 = 0.5, targetY1 = -0.1;
  const startY2 = -0.65, targetX2 = 0.5, targetY2 = -0.1;
  return {
    startX1, startY1, vx1: (targetX1-startX1)/flightTime, vy1: (targetY1-startY1)/flightTime,
    startX2, startY2, vx2: (targetX2-startX2)/flightTime, vy2: (targetY2-startY2)/flightTime,
  };
}

function buildEntityConfig(meta) {
  const blockType = meta.block_type;
  const michotteAngle = meta.michotte_angle;
  const speedFactor = meta.speed_factor ?? 1.0;
  const overlap = meta.overlap ?? 1.0;
  const egress = meta.egress ?? 0.0;
  const temporal = meta.temporal ?? 0;
  const massRatio = meta.mass ?? 1.0;
  const cueSizeA = meta.cueSizeA;
  const cueSizeB = meta.cueSizeB;

  let aX, aY, aVx, aVy, bX, bY, bVx, bVy;

  if (blockType === 'michotte') {
    aX=0.5; aY=0.1; aVx=0; aVy=0.01*speedFactor;
    bX=0.5; bY=0.5; bVx=0; bVy=0;
  } else if (blockType === 'michotte_angle') {
    const c = angleStartingCoordinates(michotteAngle, 0.5, 0.5, 0.1, 50);
    aX=c.startX; aY=0.1; aVx=c.vx*speedFactor; aVy=c.vy*speedFactor;
    bX=0.5; bY=0.5; bVx=0; bVy=0;
  } else if (blockType === 'two_random') {
    const c = twoRandomStartingCoordinates(0.25, 0.75, 50);
    aX=c.startX1; aY=0.1; aVx=c.vx1*speedFactor; aVy=c.vy1*speedFactor;
    bX=c.startX2; bY=0.1; bVx=c.vx2*speedFactor; bVy=c.vy2*speedFactor;
  } else {
    aX=0.5; aY=0.1; aVx=0; aVy=0.01*speedFactor;
    bX=0.5; bY=0.5; bVx=0; bVy=0;
  }

  return {
    cubeA: { name:'cubeA', diameter:cueSizeA, startX:aX, startY:aY, startVx:aVx, startVy:aVy,
             types:'kinematic', overlap, egress:0.0, temporal:0, mass:massRatio },
    cubeB: { name:'cubeB', diameter:cueSizeB, startX:bX, startY:bY, startVx:bVx, startVy:bVy,
             types:'kinematic', overlap:1.0, egress, temporal, mass:1.0 },
    boundary: { restitution:0.95, catch_side:'top' },
  };
}

// ── Load CSV data ───────────────────────────────────────────────────────────
function parseCSV(text) {
  const lines = text.trim().split('\n');
  const headers = lines[0].split(',');
  const rows = [];
  for (let i = 1; i < lines.length; i++) {
    const vals = lines[i].split(',');
    const row = {};
    for (let j = 0; j < headers.length; j++) {
      const v = vals[j];
      row[headers[j]] = v === '' || v === undefined ? null : Number(v) === Number(v) ? Number(v) : v;
    }
    rows.push(row);
  }
  return { headers, rows };
}

function loadPaths(csvText) {
  const { rows } = parseCSV(csvText);
  const paths = {};
  for (let n = 0; n <= 80; n++) {
    paths[n] = {
      ax: rows.map(r => r[`path${n}_objA_x`]),
      ay: rows.map(r => r[`path${n}_objA_y`]),
      bx: rows.map(r => r[`path${n}_objB_x`]),
      by: rows.map(r => r[`path${n}_objB_y`]),
    };
  }
  return paths;
}

function loadMetadata(csvText) {
  const { rows } = parseCSV(csvText);
  const meta = {};
  for (const row of rows) {
    const n = row['path_number'];
    meta[n] = {
      cueSizeA: row['cueSizeA'],
      cueSizeB: row['cueSizeB'],
      block_type: row['block_type'] ?? 'michotte',
      michotte_angle: row['michotte_angle'] ?? null,
      speed_factor: row['speed_factor'] ?? 1.0,
      overlap: row['overlap'] ?? 1.0,
      egress: row['egress'] ?? 0.0,
      temporal: row['temporal'] ?? 0,
      mass: row['mass'] ?? 1.0,
      size: row['size'] ?? 1.0,
    };
  }
  return meta;
}

// ── Run comparison ──────────────────────────────────────────────────────────
const fullPathsCSV = readFileSync(join(ROOT, 'jspsych/resources/full_paths.csv'), 'utf8');
const metadataCSV  = readFileSync(join(ROOT, 'jspsych/resources/trial_metadata.csv'), 'utf8');

const paths    = loadPaths(fullPathsCSV);
const metadata = loadMetadata(metadataCSV);

const NUM_TRIALS = 81;
const MAX_FRAMES = 120;
const TOL = 0.002;          // position tolerance in height units
const TOL_PRE_COLLISION = 0.0005; // tighter tolerance before collision

let totalPass = 0;
let totalFail = 0;
const failures = [];

for (let n = 0; n < NUM_TRIALS; n++) {
  const meta = metadata[n];
  if (!meta) { console.log(`  [${n}] SKIP — no metadata`); continue; }

  const ec = buildEntityConfig(meta);

  // Create entities
  const cubeA = new PhysicsEntity(ec.cubeA);
  const cubeB = new PhysicsEntity(ec.cubeB);
  const boundary = new Boundary(ec.boundary);
  const entities = [cubeA, cubeB, boundary];

  // Apply mass after creation (matches physics-trial.js fix)
  if (ec.cubeA.mass != null) cubeA.mass = ec.cubeA.mass;
  if (ec.cubeB.mass != null) cubeB.mass = ec.cubeB.mass;

  const p = paths[n];
  if (!p || !p.ax || p.ax.length === 0) { console.log(`  [${n}] SKIP — no path data`); continue; }

  let maxErrA = 0, maxErrB = 0;
  let maxErrFrame = 0;
  let firstCollisionFrame = -1;
  let preCollisionMaxErr = 0;
  const framesToCheck = Math.min(MAX_FRAMES, p.ax.length);

  for (let f = 0; f < framesToCheck; f++) {
    engineStep(entities);

    // Convert engine [0,1] to height units for comparison
    const jsAx = cubeA.x - 0.5;
    const jsAy = cubeA.y - 0.5;
    const jsBx = cubeB.x - 0.5;
    const jsBy = cubeB.y - 0.5;

    const csvAx = p.ax[f];
    const csvAy = p.ay[f];
    const csvBx = p.bx[f];
    const csvBy = p.by[f];

    // Skip NaN frames (occlusion in reduced_paths — but we use full_paths)
    if (csvAx == null || isNaN(csvAx)) continue;
    if (csvBx == null || isNaN(csvBx)) continue;

    const errAx = Math.abs(jsAx - csvAx);
    const errAy = Math.abs(jsAy - csvAy);
    const errBx = Math.abs(jsBx - csvBx);
    const errBy = Math.abs(jsBy - csvBy);
    const errA = Math.max(errAx, errAy);
    const errB = Math.max(errBx, errBy);

    if (firstCollisionFrame < 0) {
      preCollisionMaxErr = Math.max(preCollisionMaxErr, errA, errB);
      if (cubeA.collision_flag === 'circ' || cubeB.collision_flag === 'circ') {
        firstCollisionFrame = f;
      }
    }

    if (errA > maxErrA) { maxErrA = errA; maxErrFrame = f; }
    if (errB > maxErrB) { maxErrB = errB; maxErrFrame = f; }
  }

  const maxErr = Math.max(maxErrA, maxErrB);
  const pass = maxErr < TOL;

  if (pass) {
    totalPass++;
  } else {
    totalFail++;
    failures.push({ n, blockType: meta.block_type, maxErr, maxErrFrame, maxErrA, maxErrB, preCollisionMaxErr, firstCollisionFrame });
  }

  // Print per-trial result
  const tag = pass ? 'PASS' : 'FAIL';
  const detail = `maxErr=${maxErr.toFixed(6)} (A=${maxErrA.toFixed(6)} B=${maxErrB.toFixed(6)}) frame=${maxErrFrame}`;
  const preCol = `preCollErr=${preCollisionMaxErr.toFixed(6)} collFrame=${firstCollisionFrame}`;
  console.log(`  [${String(n).padStart(2)}] ${tag}  ${meta.block_type.padEnd(15)} angle=${String(meta.michotte_angle ?? '-').padStart(4)} sf=${meta.speed_factor}  ${detail}  ${preCol}`);
}

// ── Summary ─────────────────────────────────────────────────────────────────
console.log('\n' + '='.repeat(120));
console.log(`RESULTS: ${totalPass} passed, ${totalFail} failed out of ${NUM_TRIALS} trials (tolerance = ${TOL})`);

if (failures.length > 0) {
  console.log('\nFailed trials:');
  for (const f of failures) {
    console.log(`  path ${f.n}: ${f.blockType}, maxErr=${f.maxErr.toFixed(6)} at frame ${f.maxErrFrame}, preCollision=${f.preCollisionMaxErr.toFixed(6)}, collisionAt=${f.firstCollisionFrame}`);
  }

  // Categorize failures
  const preCollFail = failures.filter(f => f.preCollisionMaxErr >= TOL_PRE_COLLISION);
  const postCollOnly = failures.filter(f => f.preCollisionMaxErr < TOL_PRE_COLLISION);
  if (preCollFail.length > 0) {
    console.log(`\n  ${preCollFail.length} trials diverge BEFORE collision — initial conditions or engine stepping mismatch`);
  }
  if (postCollOnly.length > 0) {
    console.log(`\n  ${postCollOnly.length} trials diverge only AFTER collision — likely physics condition (egress/temporal/mass/overlap) mismatch`);
    console.log('  This is expected: the CSV contains physics-VIOLATING paths (with manipulations applied),');
    console.log('  while live mode runs the JS engine with natural physics + conditions. Small numerical');
    console.log('  differences in collision resolution timing can cause post-collision divergence.');
  }
}

process.exit(totalFail > 0 ? 1 : 0);
