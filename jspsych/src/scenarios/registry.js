/**
 * scenarios/registry.js
 *
 * Phase 8 scenario abstraction: the SINGLE SOURCE OF TRUTH for scenario ids,
 * the theta catalogue (thetaKeys/neutralTheta), arena type, and the
 * per-scenario `reject_wall_bounces` policy. Every later v2.0 phase (9-12)
 * dispatches through this registry rather than spelling a scenario name as
 * a bare string literal — this extends the CONFIG.STAIRCASE.condition_axes
 * toolbox-mandate precedent (Phase 7) to the scenario axis.
 *
 * ZERO new physics lives here: both descriptors below are thin wrappers of
 * existing, unmodified generator functions (utils/initial-conditions.js,
 * utils/disc-trial-generator.js).
 *
 * ── Occlusion convention for scenario generators ─────────────────────────
 * Occlusion is a RENDER-LAYER MASK, never a physics operation. Every
 * violation/occlusion trigger in a scenario generator or sibling stepper
 * MUST be a frame-index condition derived from the trial's own
 * already-known kinematic events (e.g. "N frames after collision", verified
 * post-hoc against that trial's own cutoff/occlusion frame) — NEVER a live
 * "am I occluded" flag inside a per-frame physics step. The physics
 * simulation runs to completion first (or is shadow-simulated ahead of
 * time); occlusion only decides what the participant is ALLOWED TO SEE of
 * an already-determined trajectory. Precedent: CONFIG.DISC.occlusion_trigger
 * 'post_collision_frames' (Phase 7) computes visible_post_collision_frames
 * from the trial's own simulated collision_frame/exit_frame — see
 * research/PITFALLS.md Pitfall 3 for the full rationale and the failure
 * mode this convention prevents (physics that silently depends on render
 * state).
 */

import { michotte } from './michotte.js';
import { disc_launch } from './disc_launch.js';
import { bounce } from './bounce.js';
import { projectile } from './projectile.js';

// The ONLY place a scenario id string is a literal key.
export const SCENARIOS = { michotte, disc_launch, bounce, projectile };

// Named id constants so no consumer module (experiment.js, future phases)
// ever spells a scenario name as a bare string literal (SCEN-02
// single-source-of-truth guarantee, enforced beyond the registry itself).
export const SCENARIO_IDS = Object.freeze({
  MICHOTTE: 'michotte',
  DISC_LAUNCH: 'disc_launch',
  BOUNCE: 'bounce',
  PROJECTILE: 'projectile',
});

/**
 * Resolve the DEFAULT scenario id for an arena render/response surface.
 * This is how experiment.js's existing ARENA_MODE branches obtain their
 * scenario id without hardcoding one (used by Plan 08-03 Task 2).
 *
 * @param {string} arenaMode - 'rect' | 'disc'
 * @returns {string} scenario id (see SCENARIO_IDS)
 * @throws {Error} if arenaMode is not a recognised arena surface
 */
export function getScenarioIdForArena(arenaMode) {
  if (arenaMode === 'rect') return SCENARIO_IDS.MICHOTTE;
  if (arenaMode === 'disc') return SCENARIO_IDS.DISC_LAUNCH;
  throw new Error(
    `getScenarioIdForArena: unknown arenaMode. Expected one of ['rect', 'disc'], got: ${JSON.stringify(arenaMode)}`
  );
}

/**
 * Resolve a scenario descriptor by id. A missing/unknown scenario must fail
 * LOUDLY, never silently default (research/PITFALLS.md Pitfall 10).
 *
 * @param {string} id - scenario id (see SCENARIO_IDS)
 * @returns {{generate: function, arena: string, delegate: (object|null), thetaKeys: string[], neutralTheta: object, reject_wall_bounces: boolean}}
 * @throws {Error} if id is not a registered scenario
 */
export function getScenario(id) {
  const descriptor = SCENARIOS[id];
  if (!descriptor) {
    throw new Error(
      `getScenario: unknown scenario id. Expected one of ${JSON.stringify(Object.keys(SCENARIOS))}, got: ${JSON.stringify(id)}`
    );
  }
  return descriptor;
}
