/**
 * config-staircase.test.mjs
 *
 * Node.js unit tests locking the Phase 7 additive-default contract in
 * jspsych/src/config.js: CONFIG.DISC's new response_mode/blocks/reference/
 * occlusion_trigger/visible_post_collision_frames_levels keys must all be
 * inert at their defaults (reproducing the existing continuous rim-click
 * disc path byte-for-byte), and CONFIG.STAIRCASE must expose a fully
 * config-driven procedure/condition surface with its own rng seed.
 *
 * config.js reads `window.innerWidth`/`window.innerHeight` at import time
 * (CANVAS_WIDTH/HEIGHT), so a minimal `window` stub is installed on
 * globalThis before the dynamic import — mirrors how experiment.js
 * overwrites these before use in the browser.
 *
 * Usage:
 *   node --test tests/config-staircase.test.mjs
 */

import { describe, it, before } from 'node:test';
import assert from 'node:assert/strict';

let CONFIG;

before(async () => {
  if (typeof globalThis.window === 'undefined') {
    globalThis.window = { innerWidth: 1920, innerHeight: 1080 };
  }
  ({ CONFIG } = await import('../jspsych/src/config.js'));
});

describe('CONFIG.DISC additive defaults are inert (Phase 6 path byte-identical)', () => {
  it("response_mode defaults to 'estimation'", () => {
    assert.equal(CONFIG.DISC.response_mode, 'estimation');
  });

  it('blocks defaults to null (single continuous block, no block machinery runs)', () => {
    assert.equal(CONFIG.DISC.blocks, null);
  });

  it("occlusion_trigger defaults to 'time' (existing wall-clock behavior)", () => {
    assert.equal(CONFIG.DISC.occlusion_trigger, 'time');
  });

  it('visible_post_collision_frames_levels defaults to a single-element array (rng-neutral)', () => {
    assert.ok(Array.isArray(CONFIG.DISC.visible_post_collision_frames_levels));
    assert.equal(CONFIG.DISC.visible_post_collision_frames_levels.length, 1);
  });

  it('reference has numeric tick_len, string color, numeric jitter_deg', () => {
    const { reference } = CONFIG.DISC;
    assert.equal(typeof reference.tick_len, 'number');
    assert.equal(typeof reference.color, 'string');
    assert.equal(typeof reference.jitter_deg, 'number');
  });
});

describe('CONFIG.STAIRCASE is a fully config-driven procedure surface', () => {
  it("method is one of 'adaptive'|'constant'|'hybrid'", () => {
    assert.ok(['adaptive', 'constant', 'hybrid'].includes(CONFIG.STAIRCASE.method));
  });

  it('condition_axes is a non-empty array of strings (config-supplied, not hardcoded axes)', () => {
    const { condition_axes } = CONFIG.STAIRCASE;
    assert.ok(Array.isArray(condition_axes));
    assert.ok(condition_axes.length > 0);
    for (const axis of condition_axes) {
      assert.equal(typeof axis, 'string');
    }
  });

  it('response_keys has cw and ccw string entries', () => {
    const { response_keys } = CONFIG.STAIRCASE;
    assert.equal(typeof response_keys.cw, 'string');
    assert.equal(typeof response_keys.ccw, 'string');
  });

  it('seed !== CONFIG.DISC.seed (separate rng streams — anti-pattern guard)', () => {
    assert.notEqual(CONFIG.STAIRCASE.seed, CONFIG.DISC.seed);
  });
});
