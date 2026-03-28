/**
 * score-tracker.js
 *
 * Persistent score overlay and scoring logic for the Physics Prediction Task.
 *
 * Creates a fixed-position overlay on document.body that survives jsPsych
 * display_element cleanup. The overlay is NOT created at module load time —
 * call initScoreOverlay() explicitly after checking CONFIG.FEEDBACK.show_score.
 *
 * Scoring formula:
 *   points = max(0, round(score_max_per_trial - errorDistanceNorm * score_scale))
 *
 * where errorDistanceNorm is the Euclidean distance between participant click
 * and true endpoint in PsychoPy height units.
 */

import { CONFIG } from '../config.js';

// ── Module state ──────────────────────────────────────────────────────────────
let cumulativeScore = 0;
let trialCount = 0;
let currentStreak = 0;

// ── Internal helper ───────────────────────────────────────────────────────────
function getOverlay() {
  return document.getElementById('score-overlay');
}

// ── Public API ────────────────────────────────────────────────────────────────

/**
 * Create the score overlay on document.body (idempotent).
 *
 * The overlay uses position:fixed so it persists across jsPsych trial cleanup.
 * Call this once after confirming CONFIG.FEEDBACK.show_score === true.
 *
 * @param {boolean} [visible=true] - If false, overlay starts hidden (display: none).
 */
export function initScoreOverlay(visible = true) {
  if (getOverlay()) {
    return; // already exists — idempotent
  }

  const overlay = document.createElement('div');
  overlay.id = 'score-overlay';
  overlay.style.cssText = [
    'position: fixed',
    'top: 16px',
    'right: 20px',
    'z-index: 9999',
    'font-family: monospace',
    'font-size: 14px',
    'color: #ffffff',
    'background: rgba(0,0,0,0.5)',
    'padding: 4px 10px',
    'border-radius: 4px',
    'pointer-events: none',
  ].join('; ');

  overlay.textContent = 'Score: 0';

  if (!visible) {
    overlay.style.display = 'none';
  }

  document.body.appendChild(overlay);
}

/**
 * Compute points for a trial, update cumulative score, and refresh overlay text.
 *
 * @param {number} errorDistanceNorm - Euclidean distance from click to true endpoint
 *   in PsychoPy height units (e.g. 0.05 for a close prediction).
 * @returns {number} Points earned this trial (0 to score_max_per_trial).
 */
export function updateScore(errorDistanceNorm) {
  let points = Math.max(
    0,
    Math.round(
      CONFIG.FEEDBACK.score_max_per_trial - errorDistanceNorm * CONFIG.FEEDBACK.score_scale
    )
  );

  // Streak bonus: consecutive close predictions earn extra points
  if (errorDistanceNorm <= CONFIG.FEEDBACK.streak_threshold) {
    currentStreak += 1;
    if (currentStreak >= 2) {
      points += CONFIG.FEEDBACK.streak_bonus * (currentStreak - 1);
    }
  } else {
    currentStreak = 0;
  }

  cumulativeScore += points;
  trialCount += 1;

  const overlay = getOverlay();
  if (overlay) {
    const streakText = currentStreak >= 2 ? `  🔥${currentStreak}` : '';
    overlay.textContent = `Score: ${cumulativeScore}${streakText}`;
  }

  return points;
}

/**
 * Hide the score overlay.
 */
export function hideScore() {
  const overlay = getOverlay();
  if (overlay) {
    overlay.style.display = 'none';
  }
}

/**
 * Show the score overlay.
 */
export function showScore() {
  const overlay = getOverlay();
  if (overlay) {
    overlay.style.display = 'block';
  }
}

/**
 * Get the cumulative score across all trials so far.
 *
 * @returns {number} Cumulative score.
 */
export function getTotal() {
  return cumulativeScore;
}

/**
 * Get the number of trials that have contributed to the score.
 *
 * @returns {number} Trial count.
 */
export function getTrialCount() {
  return trialCount;
}
