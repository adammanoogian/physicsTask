/**
 * bias-sampler.js
 *
 * Runtime assignment of the per-trial feedback bias scalar. Two channels:
 *
 *   sampleFeedbackBias — stratified sampling: the configured range is split
 *   into nTrials equal bins, one uniform draw is taken from each bin, and
 *   the draws are shuffled across trial positions (Fisher-Yates). Every
 *   participant covers the full bias range evenly.
 *
 *   sampleBiasLevels — designed levels: each trial draws from a SHUFFLED
 *   CYCLE of the configured values (full coverage per cycle, like the
 *   CONFIG.DISC condition levels), so the ground-truth bias set is exact
 *   by design rather than sampled.
 *
 * Both accept an optional rng (default Math.random). Pass makeSeededRng(seed)
 * for reproducibility: a fixed CONFIG.FEEDBACK.bias_seed gives every
 * participant the identical sequence; a fresh random seed (logged per run)
 * makes each participant's assignment unique but reconstructable.
 *
 * The drawn value flows through the existing
 *   feedback_endpoint = PV + bias * (PA - PV)
 * machinery in plugins/feedback-trial.js and is logged per trial as
 * feedback_bias; the run-level seed is logged as feedback_bias_seed.
 *
 * Python mirror: sports_perception.simulation.sample_feedback_bias
 * (sports_perception repo). Keep the two implementations in sync.
 */

/**
 * Mulberry32 seeded PRNG (same generator as disc-trial-generator.js /
 * distractor-generator.js). Returns a function producing deterministic
 * floats in [0, 1).
 *
 * @param {number} seed - 32-bit unsigned integer seed
 * @returns {function(): number} PRNG
 */
export function makeSeededRng(seed) {
  let s = seed >>> 0;
  return function () {
    s += 0x6D2B79F5;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Draw one feedback bias per feedback trial via stratified sampling.
 *
 * @param {number} nTrials - Number of feedback trials to assign (> 0).
 * @param {[number, number]} biasRange - [min, max] bias range, min <= max.
 * @param {function(): number} [rng=Math.random] - Uniform [0,1) source.
 * @returns {number[]} Shuffled array of nTrials bias values within biasRange.
 * @throws {Error} If nTrials is not a positive integer or biasRange is invalid.
 */
export function sampleFeedbackBias(nTrials, biasRange, rng = Math.random) {
  if (!Number.isInteger(nTrials) || nTrials <= 0) {
    throw new Error(
      `sampleFeedbackBias: expected nTrials to be a positive integer, got ${nTrials}`
    );
  }
  const [lo, hi] = biasRange ?? [];
  if (typeof lo !== 'number' || typeof hi !== 'number' || lo > hi) {
    throw new Error(
      `sampleFeedbackBias: expected biasRange [min, max] with min <= max, got ${JSON.stringify(biasRange)}`
    );
  }

  const binWidth = (hi - lo) / nTrials;
  const draws = [];
  for (let k = 0; k < nTrials; k++) {
    draws.push(lo + (k + rng()) * binWidth);
  }

  // Fisher-Yates shuffle: decouple bias magnitude from trial position.
  for (let k = draws.length - 1; k > 0; k--) {
    const j = Math.floor(rng() * (k + 1));
    [draws[k], draws[j]] = [draws[j], draws[k]];
  }

  return draws;
}

/**
 * Assign one designed bias level per feedback trial via shuffled cycles.
 *
 * Every consecutive block of levels.length trials contains each level
 * exactly once (in seeded-random order), so level counts are balanced to
 * within one cycle regardless of nTrials.
 *
 * @param {number} nTrials - Number of feedback trials to assign (> 0).
 * @param {number[]} levels - Designed bias values (non-empty).
 * @param {function(): number} [rng=Math.random] - Uniform [0,1) source.
 * @returns {number[]} nTrials bias values drawn from levels.
 * @throws {Error} If nTrials is not a positive integer or levels is empty.
 */
export function sampleBiasLevels(nTrials, levels, rng = Math.random) {
  if (!Number.isInteger(nTrials) || nTrials <= 0) {
    throw new Error(
      `sampleBiasLevels: expected nTrials to be a positive integer, got ${nTrials}`
    );
  }
  if (!Array.isArray(levels) || levels.length === 0) {
    throw new Error(
      `sampleBiasLevels: expected a non-empty levels array, got ${JSON.stringify(levels)}`
    );
  }

  const out = [];
  let order = [];
  let pos = 0;
  for (let k = 0; k < nTrials; k++) {
    if (pos >= order.length) {
      order = [...levels];
      for (let i = order.length - 1; i > 0; i--) {
        const j = Math.floor(rng() * (i + 1));
        [order[i], order[j]] = [order[j], order[i]];
      }
      pos = 0;
    }
    out.push(order[pos++]);
  }
  return out;
}
