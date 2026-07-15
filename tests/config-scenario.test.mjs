/**
 * config-scenario.test.mjs
 *
 * Node.js unit tests locking the Phase 8 additive-default contract in
 * jspsych/src/config.js: the new CONFIG.SCENARIO / CONFIG.SCENARIOS /
 * CONFIG.SCENARIO_BLOCKS keys must all be inert at their defaults — no
 * existing code path reads them yet, so rect (Michotte) and disc-mode
 * behaviour must stay byte-for-byte unchanged (SCEN-01 partial).
 *
 * config.js reads `window.innerWidth`/`window.innerHeight` at import time
 * (CANVAS_WIDTH/HEIGHT), so a minimal `window` stub is installed on
 * globalThis before the dynamic import — mirrors config-staircase.test.mjs.
 *
 * Usage:
 *   node --test tests/config-scenario.test.mjs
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

describe('CONFIG scenario keys are additive and inert at their defaults', () => {
  it("SCENARIO defaults to 'michotte' (reproduces existing rect behaviour)", () => {
    assert.equal(CONFIG.SCENARIO, 'michotte');
  });

  it('SCENARIOS defaults to an empty object (no per-scenario config yet)', () => {
    assert.deepEqual(CONFIG.SCENARIOS, {});
  });

  it('SCENARIO_BLOCKS defaults to null (no block machinery runs)', () => {
    assert.equal(CONFIG.SCENARIO_BLOCKS, null);
  });
});

describe('regression: pre-existing arena config unchanged by the additive keys', () => {
  it('CONFIG.ARENA_MODE is still present', () => {
    assert.equal(typeof CONFIG.ARENA_MODE, 'string');
  });

  it('CONFIG.DISC is still present with its expected shape', () => {
    assert.equal(typeof CONFIG.DISC, 'object');
    assert.notEqual(CONFIG.DISC, null);
    assert.equal(typeof CONFIG.DISC.arena_radius, 'number');
  });
});
