/**
 * projectile-timeline.test.mjs
 *
 * Node.js unit tests for Plan 10-02's two structural additions:
 *
 *  Task 1 (this file's first two describe blocks): the registry-resolved
 *  `stepFrame` dispatch physics-trial.js's live-step branch now uses instead
 *  of a hardcoded `stepBounceFrame` import — proves both scenario
 *  descriptors catalogue their stepper (SCEN-01/02/05/08 single-source-of-
 *  truth contract) and that the live loop's 1-indexed `bounceFrameCount + 1`
 *  frame-numbering convention aligns EXACTLY with the generator's own
 *  `f = 1..maxFrames` numbering (10-01-SUMMARY.md's "Next Phase Readiness"
 *  contract) — never off-by-one.
 *
 *  Task 2 (later describe blocks, added in Task 2's commit): the
 *  experiment.js Projectile scenario-block's XDV-01 gating + config-read
 *  contract, mirroring tests/bounce-timeline.test.mjs's "replay the logic,
 *  assert against real CONFIG" strategy (experiment.js itself cannot be
 *  imported in bare Node — it calls initJsPsych at module load and reads
 *  window.innerWidth at import time).
 *
 * config.js reads window.innerWidth/innerHeight at import time, so a
 * minimal window stub is installed before the dynamic import (mirrors
 * tests/bounce-timeline.test.mjs).
 *
 * Usage:
 *   node --test tests/projectile-timeline.test.mjs
 *   node --test        (full suite, from repo root — NOT `node --test tests/`)
 */

import { describe, it, before } from 'node:test';
import assert from 'node:assert/strict';

import { PhysicsEntity, Boundary } from '../jspsych/src/engine/index.js';
import { getScenario, SCENARIO_IDS } from '../jspsych/src/scenarios/registry.js';
import { stepBounceFrame } from '../jspsych/src/utils/bounce-physics.js';
import { stepProjectileFrame } from '../jspsych/src/utils/projectile-physics.js';

let CONFIG;

before(async () => {
  if (typeof globalThis.window === 'undefined') {
    globalThis.window = { innerWidth: 1920, innerHeight: 1080 };
  }
  ({ CONFIG } = await import('../jspsych/src/config.js'));
});

// ─────────────────────────────────────────────────────────────────────────
// Task 1: registry stepFrame catalogue
// ─────────────────────────────────────────────────────────────────────────

describe('registry stepFrame dispatch: both delegate scenarios catalogue their per-frame stepper', () => {
  it('getScenario(SCENARIO_IDS.BOUNCE).stepFrame === stepBounceFrame (imported by reference)', () => {
    assert.equal(getScenario(SCENARIO_IDS.BOUNCE).stepFrame, stepBounceFrame);
  });

  it('getScenario(SCENARIO_IDS.PROJECTILE).stepFrame === stepProjectileFrame (imported by reference)', () => {
    assert.equal(getScenario(SCENARIO_IDS.PROJECTILE).stepFrame, stepProjectileFrame);
  });

  it('michotte/disc_launch descriptors have delegate:null and therefore no stepFrame is read for them', () => {
    assert.equal(getScenario(SCENARIO_IDS.MICHOTTE).delegate, null);
    assert.equal(getScenario(SCENARIO_IDS.DISC_LAUNCH).delegate, null);
  });
});

// ─────────────────────────────────────────────────────────────────────────
// Task 1: live-loop 1-indexing replay (PROJ-05 frame-numbering alignment)
// ─────────────────────────────────────────────────────────────────────────

const BASE_BALL = {
  name: 'ball',
  obj: 'circle',
  diameter: 0.06,
  startX: 0.5,
  startY: 0.9,
  startVx: 0.02,
  startVy: 0,
  restitution: 0.75,
  realGravity: 9.8,
  drag: 2.0,
  stickyThreshold: 0.99,
};
const BASE_BOUNDARY = {
  name: 'boundary',
  restitution: 0.75,
  catch_side: 'down',
};

function buildEntities() {
  const ball = new PhysicsEntity({ ...BASE_BALL, types: 'dynamic' });
  const boundary = new Boundary({ ...BASE_BOUNDARY });
  return [ball, boundary];
}

/**
 * Replays physics-trial.js's live-step branch EXACTLY:
 *   stepFrame(liveEntities, theta, bounceFrameCount + 1, cutoffIndex);
 *   bounceFrameCount++;
 * starting bounceFrameCount at 0, mirroring the plugin's own counter
 * initialization and post-increment ordering (design_notes: "Do NOT move
 * the increment; passing +1 keeps the existing occlusion-hide check
 * aligned").
 */
function replayLiveLoop(stepFrame, theta, cutoffIndex, numFrames) {
  const entities = buildEntities();
  const ball = entities[0];
  let bounceFrameCount = 0;
  const vxHistory = [];
  for (let i = 0; i < numFrames; i++) {
    stepFrame(entities, theta, bounceFrameCount + 1, cutoffIndex);
    bounceFrameCount++;
    vxHistory.push(ball.vx);
  }
  return vxHistory;
}

describe('live-loop 1-indexing aligns with the generator\'s f=1..maxFrames frame numbering (PROJ-05)', () => {
  it('drift is applied starting at the frame where bounceFrameCount+1 === cutoffIndex, never before', () => {
    const cutoffIndex = 15;
    const driftAccel = 0.01;
    const driftVx = replayLiveLoop(stepProjectileFrame, { drift_accel: driftAccel }, cutoffIndex, 25);
    const noDriftVx = replayLiveLoop(stepProjectileFrame, { drift_accel: 0 }, cutoffIndex, 25);

    // Before cutoffIndex (frameIndex = bounceFrameCount+1 < cutoffIndex):
    // identical to the no-drift rollout — bounceFrameCount 0..13 produce
    // frameIndex 1..14, all < cutoffIndex(15).
    for (let i = 0; i < cutoffIndex - 1; i++) {
      assert.equal(driftVx[i], noDriftVx[i], `frame index ${i} (frameIndex=${i + 1}) must match pre-cutoff`);
    }
    // At/after cutoffIndex (bounceFrameCount 14 -> frameIndex 15 === cutoffIndex):
    // diverges.
    for (let i = cutoffIndex - 1; i < driftVx.length; i++) {
      assert.notEqual(driftVx[i], noDriftVx[i], `frame index ${i} (frameIndex=${i + 1}) must diverge at/after cutoff`);
    }
  });

  it('a second, distinct cutoffIndex moves the divergence frame accordingly (not a fixed frame)', () => {
    const cutoffIndex = 8;
    const driftVx = replayLiveLoop(stepProjectileFrame, { drift_accel: 0.02 }, cutoffIndex, 20);
    const noDriftVx = replayLiveLoop(stepProjectileFrame, { drift_accel: 0 }, cutoffIndex, 20);
    assert.equal(driftVx[cutoffIndex - 2], noDriftVx[cutoffIndex - 2]); // frameIndex = cutoffIndex-1: pre-onset
    assert.notEqual(driftVx[cutoffIndex - 1], noDriftVx[cutoffIndex - 1]); // frameIndex = cutoffIndex: onset
  });

  it('replaying via getScenario(SCENARIO_IDS.PROJECTILE).stepFrame produces IDENTICAL trajectories to the direct stepProjectileFrame import', () => {
    const cutoffIndex = 10;
    const theta = { drift_accel: 0.015, gravity_mult: 1, drag_mult: 1 };
    const viaRegistry = replayLiveLoop(getScenario(SCENARIO_IDS.PROJECTILE).stepFrame, theta, cutoffIndex, 20);
    const viaDirectImport = replayLiveLoop(stepProjectileFrame, theta, cutoffIndex, 20);
    assert.deepStrictEqual(viaRegistry, viaDirectImport);
  });

  it('Bouncing stepFrame (stepBounceFrame) ignores the extra (frameIndex, cutoffIndex) args — same call site, byte-identical behavior for ANY cutoffIndex', () => {
    const theta = { reflection_deg: 0 };
    // Drive the exact same live-loop call site (four positional args) for
    // two different cutoffIndex values — Bouncing's output must be
    // identical regardless, since stepBounceFrame(entities, theta) never
    // reads its 3rd/4th arguments.
    const withCutoff5 = replayLiveLoop(getScenario(SCENARIO_IDS.BOUNCE).stepFrame, theta, 5, 20);
    const withCutoff99 = replayLiveLoop(getScenario(SCENARIO_IDS.BOUNCE).stepFrame, theta, 99, 20);
    assert.deepStrictEqual(withCutoff5, withCutoff99);
  });
});

// ─────────────────────────────────────────────────────────────────────────
// Task 2: experiment.js Projectile scenario-block XDV-01 gating + config
// contract (added in Task 2's commit — mirrors bounce-timeline.test.mjs)
// ─────────────────────────────────────────────────────────────────────────

/**
 * Replays experiment.js's Projectile-block XDV-01 gating decision verbatim:
 *   if (CONFIG.XDV.enabled) {
 *     const xdvNode = createConfidenceSlider(i);
 *     xdvNode.stimulus = `<p>${CONFIG.XDV.prompt_templates[SCENARIO_IDS.PROJECTILE]}</p>`;
 *     xdvNode.data = { ...xdvNode.data, trial_part: 'xdv_rating' };
 *     timeline.push(xdvNode);
 *   }
 *
 * @param {string} scenarioId - scenario id (SCENARIO_IDS.PROJECTILE for this plan)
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

describe('Projectile XDV-01 gating: CONFIG.XDV.enabled === false (default) pushes no rating node', () => {
  it('CONFIG.XDV.enabled defaults to false', () => {
    assert.equal(CONFIG.XDV.enabled, false);
  });

  it('resolveXdvRatingNode returns null when disabled — existing rect/disc/bounce trials unaffected', () => {
    const node = resolveXdvRatingNode(SCENARIO_IDS.PROJECTILE, { enabled: false, prompt_templates: CONFIG.XDV.prompt_templates });
    assert.equal(node, null);
  });

  it('resolveXdvRatingNode returns null against the REAL CONFIG.XDV object (default state)', () => {
    const node = resolveXdvRatingNode(SCENARIO_IDS.PROJECTILE, CONFIG.XDV);
    assert.equal(node, null);
  });
});

describe('Projectile XDV-01 gating: CONFIG.XDV.enabled === true pushes a rating node after feedback', () => {
  it('resolveXdvRatingNode returns a node tagged trial_part="xdv_rating" when enabled', () => {
    const node = resolveXdvRatingNode(SCENARIO_IDS.PROJECTILE, { enabled: true, prompt_templates: CONFIG.XDV.prompt_templates });
    assert.notEqual(node, null);
    assert.equal(node.trial_part, 'xdv_rating');
  });

  it('the rendered stimulus embeds CONFIG.XDV.prompt_templates.projectile verbatim', () => {
    const node = resolveXdvRatingNode(SCENARIO_IDS.PROJECTILE, { enabled: true, prompt_templates: CONFIG.XDV.prompt_templates });
    assert.equal(node.stimulus, `<p>${CONFIG.XDV.prompt_templates[SCENARIO_IDS.PROJECTILE]}</p>`);
  });
});

describe('Projectile XDV-01: the plausibility template is distinct from bounce\'s and from the causality wording', () => {
  it('CONFIG.XDV.prompt_templates.projectile is a non-empty string', () => {
    const tpl = CONFIG.XDV.prompt_templates[SCENARIO_IDS.PROJECTILE];
    assert.equal(typeof tpl, 'string');
    assert.ok(tpl.length > 0);
  });

  it('the projectile plausibility template is NOT the bounce plausibility template', () => {
    assert.notEqual(
      CONFIG.XDV.prompt_templates[SCENARIO_IDS.PROJECTILE],
      CONFIG.XDV.prompt_templates[SCENARIO_IDS.BOUNCE],
    );
  });

  it('the projectile plausibility template is NOT the causality (createConfidenceSlider) wording', () => {
    const plausibilityTpl = CONFIG.XDV.prompt_templates[SCENARIO_IDS.PROJECTILE];
    assert.notEqual(plausibilityTpl, CONFIG.CONFIDENCE_SLIDER.prompt_template);
    assert.equal(plausibilityTpl.includes('{mover}'), false);
    assert.equal(plausibilityTpl.includes('{struck}'), false);
  });

  it('keyed by SCENARIO_IDS.PROJECTILE, not a bare literal, matching the registry contract', () => {
    assert.equal(SCENARIO_IDS.PROJECTILE, 'projectile');
    assert.ok(Object.prototype.hasOwnProperty.call(CONFIG.XDV.prompt_templates, SCENARIO_IDS.PROJECTILE));
  });
});

describe('Projectile scenario-block assembly contract (PROJ-04/05)', () => {
  it('CONFIG.SCENARIOS.projectile carries the fields the block reads (num_trials, seed)', () => {
    const projCfg = CONFIG.SCENARIOS.projectile;
    assert.equal(typeof projCfg.num_trials, 'number');
    assert.equal(typeof projCfg.seed, 'number');
  });

  it('CONFIG.SCENARIO defaults to michotte — the Projectile block branch is not the default path', () => {
    assert.equal(CONFIG.SCENARIO, 'michotte');
    assert.notEqual(CONFIG.SCENARIO, SCENARIO_IDS.PROJECTILE);
  });
});
