/**
 * scenario-arena.test.mjs
 *
 * BNCE-06 contract lock for jspsych/src/utils/scenario-arena.js — Bouncing's
 * free-2D-click arena delegate, the FIRST registry `delegate` to be populated
 * (see 09-RESEARCH.md "scenario-arena.js Shape"):
 *   - buildBounceEntities builds a dynamic-gravity ball + a catch_side:null
 *     Boundary from an entity_config (Pitfalls B/C).
 *   - isClickInArena accepts a click ANYWHERE inside the [0,1]-engine-box->
 *     norm arena (free-2D-click), not a fixed bottom strip — proven via a
 *     top click AND a bottom-strip click both scoring true, contrasted with
 *     the rect CATCH_ZONE bottom-strip-only precedent.
 *   - isClickInArena reuses coordinates.js's hitTestRect (scenario-agnostic
 *     pure math), not a reinvented rectangle test.
 *
 * Usage:
 *   node --test tests/scenario-arena.test.mjs
 */

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildBounceEntities,
  isClickInArena,
} from '../jspsych/src/utils/scenario-arena.js';
import { hitTestRect } from '../jspsych/src/utils/coordinates.js';

describe('buildBounceEntities', () => {
  const entity_config = {
    ball: { name: 'ball', diameter: 0.06, types: 'dynamic' },
    boundary: { catch_side: null },
  };
  const [ball, boundary] = buildBounceEntities(entity_config);

  it('returns exactly 2 entities: [ball, boundary]', () => {
    assert.equal(buildBounceEntities(entity_config).length, 2);
  });

  it('ball is dynamic (required for gravity_mult to be live, Pitfall B)', () => {
    assert.equal(ball.types, 'dynamic');
  });

  it("boundary.catch_side === null (all four walls bounce, Pitfall C)", () => {
    assert.equal(boundary.catch_side, null);
  });
});

describe('isClickInArena: free-2D-click (BNCE-06 differentiator from CATCH_ZONE)', () => {
  it('true for the arena centre (0, 0)', () => {
    assert.equal(isClickInArena(0, 0), true);
  });

  it('true for a top-corner click (0.4, 0.4)', () => {
    assert.equal(isClickInArena(0.4, 0.4), true);
  });

  it('true for a bottom-strip click (0, -0.4)', () => {
    assert.equal(isClickInArena(0, -0.4), true);
  });

  it('true for an UPPER click (0, 0.4) — proves NOT constrained to the bottom strip', () => {
    assert.equal(isClickInArena(0, 0.4), true);
  });

  it('false for a click outside the arena box (0.6, 0.6)', () => {
    assert.equal(isClickInArena(0.6, 0.6), false);
  });

  it('delegates to hitTestRect (same boolean as a direct call for a sample point)', () => {
    const direct = hitTestRect(0.3, -0.2, 0, 0, 1, 1);
    assert.equal(isClickInArena(0.3, -0.2), direct);
  });

  it('accepts a custom arenaBoundsNorm override', () => {
    const bounds = { cx: 0.5, cy: 0.5, w: 0.2, h: 0.2 };
    assert.equal(isClickInArena(0.5, 0.5, bounds), true);
    assert.equal(isClickInArena(0, 0, bounds), false);
  });
});
