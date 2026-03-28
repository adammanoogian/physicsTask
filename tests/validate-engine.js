/**
 * validate-engine.js
 *
 * Node.js validation script: runs 13 physics scenarios through the JS engine
 * and compares frame-by-frame output against Python-generated references.
 *
 * Exit code 0 = all scenarios pass within tolerance.
 * Exit code 1 = one or more scenarios fail.
 *
 * Usage:
 *   node tests/validate-engine.js
 */

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

import { Engine, PhysicsEntity, Boundary } from '../jspsych/src/engine/index.js';

// ── Resolve paths relative to this file ────────────────────────────────────
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const REFS_PATH = path.join(__dirname, 'fixtures', 'reference_trajectories.json');
const refs = JSON.parse(readFileSync(REFS_PATH, 'utf8'));

const TOLERANCE = refs.tolerance ?? 0.001;

// ── Entity factory: reconstruct PhysicsEntity from initial config ───────────
function makeEntity(cfg) {
    return new PhysicsEntity({
        name:        cfg.name,
        startX:      cfg.startX,
        startY:      cfg.startY,
        startVx:     cfg.startVx,
        startVy:     cfg.startVy,
        types:       cfg.types,
        diameter:    cfg.diameter,
        overlap:     cfg.overlap     ?? 1.0,
        egress:      cfg.egress      ?? 0.0,
        temporal:    cfg.temporal    ?? 0,
        restitution: cfg.restitution ?? 0.75,
        density:     cfg.density     ?? 1.74,
        drag:        cfg.drag        ?? 2.0,
    });
}

function makeBoundary(cfg) {
    return new Boundary({
        restitution: cfg.restitution ?? 0.75,
        catch_side:  cfg.catch_side  ?? null,
    });
}

// ── Run one scenario ────────────────────────────────────────────────────────
function runScenario(scenarioKey, scenarioData) {
    const { initial, frames: numFrames, trajectory: refTrajectory } = scenarioData;

    // Reconstruct entities in same order as Python: [cubeA, cubeB, boundary]
    const cubeA    = makeEntity(initial.cubeA);
    const cubeB    = makeEntity(initial.cubeB);
    const boundary = makeBoundary(initial.boundary);
    const entities = [cubeA, cubeB, boundary];

    let maxPosError = 0;
    let maxVelError = 0;
    let firstFailFrame = null;
    let firstFailDetail = null;

    for (let frameIdx = 0; frameIdx < numFrames; frameIdx++) {
        Engine.step(entities, 0);

        const refFrame = refTrajectory[frameIdx];
        if (!refFrame) {
            console.error(`  ${scenarioKey}: missing reference frame ${frameIdx}`);
            return { pass: false, maxPosError, maxVelError };
        }

        for (const entityName of ['cubeA', 'cubeB']) {
            const ref = refFrame.entities[entityName];
            if (!ref) continue;

            const jsEntity = entityName === 'cubeA' ? cubeA : cubeB;

            const posErrX = Math.abs(jsEntity.x - ref.x);
            const posErrY = Math.abs(jsEntity.y - ref.y);
            const velErrX = Math.abs(jsEntity.vx - ref.vx);
            const velErrY = Math.abs(jsEntity.vy - ref.vy);

            const posErr = Math.max(posErrX, posErrY);
            const velErr = Math.max(velErrX, velErrY);

            if (posErr > maxPosError) maxPosError = posErr;
            if (velErr > maxVelError) maxVelError = velErr;

            if ((posErr > TOLERANCE || velErr > TOLERANCE) && firstFailFrame === null) {
                firstFailFrame = frameIdx;
                firstFailDetail = {
                    entity: entityName,
                    frame: frameIdx,
                    js:  { x: jsEntity.x, y: jsEntity.y, vx: jsEntity.vx, vy: jsEntity.vy },
                    ref: { x: ref.x, y: ref.y, vx: ref.vx, vy: ref.vy },
                    posErr, velErr,
                };
            }
        }
    }

    const pass = maxPosError <= TOLERANCE && maxVelError <= TOLERANCE;
    return { pass, maxPosError, maxVelError, firstFailFrame, firstFailDetail };
}

// ── Main ────────────────────────────────────────────────────────────────────
const scenarioKeys = Object.keys(refs.scenarios);
const results = [];

for (const key of scenarioKeys) {
    const result = runScenario(key, refs.scenarios[key]);
    results.push({ key, ...result });
}

// ── Print summary table ────────────────────────────────────────────────────
const COL1 = 30;
const COL2 = 16;
const COL3 = 16;
const COL4 = 8;

const pad = (s, n) => String(s).padEnd(n);
const fmt = (n) => n.toExponential(4);

console.log('');
console.log(
    pad('Scenario', COL1) +
    pad('Max Pos Error', COL2) +
    pad('Max Vel Error', COL3) +
    pad('Result', COL4)
);
console.log('-'.repeat(COL1 + COL2 + COL3 + COL4));

let allPass = true;

for (const r of results) {
    const status = r.pass ? 'PASS' : 'FAIL';
    if (!r.pass) allPass = false;
    console.log(
        pad(r.key, COL1) +
        pad(fmt(r.maxPosError), COL2) +
        pad(fmt(r.maxVelError), COL3) +
        pad(status, COL4)
    );
}

console.log('-'.repeat(COL1 + COL2 + COL3 + COL4));
console.log(`\nTolerance: ±${TOLERANCE}`);
console.log(`Overall: ${allPass ? 'ALL PASS' : 'SOME FAILURES'}`);

// Print details for failing scenarios
for (const r of results) {
    if (!r.pass && r.firstFailDetail) {
        const d = r.firstFailDetail;
        console.log(`\n[FAIL] ${r.key} — first failure at frame ${d.frame} (${d.entity})`);
        console.log(`  JS  : x=${d.js.x.toFixed(8)}  y=${d.js.y.toFixed(8)}  vx=${d.js.vx.toFixed(8)}  vy=${d.js.vy.toFixed(8)}`);
        console.log(`  Ref : x=${d.ref.x.toFixed(8)}  y=${d.ref.y.toFixed(8)}  vx=${d.ref.vx.toFixed(8)}  vy=${d.ref.vy.toFixed(8)}`);
        console.log(`  Pos error: ${d.posErr.toExponential(4)}  Vel error: ${d.velErr.toExponential(4)}`);
    }
}

console.log('');

process.exit(allPass ? 0 : 1);
