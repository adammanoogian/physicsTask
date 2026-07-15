/**
 * scenario-wiring.test.mjs
 *
 * SCEN-03/SCEN-04 append-only + nested-dispatch contract lock (Plan 08-03).
 *
 * physics-trial.js and experiment.js both use browser globals (jsPsych,
 * window, canvas) and cannot be imported in bare Node — so this test proves
 * the wiring CONTRACT at two levels instead:
 *   1) Registry level: getScenario/getScenarioIdForArena resolve correctly
 *      (the exact resolvers experiment.js uses instead of a literal).
 *   2) Simulated endTrial-merge level: replays the SAME Object.assign logic
 *      physics-trial.js's endTrial() applies —
 *        Object.assign(trialData, {
 *          scenario_id,
 *          ...Object.fromEntries(thetaKeys.map(k => ['theta_'+k, value])),
 *        })
 *      — against a fake trialData mirroring the disc row's existing keys, to
 *      prove the widening is append-only (theta_ prefix collision-free) and
 *      that michotte's empty thetaKeys keeps the rect widening minimal
 *      (scenario_id only, no theta_* columns).
 *
 * config.js reads window.innerWidth/innerHeight at import time, so a minimal
 * window stub is installed before the dynamic import (mirrors
 * config-staircase.test.mjs / config-scenario.test.mjs).
 *
 * Usage:
 *   node --test tests/scenario-wiring.test.mjs
 */

import { describe, it, before } from 'node:test';
import assert from 'node:assert/strict';
import { getScenario, getScenarioIdForArena, SCENARIOS } from '../jspsych/src/scenarios/registry.js';

let CONFIG;

before(async () => {
  if (typeof globalThis.window === 'undefined') {
    globalThis.window = { innerWidth: 1920, innerHeight: 1080 };
  }
  ({ CONFIG } = await import('../jspsych/src/config.js'));
});

// Replays physics-trial.js's endTrial() append-only merge exactly.
function applyScenarioWidening(trialData, scenarioId, scenarioTheta) {
  Object.assign(trialData, {
    scenario_id: scenarioId,
    ...Object.fromEntries(
      Object.entries(scenarioTheta ?? {}).map(([key, value]) => [`theta_${key}`, value])
    ),
  });
  return trialData;
}

describe('SCEN-04: append-only widening — disc row (non-empty thetaKeys)', () => {
  const discLaunch = getScenario('disc_launch');

  // Fake disc trialData mirroring the EXISTING disc row's pre-widening keys
  // (see physics-trial.js's endTrial disc schema). Several of these share a
  // BASE NAME with a thetaKey (egress_deg, overlap, moving_mass,
  // speed_factor) on purpose — this is the exact scenario the theta_ prefix
  // must protect against.
  const originalTrialData = {
    egress_deg: 0,
    overlap: 1,
    temporal_frames: 0,
    moving_mass: null,
    speed_factor: 1,
    mass_ratio_k: 1,
    arena_mode: 'disc',
  };
  const originalKeys = Object.keys(originalTrialData);
  const originalSnapshot = { ...originalTrialData };

  // The per-trial drawn theta vector (raw, unprefixed key names matching
  // discThetaKeys) — analogous to experiment.js's discScenarioTheta(dt).
  const drawnTheta = {
    egress_deg: -25,
    overlap: 1.25,
    temporal: 10,
    moving_mass: 2,
    speed_factor: 1.5,
  };

  const merged = applyScenarioWidening(originalTrialData, 'disc_launch', drawnTheta);

  it('scenario_id is present', () => {
    assert.equal(merged.scenario_id, 'disc_launch');
  });

  it('every drawn theta key is emitted with the theta_ prefix', () => {
    for (const key of discLaunch.thetaKeys) {
      assert.ok(
        Object.prototype.hasOwnProperty.call(merged, `theta_${key}`),
        `expected theta_${key} to be present`
      );
      assert.equal(merged[`theta_${key}`], drawnTheta[key]);
    }
  });

  it('no theta_* column name collides with (equals) an existing original column name', () => {
    for (const key of discLaunch.thetaKeys) {
      const prefixed = `theta_${key}`;
      assert.ok(
        !originalKeys.includes(prefixed),
        `theta_${key} must not equal any pre-existing column name`
      );
    }
  });

  it('append-only: every original key is still present with its unchanged value', () => {
    for (const key of originalKeys) {
      assert.ok(Object.prototype.hasOwnProperty.call(merged, key), `expected original key ${key} to survive`);
      assert.equal(merged[key], originalSnapshot[key], `expected ${key} to be unchanged`);
    }
  });
});

describe('SCEN-04: append-only widening — rect row (michotte, empty thetaKeys)', () => {
  it("michotte's thetaKeys is []", () => {
    assert.deepEqual(getScenario('michotte').thetaKeys, []);
  });

  it('merging michotte scenario_theta emits ONLY scenario_id — no theta_* columns', () => {
    const rectTrialData = {
      'PhysicsBlock.thisN': 0,
      path_number: 0,
      catch_x: 0.1,
      catch_y: -0.2,
    };
    const originalKeys = Object.keys(rectTrialData);

    const merged = applyScenarioWidening(rectTrialData, 'michotte', getScenario('michotte').neutralTheta);

    assert.equal(merged.scenario_id, 'michotte');
    const addedKeys = Object.keys(merged).filter((k) => !originalKeys.includes(k));
    assert.deepEqual(addedKeys, ['scenario_id']);
    assert.equal(Object.keys(merged).some((k) => k.startsWith('theta_')), false);
  });
});

describe('SCEN-01 rect-default-path guard: registry neutralTheta for CONFIG.SCENARIO', () => {
  it('getScenario(CONFIG.SCENARIO).neutralTheta exists (guards the rect default path)', () => {
    const descriptor = getScenario(CONFIG.SCENARIO);
    assert.notEqual(descriptor.neutralTheta, undefined);
    assert.equal(typeof descriptor.neutralTheta, 'object');
  });
});

describe('SCEN-02 consumer-boundary lock: getScenarioIdForArena is the resolver experiment.js uses', () => {
  it("getScenarioIdForArena('disc') resolves to a key present in SCENARIOS", () => {
    const discScenarioId = getScenarioIdForArena('disc');
    assert.ok(Object.prototype.hasOwnProperty.call(SCENARIOS, discScenarioId));
  });

  it("getScenarioIdForArena('rect') resolves to a key present in SCENARIOS", () => {
    const rectScenarioId = getScenarioIdForArena('rect');
    assert.ok(Object.prototype.hasOwnProperty.call(SCENARIOS, rectScenarioId));
  });
});
