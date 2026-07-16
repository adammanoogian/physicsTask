/**
 * bounce-timeline.test.mjs
 *
 * Node.js unit tests for the Bouncing scenario block's XDV-01 config gating
 * (experiment.js, Phase 9 BNCE-06/07/XDV-01) and its scenario-block
 * assembly contract.
 *
 * experiment.js itself cannot be imported in bare Node (it calls
 * initJsPsych at module load and reads window.innerWidth at import time —
 * a real browser/jsPsych environment), so this test replays the EXACT
 * gating decision experiment.js's Bouncing block makes (a pure predicate,
 * `resolveXdvRatingNode` below, mirroring `if (CONFIG.XDV.enabled) { ... }`
 * verbatim) and locks it against the real CONFIG.XDV defaults — the same
 * "replay the logic, assert against real CONFIG" strategy
 * tests/scenario-wiring.test.mjs and tests/bounce-feedback.test.mjs use for
 * other browser-only files.
 *
 * config.js reads window.innerWidth/innerHeight at import time, so a
 * minimal window stub is installed before the dynamic import (mirrors
 * tests/scenario-wiring.test.mjs / tests/bounce-feedback.test.mjs).
 *
 * Usage:
 *   node --test tests/bounce-timeline.test.mjs
 */

import { describe, it, before } from 'node:test';
import assert from 'node:assert/strict';
import { SCENARIO_IDS } from '../jspsych/src/scenarios/registry.js';

let CONFIG;

before(async () => {
  if (typeof globalThis.window === 'undefined') {
    globalThis.window = { innerWidth: 1920, innerHeight: 1080 };
  }
  ({ CONFIG } = await import('../jspsych/src/config.js'));
});

/**
 * Replays experiment.js's Bouncing-block XDV-01 gating decision verbatim:
 *   if (CONFIG.XDV.enabled) {
 *     const xdvNode = createConfidenceSlider(i);
 *     xdvNode.stimulus = `<p>${CONFIG.XDV.prompt_templates[SCENARIO_IDS.BOUNCE]}</p>`;
 *     xdvNode.data = { ...xdvNode.data, trial_part: 'xdv_rating' };
 *     timeline.push(xdvNode);
 *   }
 * Returns null when no node would be pushed (enabled === false — the
 * existing rect/disc timelines are unaffected because this whole branch is
 * only ever reached in the Bouncing block); otherwise returns the shape of
 * the node that would be pushed AFTER the feedback node.
 *
 * @param {string} scenarioId - scenario id (SCENARIO_IDS.BOUNCE for this plan)
 * @param {{enabled: boolean, prompt_templates: Record<string,string>}} xdvConfig - CONFIG.XDV
 * @returns {{trial_part: string, stimulus: string}|null}
 */
function resolveXdvRatingNode(scenarioId, xdvConfig) {
  if (!xdvConfig.enabled) return null;
  return {
    trial_part: 'xdv_rating',
    stimulus: `<p>${xdvConfig.prompt_templates[scenarioId]}</p>`,
  };
}

describe('XDV-01 gating: CONFIG.XDV.enabled === false (default) pushes no rating node', () => {
  it('CONFIG.XDV.enabled defaults to false', () => {
    assert.equal(CONFIG.XDV.enabled, false);
  });

  it('resolveXdvRatingNode returns null when disabled — existing rect/disc trials unaffected', () => {
    const node = resolveXdvRatingNode(SCENARIO_IDS.BOUNCE, { enabled: false, prompt_templates: CONFIG.XDV.prompt_templates });
    assert.equal(node, null);
  });

  it('resolveXdvRatingNode returns null against the REAL CONFIG.XDV object (default state)', () => {
    const node = resolveXdvRatingNode(SCENARIO_IDS.BOUNCE, CONFIG.XDV);
    assert.equal(node, null);
  });
});

describe('XDV-01 gating: CONFIG.XDV.enabled === true pushes a rating node after feedback', () => {
  it('resolveXdvRatingNode returns a node tagged trial_part="xdv_rating" when enabled', () => {
    const node = resolveXdvRatingNode(SCENARIO_IDS.BOUNCE, { enabled: true, prompt_templates: CONFIG.XDV.prompt_templates });
    assert.notEqual(node, null);
    assert.equal(node.trial_part, 'xdv_rating');
  });

  it('the rendered stimulus embeds CONFIG.XDV.prompt_templates.bounce verbatim', () => {
    const node = resolveXdvRatingNode(SCENARIO_IDS.BOUNCE, { enabled: true, prompt_templates: CONFIG.XDV.prompt_templates });
    assert.equal(node.stimulus, `<p>${CONFIG.XDV.prompt_templates[SCENARIO_IDS.BOUNCE]}</p>`);
  });
});

describe('XDV-01: the bounce plausibility template is distinct from the causality wording', () => {
  it('CONFIG.XDV.prompt_templates.bounce is a non-empty string', () => {
    const tpl = CONFIG.XDV.prompt_templates[SCENARIO_IDS.BOUNCE];
    assert.equal(typeof tpl, 'string');
    assert.ok(tpl.length > 0);
  });

  it('the plausibility template is NOT the causality (createConfidenceSlider) wording', () => {
    const plausibilityTpl = CONFIG.XDV.prompt_templates[SCENARIO_IDS.BOUNCE];
    assert.notEqual(plausibilityTpl, CONFIG.CONFIDENCE_SLIDER.prompt_template);
    // The causality prompt uses {mover}/{struck} interpolation tokens; the
    // plausibility prompt must not accidentally reuse that template.
    assert.equal(plausibilityTpl.includes('{mover}'), false);
    assert.equal(plausibilityTpl.includes('{struck}'), false);
  });

  it('keyed by SCENARIO_IDS.BOUNCE, not a bare literal, matching the registry contract', () => {
    assert.equal(SCENARIO_IDS.BOUNCE, 'bounce');
    assert.ok(Object.prototype.hasOwnProperty.call(CONFIG.XDV.prompt_templates, SCENARIO_IDS.BOUNCE));
  });
});

describe('Bouncing scenario-block assembly contract (BNCE-06/07)', () => {
  it('CONFIG.SCENARIOS.bounce carries the fields the block reads (num_trials, seed)', () => {
    const bounceCfg = CONFIG.SCENARIOS.bounce;
    assert.equal(typeof bounceCfg.num_trials, 'number');
    assert.equal(typeof bounceCfg.seed, 'number');
  });

  it('CONFIG.SCENARIO defaults to michotte — the Bouncing block branch is not the default path', () => {
    assert.equal(CONFIG.SCENARIO, 'michotte');
    assert.notEqual(CONFIG.SCENARIO, SCENARIO_IDS.BOUNCE);
  });
});
