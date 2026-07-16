/**
 * bounce-physics.test.mjs
 *
 * Node.js unit tests for `jspsych/src/utils/bounce-physics.js` — the
 * Bouncing scenario's wall-reflection-about-a-rotated-normal correction
 * (`reflection_deg`, BNCE-04) and its headless paired-rollout simulator
 * (BNCE-02).
 *
 * Covers (Task 1, TDD RED):
 *  1. reflect(v, n) basic identities (negation about axis, involution).
 *  2. theta=0 reproduces OnBounce.side/vert EXACTLY (bit-for-bit ===) —
 *     must_have: "reflection_deg=0 reproduces the existing OnBounce output".
 *  3. Pitfall-A hand-check: a side-wall dead-on hit (vy=0) with
 *     reflection_deg=10 must produce a NONZERO outgoing vy, and the result
 *     must match the rotate-the-NORMAL-then-reflect composition, NOT a
 *     naive rotate-the-OUTPUT-vector implementation (they diverge).
 *  4. Multiple incoming angles/axes against an independently-computed
 *     reference composition (reflect(reflect(vOut,axisNormal),rotate(axisNormal,theta))).
 *
 * Task 3 appends: types:'dynamic' gravity smoke test + catch_side guard.
 *
 * Usage:
 *   node --test tests/bounce-physics.test.mjs
 *   node --test        (full suite, from repo root — NOT `node --test tests/`)
 */

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import OnBounce from '../jspsych/src/engine/OnBounce.js';
import {
  reflect,
  rotate,
  applyReflectionDeg,
  stepBounceFrame,
  simulateBounceTrial,
} from '../jspsych/src/utils/bounce-physics.js';

// ─────────────────────────────────────────────────────────────────────────
// Independent reference re-implementation (NOT imported from the module
// under test) — used to compute expected values for the angle/axis table
// so the test doesn't just tautologically call the same functions it is
// verifying.
// ─────────────────────────────────────────────────────────────────────────
function refReflect(v, n) {
  const dot = v.vx * n.x + v.vy * n.y;
  return { vx: v.vx - 2 * dot * n.x, vy: v.vy - 2 * dot * n.y };
}
function refRotate(n, thetaDeg) {
  const rad = (thetaDeg * Math.PI) / 180;
  const c = Math.cos(rad);
  const s = Math.sin(rad);
  return { x: n.x * c - n.y * s, y: n.x * s + n.y * c };
}
const REF_SIDE_NORMAL = { x: 1, y: 0 };
const REF_VERT_NORMAL = { x: 0, y: 1 };

function assertClose(actual, expected, tol = 1e-12, msg = '') {
  assert.ok(
    Math.abs(actual - expected) < tol,
    `${msg} expected ${expected}, got ${actual} (diff ${Math.abs(actual - expected)})`
  );
}

/** Build a fake OnBounce-compatible entity with all fields check_sticky_x/y touch. */
function makeFakeEntity({ vx, vy, restitution, collision_flag }) {
  return {
    vx,
    vy,
    restitution,
    collision_flag,
    gravityX: 0.001,
    gravityY: 0.002,
    redu_vx: true,
    redu_vy: true,
  };
}

// ─────────────────────────────────────────────────────────────────────────
// 1. reflect(v, n) basic identities
// ─────────────────────────────────────────────────────────────────────────

describe('reflect(v, n) basic identities', () => {
  it('reflect about (1,0) negates vx, keeps vy', () => {
    assert.deepStrictEqual(reflect({ vx: 3, vy: 4 }, { x: 1, y: 0 }), { vx: -3, vy: 4 });
  });

  it('reflect about (0,1) negates vy, keeps vx', () => {
    assert.deepStrictEqual(reflect({ vx: 3, vy: 4 }, { x: 0, y: 1 }), { vx: 3, vy: -4 });
  });

  it('double-reflect returns the exact original (involution)', () => {
    const cases = [
      { v: { vx: 0.05, vy: -0.02 }, n: { x: 1, y: 0 } },
      { v: { vx: -0.01, vy: 0.09 }, n: { x: 0, y: 1 } },
      { v: { vx: 0, vy: 0.03 }, n: { x: 1, y: 0 } },
      { v: { vx: -0.5, vy: 0 }, n: { x: 0, y: 1 } },
    ];
    for (const { v, n } of cases) {
      const twice = reflect(reflect(v, n), n);
      assert.deepStrictEqual(twice, v, `involution failed for v=${JSON.stringify(v)} n=${JSON.stringify(n)}`);
    }
  });
});

// ─────────────────────────────────────────────────────────────────────────
// 2. theta=0 reproduces OnBounce EXACTLY (bit-for-bit)
// ─────────────────────────────────────────────────────────────────────────

describe('applyReflectionDeg(entity, 0) reproduces OnBounce.side/vert exactly', () => {
  const VELOCITY_CASES = [
    { vx: 0.05, vy: 0.02 },
    { vx: -0.03, vy: 0.01 },
    { vx: 0.001, vy: -0.09 },
    { vx: -0.0005, vy: 0.0007 },
    { vx: 0.02, vy: 0 },
    { vx: 0, vy: 0.03 },
  ];
  const FLAGS = ['side', 'vert'];
  const RESTITUTIONS = [0.75, 1.0, 0.5, 0.9];

  for (const v of VELOCITY_CASES) {
    for (const flag of FLAGS) {
      for (const r of RESTITUTIONS) {
        it(`vx=${v.vx} vy=${v.vy} flag=${flag} restitution=${r}`, () => {
          // "expected": what the real engine (OnBounce) actually produces.
          const expected = makeFakeEntity({ vx: v.vx, vy: v.vy, restitution: r, collision_flag: flag });
          if (flag === 'side') {
            OnBounce.side(expected, { restitution: r });
          } else {
            OnBounce.vert(expected, { restitution: r });
          }

          // "actual": OnBounce's output fed into applyReflectionDeg at theta=0
          // (Engine's-output-equivalent — bounce-physics.js never sees v_in).
          const actual = makeFakeEntity({
            vx: expected.vx,
            vy: expected.vy,
            restitution: r,
            collision_flag: flag,
          });
          applyReflectionDeg(actual, 0);

          assert.strictEqual(actual.vx, expected.vx, 'vx must match bit-for-bit at theta=0');
          assert.strictEqual(actual.vy, expected.vy, 'vy must match bit-for-bit at theta=0');
        });
      }
    }
  }
});

// ─────────────────────────────────────────────────────────────────────────
// 3. Pitfall-A hand-check: dead-on side hit, reflection_deg=10 -> nonzero vy
// ─────────────────────────────────────────────────────────────────────────

describe('Pitfall A: dead-on side-wall hit under nonzero reflection_deg', () => {
  it('vy=0 incoming, reflection_deg=10 -> outgoing vy is NONZERO', () => {
    const vOut = { vx: -0.5, vy: 0 };
    const thetaDeg = 10;
    const entity = makeFakeEntity({ vx: vOut.vx, vy: vOut.vy, restitution: 1, collision_flag: 'side' });
    applyReflectionDeg(entity, thetaDeg);

    assert.ok(Math.abs(entity.vy) > 0, 'Pitfall A: reflection about a rotated normal must produce nonzero vy from a dead-on hit');

    // Hardcoded expected value from the reference composition, computed
    // independently via raw trig (double-angle identities), NOT by calling
    // the module's own reflect/rotate:
    //   undone = reflect(vOut, (1,0)) = (0.5, 0)
    //   nRot   = (cos(theta), sin(theta))
    //   vNew   = reflect(undone, nRot)
    //          = (-0.5*cos(2*theta), -0.5*sin(2*theta))   [double-angle identities]
    const thetaRad = (thetaDeg * Math.PI) / 180;
    const expectedVx = -0.5 * Math.cos(2 * thetaRad);
    const expectedVy = -0.5 * Math.sin(2 * thetaRad);
    assertClose(entity.vx, expectedVx, 1e-12, 'Pitfall-A vx');
    assertClose(entity.vy, expectedVy, 1e-12, 'Pitfall-A vy');

    // Contrast with a naive (WRONG) "rotate-the-output-vector" implementation
    // — reflection and rotation do not commute (Pitfall A / research Pitfall 6).
    const naiveRotated = refRotate({ x: vOut.vx, y: vOut.vy }, thetaDeg);
    assert.notStrictEqual(entity.vx, naiveRotated.x, 'must NOT match naive rotate-the-output vx');
  });
});

// ─────────────────────────────────────────────────────────────────────────
// 4. Multiple incoming angles/axes vs independently-computed reference
// ─────────────────────────────────────────────────────────────────────────

describe('applyReflectionDeg matches the independent reference composition across angles/axes', () => {
  const TABLE_CASES = [
    { vx: 0.05, vy: 0.02, flag: 'side', thetaDeg: 0 },
    { vx: 0.05, vy: 0.02, flag: 'side', thetaDeg: 15 },
    { vx: -0.03, vy: 0.04, flag: 'vert', thetaDeg: 30 },
    { vx: 0.02, vy: -0.01, flag: 'side', thetaDeg: 45 },
    { vx: -0.08, vy: -0.08, flag: 'vert', thetaDeg: -20 },
    { vx: 0.1, vy: 0.0, flag: 'side', thetaDeg: 90 },
    { vx: 0.0, vy: 0.1, flag: 'vert', thetaDeg: 180 },
  ];

  for (const c of TABLE_CASES) {
    it(`vx=${c.vx} vy=${c.vy} flag=${c.flag} theta=${c.thetaDeg}`, () => {
      const axisNormal = c.flag === 'side' ? REF_SIDE_NORMAL : REF_VERT_NORMAL;
      const vOut = { vx: c.vx, vy: c.vy };
      const undone = refReflect(vOut, axisNormal);
      const nRot = refRotate(axisNormal, c.thetaDeg);
      const expected = refReflect(undone, nRot);

      const entity = makeFakeEntity({ vx: c.vx, vy: c.vy, restitution: 1, collision_flag: c.flag });
      applyReflectionDeg(entity, c.thetaDeg);

      if (c.thetaDeg === 0) {
        assert.strictEqual(entity.vx, expected.vx, 'exact at theta=0');
        assert.strictEqual(entity.vy, expected.vy, 'exact at theta=0');
      } else {
        assertClose(entity.vx, expected.vx, 1e-12, `theta=${c.thetaDeg} vx`);
        assertClose(entity.vy, expected.vy, 1e-12, `theta=${c.thetaDeg} vy`);
      }
    });
  }
});

// ─────────────────────────────────────────────────────────────────────────
// Sanity: bounce-physics.js's other exports exist (stepBounceFrame,
// simulateBounceTrial) — full behavioral coverage lands in Task 3.
// ─────────────────────────────────────────────────────────────────────────

describe('module surface', () => {
  it('exports stepBounceFrame and simulateBounceTrial as functions', () => {
    assert.strictEqual(typeof stepBounceFrame, 'function');
    assert.strictEqual(typeof simulateBounceTrial, 'function');
  });
});

// ─────────────────────────────────────────────────────────────────────────
// Task 3: types:'dynamic' gravity smoke test + catch_side guard.
//
// Bouncing is the FIRST live-mode scenario to construct a types:'dynamic'
// entity through the real engine (research "Critical Finding") — untested
// integration surface, dedicated smoke test required.
// ─────────────────────────────────────────────────────────────────────────

const BASE_BALL = {
  name: 'ball',
  obj: 'circle',
  diameter: 0.06,
  startX: 0.5,
  startY: 0.9,
  startVx: 0,
  startVy: 0,
  restitution: 0.75,
  realGravity: 9.8,
  stickyThreshold: 0.99,
};
const BASE_BOUNDARY = {
  name: 'boundary',
  restitution: 0.75,
  catch_side: null,
};

describe('types:dynamic gravity integration smoke test', () => {
  it('ball falls under gravity (y decreases) over the rollout, velocities stay finite', () => {
    const entityConfigBase = { ball: { ...BASE_BALL }, boundary: { ...BASE_BOUNDARY } };
    const theta = { reflection_deg: 0, restitution_mult: 1, gravity_mult: 1 };
    const result = simulateBounceTrial(entityConfigBase, theta, { maxFrames: 15 });

    assert.strictEqual(result.frames.length, 15);
    const firstY = result.frames[0].y;
    const lastY = result.frames[result.frames.length - 1].y;
    assert.ok(lastY < firstY, `expected y to decrease under gravity: first=${firstY} last=${lastY}`);

    for (const f of result.frames) {
      assert.ok(Number.isFinite(f.vx), 'vx must stay finite');
      assert.ok(Number.isFinite(f.vy), 'vy must stay finite');
      assert.ok(!Number.isNaN(f.x) && !Number.isNaN(f.y), 'position must never be NaN');
    }
  });

  it('gravity_mult=0 vs gravity_mult=1 produce DIFFERENT y-trajectories (Pitfall B: gravity_mult must not be silently inert)', () => {
    const entityConfigBase = { ball: { ...BASE_BALL }, boundary: { ...BASE_BOUNDARY } };
    const thetaOn = { reflection_deg: 0, restitution_mult: 1, gravity_mult: 1 };
    const thetaOff = { reflection_deg: 0, restitution_mult: 1, gravity_mult: 0 };

    const on = simulateBounceTrial(entityConfigBase, thetaOn, { maxFrames: 15 });
    const off = simulateBounceTrial(entityConfigBase, thetaOff, { maxFrames: 15 });

    assert.notDeepStrictEqual(on.frames, off.frames);
    // gravity_mult=0 -> realGravity=0 -> no vy accumulation -> y stays exactly at startY.
    assert.strictEqual(off.frames[off.frames.length - 1].y, entityConfigBase.ball.startY);
    assert.ok(on.frames[on.frames.length - 1].y < off.frames[off.frames.length - 1].y);
  });

  it('wall bounce under gravity: a side collision_flag appears and vx sign flips (restitution-scaled)', () => {
    const entityConfigBase = {
      ball: { ...BASE_BALL, startX: 0.9, startY: 0.5, startVx: 0.05, startVy: 0 },
      boundary: { ...BASE_BOUNDARY },
    };
    const theta = { reflection_deg: 0, restitution_mult: 1, gravity_mult: 1 };
    const result = simulateBounceTrial(entityConfigBase, theta, { maxFrames: 20 });

    const firstSideIdx = result.frames.findIndex((f) => f.collision_flag === 'side');
    assert.ok(firstSideIdx >= 0, 'expected at least one side-wall collision');

    const beforeVx = firstSideIdx === 0 ? entityConfigBase.ball.startVx : result.frames[firstSideIdx - 1].vx;
    const afterVx = result.frames[firstSideIdx].vx;
    assert.ok(
      Math.sign(beforeVx) !== Math.sign(afterVx) || afterVx === 0,
      `expected vx sign flip on side-wall bounce: before=${beforeVx} after=${afterVx}`
    );
  });

  it('catch_side:null guard: no frame ever reports a catch collision (Pitfall C)', () => {
    const entityConfigBase = {
      ball: { ...BASE_BALL, startX: 0.9, startY: 0.5, startVx: 0.05, startVy: 0.03 },
      boundary: { ...BASE_BOUNDARY },
    };
    const theta = { reflection_deg: 5, restitution_mult: 1, gravity_mult: 1 };
    const result = simulateBounceTrial(entityConfigBase, theta, { maxFrames: 40 });

    assert.strictEqual(result.sawCatch, false);
    assert.ok(!result.frames.some((f) => f.collision_flag === 'catch'));
  });
});
