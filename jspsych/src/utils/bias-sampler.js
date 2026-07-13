/**
 * bias-sampler.js
 *
 * Per-participant runtime randomization of the feedback bias scalar.
 *
 * Stratified sampling: the configured range is split into nTrials equal
 * bins, one uniform draw is taken from each bin, and the draws are
 * shuffled across trial positions (Fisher-Yates). Every participant
 * therefore covers the full bias range evenly, while no two participants
 * share an assignment.
 *
 * The drawn value flows through the existing
 *   feedback_endpoint = PV + bias * (PA - PV)
 * machinery in plugins/feedback-trial.js and is logged per trial as
 * feedback_bias — the export is the ONLY record of what each participant
 * experienced.
 *
 * Python mirror: sports_perception.simulation.sample_feedback_bias
 * (sports_perception repo). Keep the two implementations in sync.
 */

/**
 * Draw one feedback bias per feedback trial via stratified sampling.
 *
 * @param {number} nTrials - Number of feedback trials to assign (> 0).
 * @param {[number, number]} biasRange - [min, max] bias range, min <= max.
 * @returns {number[]} Shuffled array of nTrials bias values within biasRange.
 * @throws {Error} If nTrials is not a positive integer or biasRange is invalid.
 */
export function sampleFeedbackBias(nTrials, biasRange) {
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
    draws.push(lo + (k + Math.random()) * binWidth);
  }

  // Fisher-Yates shuffle: decouple bias magnitude from trial position.
  for (let k = draws.length - 1; k > 0; k--) {
    const j = Math.floor(Math.random() * (k + 1));
    [draws[k], draws[j]] = [draws[j], draws[k]];
  }

  return draws;
}
