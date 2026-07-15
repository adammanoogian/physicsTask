/**
 * scenarios/disc_launch.js
 *
 * Phase 8 scenario descriptor for the Phase 6/7 radial disc-arena paradigm.
 * ZERO new physics: `generate` is a thin passthrough to the existing,
 * unmodified `generateDiscTrials` (utils/disc-trial-generator.js).
 *
 * See scenarios/registry.js for the single-source-of-truth contract this
 * descriptor participates in (SCEN-01/02/05/08).
 */

import { generateDiscTrials } from '../utils/disc-trial-generator.js';

/**
 * Thin wrapper: produce numTrials seeded disc-arena trials by delegating to
 * generateDiscTrials unchanged. No logic is reimplemented here.
 *
 * @param {number} numTrials  - number of trials to generate
 * @param {number} seed       - mulberry32 seed
 * @param {object} discConfig - shaped like CONFIG.DISC
 * @returns {Array<object>} array of per-trial disc params + entity_config
 */
function generate(numTrials, seed, discConfig) {
  return generateDiscTrials(numTrials, seed, discConfig);
}

export const disc_launch = {
  // Which physics generator produces this scenario's trials.
  generate,

  // Render/response surface this scenario runs on (see CONFIG.ARENA_MODE).
  arena: 'disc',

  // Disc mode uses plugins/disc-arena.js already — no new delegate module
  // is introduced in Phase 8 (see ARCHITECTURE).
  delegate: null,

  // The disc manipulation columns already present in the disc schema,
  // declared here so the registry is the single catalogue (Plan 08-03
  // consumes this list).
  thetaKeys: ['egress_deg', 'overlap', 'temporal', 'moving_mass', 'speed_factor'],
  neutralTheta: {
    egress_deg: 0,
    overlap: 1,
    temporal: 0,
    moving_mass: null,
    speed_factor: 1,
  },

  // The frictionless disc arena has no walls to reject (SCEN-05): distinct
  // from Michotte's true, so wall-bounce policy is proven per-scenario, not
  // a shared global flag.
  reject_wall_bounces: false,
};
