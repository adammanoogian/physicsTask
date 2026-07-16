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

  it('SCENARIOS holds only per-scenario config blocks added by later phases (Phase 9: bounce, Phase 10: projectile)', () => {
    // Phase 8 landed CONFIG.SCENARIOS as {} (no per-scenario config yet); Phase
    // 9 (Bouncing) was the first phase to populate it via CONFIG.SCENARIOS.bounce,
    // Phase 10 (Projectile) adds CONFIG.SCENARIOS.projectile the same way (see
    // config.js's additive-only assignments after the object literal). Still
    // additive/inert: no OTHER scenario id is present, and both blocks are
    // inert until their respective wiring plans read them.
    assert.deepEqual(Object.keys(CONFIG.SCENARIOS), ['bounce', 'projectile']);
    assert.equal(typeof CONFIG.SCENARIOS.bounce, 'object');
    assert.equal(typeof CONFIG.SCENARIOS.projectile, 'object');
  });

  it('SCENARIO_BLOCKS defaults to null (no block machinery runs)', () => {
    assert.equal(CONFIG.SCENARIO_BLOCKS, null);
  });

  it('XDV.prompt_templates.projectile is a non-empty string', () => {
    assert.equal(typeof CONFIG.XDV.prompt_templates.projectile, 'string');
    assert.ok(CONFIG.XDV.prompt_templates.projectile.length > 0);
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
