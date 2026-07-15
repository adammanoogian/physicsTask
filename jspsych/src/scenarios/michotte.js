/**
 * scenarios/michotte.js
 *
 * Phase 8 scenario descriptor for the classic rect Michotte launching
 * paradigm. ZERO new physics: `generate` is a thin passthrough to the
 * existing, unmodified `buildEntityConfig` (utils/initial-conditions.js) —
 * the exact function physics-trial.js's rect else-branch has always used.
 *
 * See scenarios/registry.js for the single-source-of-truth contract this
 * descriptor participates in (SCEN-01/02/05/08).
 */

import { buildEntityConfig } from '../utils/initial-conditions.js';

/**
 * Thin wrapper: produce a rect entity_config from a trial metadata row by
 * delegating to buildEntityConfig unchanged. No logic is reimplemented here.
 *
 * @param {object} meta - Trial metadata row (see buildEntityConfig for shape)
 * @returns {object} entity_config: { cubeA, cubeB, boundary }
 */
function generate(meta) {
  return buildEntityConfig(meta);
}

export const michotte = {
  // Which physics generator produces this scenario's entity_config.
  generate,

  // Render/response surface this scenario runs on (see CONFIG.ARENA_MODE).
  arena: 'rect',

  // Rect Michotte uses physics-trial.js's existing inline else-branch — no
  // new delegate module is introduced in Phase 8 (see ARCHITECTURE Pattern 2).
  delegate: null,

  // Rect Michotte's manipulation columns already emit through the existing
  // rect schema; no NEW theta columns are introduced in Phase 8.
  thetaKeys: [],
  neutralTheta: {},

  // Michotte launching forbids wall bounces (SCEN-05): a bounced launcher
  // no longer reads as "causing" the struck ball's motion.
  reject_wall_bounces: true,
};
