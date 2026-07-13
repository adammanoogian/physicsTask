/**
 * staircase-bank.js
 *
 * Per-condition-cell orchestrator for the Phase 7 discrete
 * reference-discrimination response mode. Turns the single pure staircase
 * reducer (`staircase.js`, Plan 01) into the interleaved, seeded,
 * config-driven "toolbox" the phase goal requires: it owns cell identity,
 * interleaving order, procedure selection (adaptive/constant/hybrid), and
 * the conversion of a staircase offset into an absolute rim reference angle
 * centered on each trial's PA<->PV midpoint.
 *
 * TOOLBOX MANDATE: `makeStaircaseBank(options)` hardcodes NO condition list
 * and NO offset schedule -- everything is a constructor option. The same
 * module supports discrimination-only, any subset of the manipulation menu
 * as the factorial (via `conditionAxes`, a config-supplied list of trial
 * field names), and any of the three procedures.
 *
 * SEEDED-REPRODUCIBILITY CONTRACT: every random choice (cell interleave
 * order, constant-stimuli cycling, reference jitter) is drawn from the
 * bank's OWN `makeSeededRng(seed)` stream (imported from bias-sampler.js),
 * decoupled from the trial generator's `CONFIG.DISC.seed` stream -- sharing
 * streams would reshuffle condition draws whenever the staircase toggles.
 * `resolvedSeed`/`source` ('config'|'participant') are exposed on the bank
 * (and on every `currentPhi` result) so a data row can stamp
 * `staircase_seed`/`staircase_source`, mirroring the
 * `feedback_bias_seed`/`feedback_bias_source` pattern.
 *
 * SINGLE-DRAW CONTRACT (checker B3): `currentPhi(trial)` is READ-ONLY and
 * MEMOIZED by trial-OBJECT IDENTITY (WeakMap) -- the schedule-time jitter
 * for a given trial is drawn exactly once, on the FIRST resolution of that
 * trial object; every subsequent call for the SAME object returns the
 * cached result verbatim and draws no additional rng entropy. This is
 * mandatory (not an optimization): it lets the wiring layer read the
 * rendered phi and the logged meta from the same underlying draw without
 * desyncing them or double-consuming the rng stream.
 *
 * RUNTIME-ONLY: `pseBracket` (Plan 01) is used only to center a hybrid
 * cell's post-switch constant-stimuli offsets; the authoritative PSE/DDM/
 * meta-d' fits stay OFFLINE.
 *
 * Pure/Node-testable: imports only staircase.js, angular.js, and
 * bias-sampler.js -- no CONFIG import, no jsPsych/DOM globals. All
 * parameters are injected via `options`.
 */

import { initStaircase, stepStaircase, pseBracket } from './staircase.js';
import { wrapAngle, angleLerp } from './angular.js';
import { makeSeededRng } from './bias-sampler.js';

const deg2rad = (deg) => (deg * Math.PI) / 180;

/**
 * Fisher-Yates shuffle using a seeded rng, in place. Duplicated locally
 * (repo convention: duplicate a tiny shuffle/makeCycle helper rather than
 * importing it from disc-trial-generator.js, which stays at zero diff).
 *
 * @param {Array} arr
 * @param {function(): number} rng
 * @returns {Array} the same array, shuffled
 */
function shuffle(arr, rng) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}

/**
 * Shuffled-cycle factory: every consecutive block of `levels.length` calls
 * returns each level exactly once (in seeded-random order), guaranteeing
 * full coverage per cycle. A single-element `levels` array consumes no rng
 * draws (Fisher-Yates on one element is a no-op).
 *
 * @param {Array} levels - non-empty array of values to cycle through
 * @param {function(): number} rng
 * @returns {function(): *} `next()` -- returns the next value in the cycle
 */
function makeCycle(levels, rng) {
  let order = [];
  let pos = 0;
  return function next() {
    if (pos >= order.length) {
      order = shuffle([...levels], rng);
      pos = 0;
    }
    return order[pos++];
  };
}

/**
 * Build a stable, generic condition-cell key from a config-supplied list of
 * trial field names. GENERIC over the axis list: adding/removing an axis
 * changes cell partitioning with no code edit.
 *
 * @param {string[]} conditionAxes - trial field names defining a cell
 * @param {object} trial - a trial object carrying those fields
 * @returns {string} stable "axis=value|axis=value" key
 */
function cellKey(conditionAxes, trial) {
  return conditionAxes.map((axis) => `${axis}=${trial[axis]}`).join('|');
}

/**
 * Build a per-condition-cell seeded staircase bank.
 *
 * @param {object} options
 * @param {string[]} options.conditionAxes - trial field names defining a
 *   condition cell (config-supplied, never hardcoded).
 * @param {'adaptive'|'constant'|'hybrid'} [options.method='adaptive']
 * @param {string} [options.rule='1up1down'] - reserved for future reducer
 *   variants; staircase.js currently implements 1-up/1-down with a fixed
 *   halve-every-reversal rule, so this is stored but not yet consumed.
 * @param {number|null} [options.startOffsetDeg=null] - initial per-cell
 *   staircase offset in degrees, relative to that trial's PA<->PV midpoint.
 *   null = start centered on the midpoint (offset 0).
 * @param {number} options.stepDeg - initial staircase step, in degrees.
 * @param {number} options.minStepDeg - step floor, in degrees.
 * @param {number} [options.stepHalvingAfter=1] - reserved; staircase.js
 *   currently halves on every reversal (stored, not yet consumed).
 * @param {number} [options.maxReversals] - convergence target (not enforced
 *   by the bank itself; exposed for the caller to check `isConverged`-style
 *   logic against `reversalCount`).
 * @param {number} [options.pseReversals=6] - reversal window for the
 *   runtime PSE bracket used to center a hybrid cell's constant phase.
 * @param {number[]} [options.constantOffsetsDeg=[0]] - method-of-constant-
 *   stimuli offsets, in degrees, relative to a cell's constant center.
 * @param {number} [options.hybridSwitchReversals=Infinity] - reversal count
 *   at which a 'hybrid' cell flips from adaptive to constant.
 * @param {number} [options.referenceJitterDeg=0] - schedule-time reference
 *   jitter half-range, in degrees (uniform in [-x, +x]).
 * @param {number|null} [options.seed=null] - own mulberry32 seed. A number
 *   replays an identical schedule; null draws a fresh seed (still logged).
 * @param {number} [options.coverageFloor] - minimum trials a cell must see
 *   before it is considered adequately covered; defaults to `pseReversals`.
 * @returns {object} bank - { currentPhi, update, nextCellOrder,
 *   coverageReport, resolvedSeed, source }
 */
export function makeStaircaseBank(options) {
  const {
    conditionAxes,
    method = 'adaptive',
    rule = '1up1down',
    startOffsetDeg = null,
    stepDeg,
    minStepDeg,
    stepHalvingAfter = 1,
    maxReversals,
    pseReversals = 6,
    constantOffsetsDeg = [0],
    hybridSwitchReversals = Infinity,
    referenceJitterDeg = 0,
    seed = null,
    coverageFloor,
  } = options;

  if (!Array.isArray(conditionAxes) || conditionAxes.length === 0) {
    throw new Error(
      `makeStaircaseBank: expected a non-empty conditionAxes array, got ${JSON.stringify(conditionAxes)}`
    );
  }

  // Reserved for a future reducer variant; staircase.js's stepStaircase
  // currently implements a fixed 1-up/1-down halve-every-reversal rule.
  void rule;
  void stepHalvingAfter;

  const floor = coverageFloor ?? pseReversals;

  // OWN rng stream -- never CONFIG.DISC.seed's. A numeric seed replays an
  // identical schedule for every participant; null draws a fresh seed
  // (still logged via resolvedSeed/source), mirroring the
  // feedback_bias_seed/feedback_bias_source pattern in bias-sampler.js.
  const resolvedSeed = typeof seed === 'number' ? seed : Math.floor(Math.random() * 4294967296);
  const source = typeof seed === 'number' ? 'config' : 'participant';
  const rng = makeSeededRng(resolvedSeed);

  /** @type {Map<string, object>} cellKey -> cell state */
  const cells = new Map();

  /** @type {WeakMap<object, object>} trial object identity -> memoized result */
  const memo = new WeakMap();

  /**
   * Fetch (or lazily create) the state for a condition cell.
   *
   * @param {string} key - cellKey
   * @returns {object} cell state
   */
  function getOrCreateCell(key) {
    let cell = cells.get(key);
    if (cell) return cell;
    cell = {
      mode: method === 'constant' ? 'constant' : 'adaptive',
      staircase: initStaircase({
        // null = start centered on the trial's PA<->PV midpoint (offset 0).
        startOffsetDeg: startOffsetDeg ?? 0,
        stepDeg,
        minStepDeg,
      }),
      // Constant-stimuli cycle is centered on 0 until/unless a hybrid switch
      // recenters it on the cell's pseBracket.
      constantCenter: 0,
      constantCycle: makeCycle(constantOffsetsDeg, rng),
      seenCount: 0,
    };
    cells.set(key, cell);
    return cell;
  }

  /**
   * Resolve the current offset (degrees, relative to the trial's PA<->PV
   * midpoint) for a cell's current mode. Constant/hybrid-post-switch cells
   * draw the NEXT value from their shuffled offset cycle (full coverage per
   * cycle); adaptive/hybrid-pre-switch cells read the live staircase state.
   *
   * @param {object} cell - cell state (see getOrCreateCell)
   * @returns {number} offset, in degrees
   */
  function currentOffsetForCell(cell) {
    if (cell.mode === 'constant') {
      return cell.constantCenter + cell.constantCycle();
    }
    return cell.staircase.offsetDeg;
  }

  /**
   * Resolve (and memoize) the absolute rim reference angle for a trial.
   * READ-ONLY: does not advance any staircase. Single-draw: the schedule-
   * time jitter is drawn from the bank's own rng exactly once, on the FIRST
   * call for a given trial OBJECT; subsequent calls for that same object
   * return the cached result with no additional draw (checker B3).
   *
   * @param {object} trial - trial object carrying conditionAxes fields plus
   *   `pa_exit_angle`/`pv_exit_angle` (radians).
   * @returns {{phi: number, cell: string, offsetDeg: number, jitterDeg: number,
   *   method: string, reversalCount: number, converged: boolean,
   *   pseDeg: number|null, seed: number, source: string}}
   */
  function currentPhi(trial) {
    if (memo.has(trial)) return memo.get(trial);

    const key = cellKey(conditionAxes, trial);
    const cell = getOrCreateCell(key);

    const offsetDeg = currentOffsetForCell(cell);
    // Drawn exactly once per NEW trial object, regardless of jitter range
    // (uniform in [-referenceJitterDeg, +referenceJitterDeg]; 0 range still
    // consumes one draw so the entropy-per-trial accounting stays uniform).
    const jitterDeg = (rng() * 2 - 1) * referenceJitterDeg;

    // Wrap-safe midpoint of the trial's PA<->PV axis (angleLerp's bias=0.5
    // point is the same physical location regardless of argument order).
    const midpointRad = angleLerp(trial.pa_exit_angle, trial.pv_exit_angle, 0.5);
    const phi = wrapAngle(midpointRad + deg2rad(offsetDeg + jitterDeg));

    cell.seenCount += 1;

    const reversalCount = cell.staircase.reversals.length;
    const result = {
      phi,
      cell: key,
      offsetDeg,
      jitterDeg,
      method: cell.mode,
      reversalCount,
      converged: typeof maxReversals === 'number' && reversalCount >= maxReversals,
      pseDeg: pseBracket(cell.staircase.reversals, pseReversals),
      seed: resolvedSeed,
      source,
    };

    memo.set(trial, result);
    return result;
  }

  /**
   * Advance a cell's procedure state following a completed discrimination
   * response. Idempotent contract: called exactly once per completed trial
   * (typically the on_finish hook). Adaptive/hybrid-pre-switch cells step
   * the pure reducer (Plan 01); once a 'hybrid' cell's reversal count
   * reaches `hybridSwitchReversals` it flips to 'constant', recentered on
   * its current pseBracket (falling back to the live adaptive offset if too
   * few reversals exist for a bracket). Constant cells have no staircase
   * state to step -- their offset cycle already advances on each new
   * `currentPhi` read.
   *
   * @param {object} trial - the trial just completed
   * @param {'cw'|'ccw'} side - the reported percept side
   * @returns {void}
   */
  function update(trial, side) {
    const key = cellKey(conditionAxes, trial);
    const cell = getOrCreateCell(key);

    if (cell.mode !== 'adaptive') return;

    cell.staircase = stepStaircase(cell.staircase, side);

    if (method === 'hybrid' && cell.staircase.reversals.length >= hybridSwitchReversals) {
      cell.mode = 'constant';
      cell.constantCenter = pseBracket(cell.staircase.reversals, pseReversals) ?? cell.staircase.offsetDeg;
    }
  }

  /**
   * Shuffled-cycle interleave helper over the set of cells KNOWN to the bank
   * so far (one layer up from the generator's per-trial shuffled cycles).
   * Useful for a scheduler that wants to visit every known cell once per
   * cycle; rebuilt whenever new cells appear.
   *
   * @returns {function(): string|null} `next()` -- next cell key, or null
   *   if no cells have been registered yet.
   */
  function nextCellOrder() {
    let order = [];
    let pos = 0;
    return function next() {
      const keys = Array.from(cells.keys());
      if (keys.length === 0) return null;
      if (pos >= order.length || order.length !== keys.length) {
        order = shuffle([...keys], rng);
        pos = 0;
      }
      return order[pos++];
    };
  }

  /**
   * Emit a captured console.warn for every registered cell whose seen-count
   * is below the coverage floor. Joint-cell balance is a STATISTICAL
   * property of trial count (independent per-axis shuffled cycles in the
   * generator only guarantee per-axis balance); the bank can only reorder,
   * never manufacture missing coverage, so this is a warning, not a fix.
   *
   * @returns {Array<{key: string, seenCount: number}>} the under-covered cells
   */
  function coverageReport() {
    const underCovered = [];
    for (const [key, cell] of cells.entries()) {
      if (cell.seenCount < floor) {
        console.warn(
          `staircase-bank: condition cell "${key}" is under-covered (${cell.seenCount} trials seen, floor ${floor})`
        );
        underCovered.push({ key, seenCount: cell.seenCount });
      }
    }
    return underCovered;
  }

  return {
    currentPhi,
    update,
    nextCellOrder,
    coverageReport,
    resolvedSeed,
    source,
  };
}
