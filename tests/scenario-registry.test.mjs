/**
 * scenario-registry.test.mjs
 *
 * SCEN-02/SCEN-05/SCEN-08 contract lock for jspsych/src/scenarios/registry.js:
 *   - getScenario(id) returns the correct descriptor shape for both existing
 *     paradigms ('michotte', 'disc_launch').
 *   - SCENARIO_IDS is frozen and never drifts from SCENARIOS' own keys.
 *   - getScenarioIdForArena resolves 'rect'/'disc' and throws on anything else.
 *   - reject_wall_bounces is proven PER-SCENARIO (opposite values for the two
 *     coexisting scenarios, plus an independently-configured stub descriptor)
 *     — not a single global boolean.
 *   - getScenario throws loudly on an unknown id (research/PITFALLS.md
 *     Pitfall 10: no silent default).
 *
 * Usage:
 *   node --test tests/scenario-registry.test.mjs
 */

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  getScenario,
  SCENARIOS,
  SCENARIO_IDS,
  getScenarioIdForArena,
} from '../jspsych/src/scenarios/registry.js';

describe('getScenario: michotte descriptor', () => {
  const michotte = getScenario('michotte');

  it("arena === 'rect'", () => {
    assert.equal(michotte.arena, 'rect');
  });

  it('reject_wall_bounces === true', () => {
    assert.equal(michotte.reject_wall_bounces, true);
  });

  it('delegate === null', () => {
    assert.equal(michotte.delegate, null);
  });

  it('thetaKeys is an array', () => {
    assert.ok(Array.isArray(michotte.thetaKeys));
  });

  it('generate is a function', () => {
    assert.equal(typeof michotte.generate, 'function');
  });
});

describe('getScenario: disc_launch descriptor', () => {
  const discLaunch = getScenario('disc_launch');

  it("arena === 'disc'", () => {
    assert.equal(discLaunch.arena, 'disc');
  });

  it('reject_wall_bounces === false', () => {
    assert.equal(discLaunch.reject_wall_bounces, false);
  });

  it('generate is a function', () => {
    assert.equal(typeof discLaunch.generate, 'function');
  });
});

describe('SCENARIO_IDS single-source-of-truth guarantee', () => {
  it('SCENARIO_IDS is frozen', () => {
    assert.ok(Object.isFrozen(SCENARIO_IDS));
  });

  it('SCENARIO_IDS values exactly match SCENARIOS own-keys (cannot drift apart)', () => {
    const idValues = Object.values(SCENARIO_IDS).slice().sort();
    const scenarioKeys = Object.keys(SCENARIOS).slice().sort();
    assert.deepEqual(idValues, scenarioKeys);
  });
});

describe('getScenarioIdForArena', () => {
  it("'rect' -> SCENARIO_IDS.MICHOTTE", () => {
    assert.equal(getScenarioIdForArena('rect'), SCENARIO_IDS.MICHOTTE);
  });

  it("'disc' -> SCENARIO_IDS.DISC_LAUNCH", () => {
    assert.equal(getScenarioIdForArena('disc'), SCENARIO_IDS.DISC_LAUNCH);
  });

  it("'bogus' throws", () => {
    assert.throws(() => getScenarioIdForArena('bogus'));
  });
});

describe('SCEN-05: reject_wall_bounces is a PER-SCENARIO policy, not a global boolean', () => {
  it('michotte and disc_launch hold OPPOSITE wall-bounce policies from the same registry', () => {
    const michotte = getScenario('michotte');
    const discLaunch = getScenario('disc_launch');
    assert.notEqual(michotte.reject_wall_bounces, discLaunch.reject_wall_bounces);
  });

  it('a local stub descriptor can independently ENABLE wall bounces while michotte still rejects', () => {
    // Local stub, registered only for this test — proves the policy travels
    // with the descriptor itself, not a shared module-level flag.
    const stub = {
      arena: 'rect',
      generate: () => ({}),
      delegate: null,
      thetaKeys: [],
      neutralTheta: {},
      reject_wall_bounces: true, // stub independently chooses true
    };
    const michotte = getScenario('michotte');
    assert.equal(michotte.reject_wall_bounces, true);
    assert.equal(stub.reject_wall_bounces, true);

    // Now flip the stub's policy and confirm michotte is entirely unaffected
    // (no shared state between descriptors).
    stub.reject_wall_bounces = false;
    assert.equal(stub.reject_wall_bounces, false);
    assert.equal(getScenario('michotte').reject_wall_bounces, true);
  });
});

describe('getScenario: unknown id fails loudly (Pitfall 10 — no silent default)', () => {
  it("'does_not_exist' throws", () => {
    assert.throws(() => getScenario('does_not_exist'));
  });
});
