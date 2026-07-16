/**
 * bounce-feedback.test.mjs
 *
 * Node.js unit tests for createScenarioFeedbackTrial (feedback-trial.js,
 * Phase 9 BNCE-07) — the scenario-generic (free-2D-endpoint) feedback
 * builder, Bouncing's first consumer.
 *
 * feedback-trial.js's FeedbackTrialPlugin class references the `jsPsych`
 * global at its static `info` property (module-load time) AND imports
 * config.js, which reads window.innerWidth/innerHeight at import time —
 * both are stubbed on globalThis before the dynamic import, mirroring
 * tests/disc-arena-reference.test.mjs / tests/config-scenario.test.mjs.
 *
 * Kept to the pure resolution logic (createScenarioFeedbackTrial's numeric
 * outputs) — FeedbackTrialPlugin's canvas render is browser-only and is not
 * exercised here. The CONFIG.FEEDBACK.reward_target dispatch itself lives
 * inside the plugin's trial() method (canvas-rendering code); its selection
 * formula is replayed verbatim in a local helper below, mirroring how
 * tests/scenario-wiring.test.mjs replays physics-trial.js's endTrial merge
 * logic instead of importing a browser-only file's internals directly.
 *
 * Usage:
 *   node --test tests/bounce-feedback.test.mjs
 */

import { describe, it, before } from 'node:test';
import assert from 'node:assert/strict';

let createScenarioFeedbackTrial;

before(async () => {
  if (typeof globalThis.window === 'undefined') {
    globalThis.window = { innerWidth: 1920, innerHeight: 1080 };
  }
  if (typeof globalThis.jsPsych === 'undefined') {
    // Only the ParameterType members feedback-trial.js's static info
    // actually references (INT, FLOAT, STRING, OBJECT) need to exist —
    // values are irrelevant to this test, jsPsych never runs a real trial.
    globalThis.jsPsych = {
      ParameterType: { INT: 'INT', FLOAT: 'FLOAT', STRING: 'STRING', OBJECT: 'OBJECT', BOOL: 'BOOL', IMAGE: 'IMAGE' },
    };
  }
  ({ createScenarioFeedbackTrial } = await import('../jspsych/src/plugins/feedback-trial.js'));
});

const TOL = 1e-12;

/**
 * Minimal fake jsPsych instance supporting exactly the
 * `.data.get().filter({...}).last(n).values()` chain createScenarioFeedbackTrial
 * (and createFeedbackTrial/createDiscFeedbackTrial) use for lazy lookups.
 *
 * @param {object[]} rows - fake jsPsych data rows (in chronological order)
 * @returns {object} fake jsPsych instance
 */
function makeFakeJsPsych(rows) {
  return {
    data: {
      get() {
        return {
          filter(criteria) {
            const filtered = rows.filter((row) =>
              Object.entries(criteria).every(([k, v]) => row[k] === v)
            );
            return { last: (n) => ({ values: () => filtered.slice(-n) }) };
          },
        };
      },
    },
  };
}

/**
 * Replays FeedbackTrialPlugin's rect-mode CONFIG.FEEDBACK.reward_target
 * selection formula verbatim (feedback-trial.js trial() method) against a
 * resolved (non-lazy) trial node, so the dispatch itself can be verified
 * without importing browser-only canvas code.
 *
 * @param {object} trial - resolved trial fields (pv/pa/feedback endpoint_x/y as numbers)
 * @param {string} target - 'pv' | 'pa' | 'displayed'
 * @returns {{x: number, y: number}}
 */
function resolveScoringEndpoint(trial, target) {
  if (target === 'pv') return { x: trial.pv_endpoint_x, y: trial.pv_endpoint_y };
  if (target === 'pa') return { x: trial.pa_endpoint_x, y: trial.pa_endpoint_y };
  return { x: trial.feedback_endpoint_x, y: trial.feedback_endpoint_y };
}

/** Resolve a value that may be a plain number or a lazy (arrow-fn) closure. */
function resolve(v) {
  return typeof v === 'function' ? v() : v;
}

describe('createScenarioFeedbackTrial: engine-space -> norm-space conversion', () => {
  // scenarioParams.pv_endpoint/pa_endpoint are ENGINE [0,1]-space
  // coordinates (bounce.js's V.final/G.final) — the builder must convert
  // via the same -0.5 offset physics-trial.js's live loop uses.
  const scenarioParams = {
    pv_endpoint: { x: 0.7, y: 0.6 }, // -> norm (0.2, 0.1)
    pa_endpoint: { x: 0.5, y: 0.5 }, // -> norm (0, 0)
  };

  it('bias=0 -> feedback endpoint equals PV (converted)', () => {
    const trial = createScenarioFeedbackTrial(0, 0, scenarioParams, makeFakeJsPsych([]));
    assert.ok(Math.abs(resolve(trial.feedback_endpoint_x) - 0.2) < TOL);
    assert.ok(Math.abs(resolve(trial.feedback_endpoint_y) - 0.1) < TOL);
  });

  it('bias=1 -> feedback endpoint equals PA (converted)', () => {
    const trial = createScenarioFeedbackTrial(0, 1, scenarioParams, makeFakeJsPsych([]));
    assert.ok(Math.abs(resolve(trial.feedback_endpoint_x) - 0) < TOL);
    assert.ok(Math.abs(resolve(trial.feedback_endpoint_y) - 0) < TOL);
  });

  it('bias=0.5 -> feedback endpoint is the exact PV/PA midpoint', () => {
    const trial = createScenarioFeedbackTrial(0, 0.5, scenarioParams, makeFakeJsPsych([]));
    assert.ok(Math.abs(resolve(trial.feedback_endpoint_x) - 0.1) < TOL);
    assert.ok(Math.abs(resolve(trial.feedback_endpoint_y) - 0.05) < TOL);
  });

  it('pv_endpoint_x/y and pa_endpoint_x/y are also emitted in norm space (converted)', () => {
    const trial = createScenarioFeedbackTrial(0, 0.5, scenarioParams, makeFakeJsPsych([]));
    assert.ok(Math.abs(resolve(trial.pv_endpoint_x) - 0.2) < TOL);
    assert.ok(Math.abs(resolve(trial.pv_endpoint_y) - 0.1) < TOL);
    assert.ok(Math.abs(resolve(trial.pa_endpoint_x) - 0) < TOL);
    assert.ok(Math.abs(resolve(trial.pa_endpoint_y) - 0) < TOL);
  });
});

describe('createScenarioFeedbackTrial: PA-missing collapses to PV', () => {
  const scenarioParamsNoPa = { pv_endpoint: { x: 0.7, y: 0.6 } }; // no pa_endpoint

  it('bias=1 with no pa_endpoint still resolves feedback endpoint to PV (norm-converted)', () => {
    const trial = createScenarioFeedbackTrial(0, 1, scenarioParamsNoPa, makeFakeJsPsych([]));
    assert.ok(Math.abs(resolve(trial.feedback_endpoint_x) - 0.2) < TOL);
    assert.ok(Math.abs(resolve(trial.feedback_endpoint_y) - 0.1) < TOL);
    // pa_endpoint_x/y themselves also collapse to PV (not left at 0/undefined)
    assert.ok(Math.abs(resolve(trial.pa_endpoint_x) - 0.2) < TOL);
    assert.ok(Math.abs(resolve(trial.pa_endpoint_y) - 0.1) < TOL);
  });

  it('bias=0.5 with no pa_endpoint still resolves feedback endpoint to PV (formula collapses)', () => {
    const trial = createScenarioFeedbackTrial(0, 0.5, scenarioParamsNoPa, makeFakeJsPsych([]));
    assert.ok(Math.abs(resolve(trial.feedback_endpoint_x) - 0.2) < TOL);
    assert.ok(Math.abs(resolve(trial.feedback_endpoint_y) - 0.1) < TOL);
  });
});

describe('createScenarioFeedbackTrial: reward_target selection picks the intended endpoint', () => {
  // Computed in before() (not at describe-body scope) — createScenarioFeedbackTrial
  // is only assigned once the top-level before() hook's dynamic import resolves,
  // and describe bodies run synchronously at registration time, before any
  // before() hook (including the outer one) has run.
  let resolved;

  before(() => {
    const scenarioParams = {
      pv_endpoint: { x: 0.7, y: 0.6 }, // -> norm (0.2, 0.1)
      pa_endpoint: { x: 0.5, y: 0.5 }, // -> norm (0, 0)
    };
    const trial = createScenarioFeedbackTrial(0, 0.5, scenarioParams, makeFakeJsPsych([]));
    resolved = {
      pv_endpoint_x: resolve(trial.pv_endpoint_x),
      pv_endpoint_y: resolve(trial.pv_endpoint_y),
      pa_endpoint_x: resolve(trial.pa_endpoint_x),
      pa_endpoint_y: resolve(trial.pa_endpoint_y),
      feedback_endpoint_x: resolve(trial.feedback_endpoint_x),
      feedback_endpoint_y: resolve(trial.feedback_endpoint_y),
    };
  });

  it("reward_target='pv' selects the PV endpoint", () => {
    const scoring = resolveScoringEndpoint(resolved, 'pv');
    assert.ok(Math.abs(scoring.x - 0.2) < TOL);
    assert.ok(Math.abs(scoring.y - 0.1) < TOL);
  });

  it("reward_target='pa' selects the PA endpoint", () => {
    const scoring = resolveScoringEndpoint(resolved, 'pa');
    assert.ok(Math.abs(scoring.x - 0) < TOL);
    assert.ok(Math.abs(scoring.y - 0) < TOL);
  });

  it("reward_target='displayed' selects the bias-interpolated feedback (ghost) endpoint", () => {
    const scoring = resolveScoringEndpoint(resolved, 'displayed');
    assert.ok(Math.abs(scoring.x - 0.1) < TOL);
    assert.ok(Math.abs(scoring.y - 0.05) < TOL);
  });
});

describe('createScenarioFeedbackTrial: lazy fallback (no scenarioParams)', () => {
  const fakeRows = [
    {
      trial_part: 'physics_trial',
      trial_index: 3,
      catch_x: 0.15,
      catch_y: -0.12,
      true_endpoint_x: 0.22,
      true_endpoint_y: 0.18,
    },
  ];

  it('PV falls back to the previous physics trial row\'s true_endpoint_x/y (already norm-space, no conversion)', () => {
    const trial = createScenarioFeedbackTrial(3, 0, null, makeFakeJsPsych(fakeRows));
    assert.equal(typeof trial.pv_endpoint_x, 'function');
    assert.ok(Math.abs(resolve(trial.pv_endpoint_x) - 0.22) < TOL);
    assert.ok(Math.abs(resolve(trial.pv_endpoint_y) - 0.18) < TOL);
    // bias=0 -> feedback endpoint === PV
    assert.ok(Math.abs(resolve(trial.feedback_endpoint_x) - 0.22) < TOL);
    assert.ok(Math.abs(resolve(trial.feedback_endpoint_y) - 0.18) < TOL);
  });

  it('catch_x/catch_y are ALWAYS lazy, resolving from the same physics trial row', () => {
    const trial = createScenarioFeedbackTrial(3, 0, null, makeFakeJsPsych(fakeRows));
    assert.equal(typeof trial.catch_x, 'function');
    assert.equal(typeof trial.catch_y, 'function');
    assert.ok(Math.abs(resolve(trial.catch_x) - 0.15) < TOL);
    assert.ok(Math.abs(resolve(trial.catch_y) - (-0.12)) < TOL);
  });

  it('with no matching physics_trial row, lazy PV/catch fall back to 0 (not a crash)', () => {
    const trial = createScenarioFeedbackTrial(99, 0, null, makeFakeJsPsych(fakeRows));
    assert.equal(resolve(trial.pv_endpoint_x), 0);
    assert.equal(resolve(trial.pv_endpoint_y), 0);
    assert.equal(resolve(trial.catch_x), 0);
    assert.equal(resolve(trial.catch_y), 0);
  });
});

describe('createScenarioFeedbackTrial: node shape', () => {
  it('bias defaults to CONFIG.FEEDBACK.default_bias when biasOverride is not a finite number', async () => {
    const { CONFIG } = await import('../jspsych/src/config.js');
    const scenarioParams = { pv_endpoint: { x: 0.7, y: 0.6 }, pa_endpoint: { x: 0.5, y: 0.5 } };
    const trial = createScenarioFeedbackTrial(0, undefined, scenarioParams, makeFakeJsPsych([]));
    assert.equal(trial.feedback_bias, CONFIG.FEEDBACK.default_bias);
  });

  it('carries trial_index, canvas dims, and data.trial_part="feedback"', () => {
    const scenarioParams = { pv_endpoint: { x: 0.7, y: 0.6 }, pa_endpoint: { x: 0.5, y: 0.5 } };
    const trial = createScenarioFeedbackTrial(7, 0.25, scenarioParams, makeFakeJsPsych([]));
    assert.equal(trial.trial_index, 7);
    assert.equal(trial.canvas_width, globalThis.window.innerWidth);
    assert.equal(trial.canvas_height, globalThis.window.innerHeight);
    assert.deepEqual(trial.data, { trial_part: 'feedback', trial_index: 7 });
    assert.equal(trial.feedback_bias, 0.25);
  });
});
