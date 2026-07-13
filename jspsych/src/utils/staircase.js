/**
 * staircase.js
 *
 * Pure, mutation-free 1-up/1-down staircase reducer for the Phase 7 discrete
 * reference-discrimination response mode, plus a reversal-based PSE bracket
 * and a wrap-safe susceptibility index. Ported verbatim from the
 * spec-approved prototype `jspsych/disc-staircase-demo.html`
 * (respond() ~lines 244-264, pseEstimate() ~lines 265-270).
 *
 * TOOLBOX MANDATE: every tuning parameter (start offset, step, min step,
 * PSE-window k, target reversal count) is a FUNCTION ARGUMENT, never a
 * literal or CONFIG read. This module imports nothing but `angular.js`
 * (for wrap-safe susceptibility) — no CONFIG, no jsPsych/browser globals.
 *
 * RUNTIME-ONLY SCOPE: this module performs the staircase UPDATE only.
 * `pseBracket` is a cheap reversal-mean used to center a follow-up
 * constant-stimuli pass in the hybrid procedure — it is NOT the
 * authoritative cumulative-Gaussian MLE PSE fit (that is offline Python).
 */

import { wrapAngle } from './angular.js';

/**
 * Build the initial staircase state.
 *
 * @param {object} params
 * @param {number} params.startOffsetDeg - initial marker offset from PA, in degrees
 * @param {number} params.stepDeg - initial step size, in degrees
 * @param {number} params.minStepDeg - floor for the step size, in degrees
 * @returns {object} a fresh staircase state:
 *   { offsetDeg, stepDeg, minStepDeg, lastDir: 0, reversals: [], trial: 0 }
 */
function initStaircase({ startOffsetDeg, stepDeg, minStepDeg }) {
  return {
    offsetDeg: startOffsetDeg,
    stepDeg,
    minStepDeg,
    lastDir: 0,
    reversals: [],
    trial: 0,
  };
}

/**
 * Advance the staircase by one response. Pure reducer: never mutates
 * `state`; always returns a new state object.
 *
 * Ports the demo's respond(): the marker moves TOWARD the reported percept.
 * 'ccw' => dir=+1 (step the offset up); 'cw' => dir=-1 (step it down). A
 * reversal (direction flip from the previous response) halves the step
 * (floored at minStepDeg) and records the PRE-step offset as a reversal.
 *
 * @param {object} state - current staircase state (see initStaircase)
 * @param {'cw'|'ccw'} side - the reported percept side for this response
 * @returns {object} a new staircase state
 */
function stepStaircase(state, side) {
  const dir = side === 'ccw' ? 1 : -1;
  const isReversal = state.lastDir !== 0 && dir !== state.lastDir;

  const reversals = isReversal
    ? [...state.reversals, state.offsetDeg]
    : state.reversals;
  const newStep = isReversal
    ? Math.max(state.minStepDeg, state.stepDeg / 2)
    : state.stepDeg;
  const newOffset = state.offsetDeg + dir * newStep;

  return {
    ...state,
    offsetDeg: newOffset,
    stepDeg: newStep,
    lastDir: dir,
    reversals,
    trial: state.trial + 1,
  };
}

/**
 * Reversal-based PSE bracket: the mean of the last k reversal offsets.
 * A cheap running estimate used to center a follow-up constant-stimuli
 * pass in the hybrid procedure — NOT the authoritative offline MLE fit.
 *
 * @param {number[]} reversals - recorded reversal offsets, in degrees
 * @param {number} [k=6] - number of most-recent reversals to average
 * @returns {number|null} mean of the last k reversals, or null if fewer than 2 exist
 */
function pseBracket(reversals, k = 6) {
  if (reversals.length < 2) return null;
  const last = reversals.slice(-k);
  return last.reduce((sum, value) => sum + value, 0) / last.length;
}

/**
 * Whether the staircase has reached its target reversal count.
 *
 * @param {object} state - current staircase state (see initStaircase)
 * @param {number} maxReversals - target number of reversals
 * @returns {boolean} true once state.reversals.length >= maxReversals
 */
function isConverged(state, maxReversals) {
  return state.reversals.length >= maxReversals;
}

/**
 * Wrap-safe signed angular difference (a - b), in radians, wrapped into
 * (-PI, PI]. Reuses angular.js's wrapAngle, which already applies the
 * atan2(sin,cos) idiom needed to wrap a raw angle difference correctly.
 *
 * @param {number} aDeg - angle a, in degrees
 * @param {number} bDeg - angle b, in degrees
 * @returns {number} wrapped signed difference (a - b), in radians
 */
function signedDeltaRad(aDeg, bDeg) {
  const aRad = (aDeg * Math.PI) / 180;
  const bRad = (bDeg * Math.PI) / 180;
  return wrapAngle(aRad - bRad);
}

/**
 * Susceptibility index: where the PSE sits on the PA->PV axis.
 * 0 = fully PA (Newtonian), 1 = fully PV (captured by the displayed lie).
 * Wrap-safe across the +/-180deg boundary — both the numerator and
 * denominator are computed as wrapped signed differences, so the ratio is
 * correct regardless of which side of the wrap PA/PV/PSE fall on.
 *
 * @param {number} pseDeg - point of subjective equality, in degrees
 * @param {number} paDeg - physics-aligned (Newtonian) exit angle, in degrees
 * @param {number} pvDeg - physics-violating (displayed) exit angle, in degrees
 * @returns {number} susceptibility in [0, 1] (may fall outside if PSE
 *   overshoots PA/PV); NaN when the wrapped (pv - pa) is 0
 */
function susceptibility(pseDeg, paDeg, pvDeg) {
  const numerator = signedDeltaRad(pseDeg, paDeg);
  const denominator = signedDeltaRad(pvDeg, paDeg);
  if (denominator === 0) return NaN;
  return numerator / denominator;
}

export { initStaircase, stepStaircase, pseBracket, susceptibility, isConverged };
