/**
 * feedback-trial.js
 *
 * Custom jsPsych plugin that renders post-trial accuracy feedback on a canvas.
 *
 * Displays:
 *   - A ghost ball (outlined circle, no fill) at the feedback endpoint
 *   - A dashed error line from the participant's prediction to the ghost ball
 *   - A "+" crosshair marker at the participant's click position
 *   - Points earned and error distance
 *   - Updates the persistent score overlay via score-tracker.js
 *
 * The feedback endpoint is determined by CONFIG.FEEDBACK.endpoint_mode:
 *   'pv'     — physics-violating Ball B endpoint (default)
 *   'pa'     — physics-aligned endpoint (requires pa_endpoint data)
 *   'custom' — PV endpoint shifted by CONFIG.FEEDBACK.custom_endpoint_offset
 *
 * The trial ends when the participant presses any key.
 *
 * Coordinate system: PsychoPy height units (origin = screen centre, y+ up).
 */

import { normToPixel, normSizeToPixel } from '../utils/coordinates.js';
import { CONFIG } from '../config.js';
import { updateScore } from '../utils/score-tracker.js';

// ─── Plugin class ─────────────────────────────────────────────────────────────
class FeedbackTrialPlugin {
  static info = {
    name: 'feedback-trial',
    parameters: {
      /** 0-based index of this trial in the block (for data pairing). */
      trial_index: {
        type: jsPsych.ParameterType.INT,
        default: 0,
      },
      /** Participant's click x position in norm (PsychoPy height) coordinates. */
      catch_x: {
        type: jsPsych.ParameterType.FLOAT,
        default: 0,
      },
      /** Participant's click y position in norm (PsychoPy height) coordinates. */
      catch_y: {
        type: jsPsych.ParameterType.FLOAT,
        default: 0,
      },
      /** Feedback endpoint x in norm coordinates (resolved by createFeedbackTrial). */
      feedback_endpoint_x: {
        type: jsPsych.ParameterType.FLOAT,
        default: 0,
      },
      /** Feedback endpoint y in norm coordinates (resolved by createFeedbackTrial). */
      feedback_endpoint_y: {
        type: jsPsych.ParameterType.FLOAT,
        default: 0,
      },
      /** Ball diameter in height units (used to compute ghost ball radius). */
      ball_diameter: {
        type: jsPsych.ParameterType.FLOAT,
        default: CONFIG.BALL_DIAMETER,
      },
      /** Canvas width in pixels. */
      canvas_width: {
        type: jsPsych.ParameterType.INT,
        default: CONFIG.CANVAS_WIDTH,
      },
      /** Canvas height in pixels. */
      canvas_height: {
        type: jsPsych.ParameterType.INT,
        default: CONFIG.CANVAS_HEIGHT,
      },
    },
  };

  constructor(jsPsych) {
    this.jsPsych = jsPsych;
  }

  trial(display_element, trial) {
    const trialStartTime = performance.now();

    // ── Canvas setup ─────────────────────────────────────────────────────────
    const cw = trial.canvas_width;
    const ch = trial.canvas_height;

    const canvas = document.createElement('canvas');
    canvas.width  = cw;
    canvas.height = ch;
    canvas.style.display = 'block';
    canvas.style.margin  = '0 auto';

    display_element.innerHTML = '';
    display_element.appendChild(canvas);

    const ctx = canvas.getContext('2d');

    // ── Draw black background ────────────────────────────────────────────────
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, cw, ch);

    // ── Draw catch zone ──────────────────────────────────────────────────────
    const CZ = CONFIG.CATCH_ZONE;
    const leftNorm  = CZ.x - CZ.w / 2;
    const topNorm   = CZ.y + CZ.h / 2;
    const { px: czLeft, py: czTop } = normToPixel(leftNorm, topNorm, cw, ch);
    const czWidth  = normSizeToPixel(CZ.w, ch);
    const czHeight = normSizeToPixel(CZ.h, ch);

    ctx.fillStyle   = 'rgba(0, 180, 0, 0.3)';
    ctx.strokeStyle = 'rgba(0, 150, 0, 1)';
    ctx.lineWidth   = 2;
    ctx.fillRect(czLeft, czTop, czWidth, czHeight);
    ctx.strokeRect(czLeft, czTop, czWidth, czHeight);

    // ── Convert key positions to pixels ─────────────────────────────────────
    const { px: catchPx, py: catchPy } =
      normToPixel(trial.catch_x, trial.catch_y, cw, ch);
    const { px: endPx, py: endPy } =
      normToPixel(trial.feedback_endpoint_x, trial.feedback_endpoint_y, cw, ch);

    // ── Compute error distance (height units) ───────────────────────────────
    const dx = trial.catch_x - trial.feedback_endpoint_x;
    const dy = trial.catch_y - trial.feedback_endpoint_y;
    const errorDistance = Math.sqrt(dx * dx + dy * dy);

    // ── Distance-to-color: green (close) → yellow (moderate) → red (far) ──
    function errorColor(dist) {
      const thresholds = CONFIG.FEEDBACK.error_line_thresholds;
      for (const t of thresholds) {
        if (dist <= t.max) return t.color;
      }
      return CONFIG.FEEDBACK.error_line_color_far;
    }

    // ── Draw dashed error line from prediction to endpoint ───────────────────
    ctx.save();
    ctx.strokeStyle = errorColor(errorDistance);
    ctx.lineWidth   = CONFIG.FEEDBACK.error_line_width;
    ctx.setLineDash([8, 6]);
    ctx.beginPath();
    ctx.moveTo(catchPx, catchPy);
    ctx.lineTo(endPx, endPy);
    ctx.stroke();
    ctx.restore();

    // ── Draw ghost ball (outlined circle, no fill) at feedback endpoint ──────
    const ghostRadiusPx = normSizeToPixel(trial.ball_diameter / 2, ch);

    ctx.save();
    ctx.strokeStyle = CONFIG.FEEDBACK.ghost_ball_color;
    ctx.lineWidth   = CONFIG.FEEDBACK.ghost_ball_line_width;
    ctx.beginPath();
    ctx.arc(endPx, endPy, ghostRadiusPx, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // ── Draw "+" crosshair at participant's prediction ───────────────────────
    const ARM = 8; // arm length in pixels
    ctx.save();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth   = 2;
    ctx.setLineDash([]);
    ctx.beginPath();
    ctx.moveTo(catchPx - ARM, catchPy);
    ctx.lineTo(catchPx + ARM, catchPy);
    ctx.moveTo(catchPx, catchPy - ARM);
    ctx.lineTo(catchPx, catchPy + ARM);
    ctx.stroke();
    ctx.restore();

    // ── Scoring ──────────────────────────────────────────────────────────────
    let points = 0;
    if (CONFIG.FEEDBACK.show_score) {
      points = updateScore(errorDistance);
    }

    // ── Points earned and distance display ──────────────────────────────────
    ctx.save();
    ctx.textAlign    = 'center';
    ctx.textBaseline = 'middle';
    if (CONFIG.FEEDBACK.show_score) {
      ctx.fillStyle = errorColor(errorDistance);
      ctx.font      = 'bold 28px sans-serif';
      ctx.fillText(`+${points} points`, cw / 2, ch / 2 - 30);
    }
    ctx.fillStyle = '#aaaaaa';
    ctx.font      = '14px sans-serif';
    const distPct = (errorDistance * 100).toFixed(1);
    ctx.fillText(`Distance: ${distPct}%`, cw / 2, ch / 2 + 10);
    ctx.restore();

    // ── "Press any key to continue" prompt ────────────────────────────────────
    ctx.save();
    ctx.fillStyle  = '#ffffff';
    ctx.font       = '16px sans-serif';
    ctx.textAlign  = 'center';
    ctx.textBaseline = 'bottom';
    ctx.fillText('Press any key to continue', cw / 2, ch - 20);
    ctx.restore();

    // ── Keypress handler ─────────────────────────────────────────────────────
    function onKeyDown() {
      document.removeEventListener('keydown', onKeyDown);
      this.jsPsych.finishTrial({
        trial_part:           'feedback',
        trial_index:          trial.trial_index,
        feedback_rt:          performance.now() - trialStartTime,
        points_earned:        points,
        error_distance:       errorDistance,
        catch_x:              trial.catch_x,
        catch_y:              trial.catch_y,
        feedback_endpoint_x:  trial.feedback_endpoint_x,
        feedback_endpoint_y:  trial.feedback_endpoint_y,
        endpoint_mode:        CONFIG.FEEDBACK.endpoint_mode,
      });
    }

    document.addEventListener('keydown', onKeyDown.bind(this));
  }
}

export default FeedbackTrialPlugin;

// ─────────────────────────────────────────────────────────────────────────────
// createFeedbackTrial helper
//
// Builds a jsPsych trial definition for FeedbackTrialPlugin. Resolves which
// endpoint to show based on CONFIG.FEEDBACK.endpoint_mode:
//   'pv'     — PV endpoint from full_paths.csv or live engine data (default)
//   'pa'     — PA endpoint from full_paths_aligned.csv (future)
//   'custom' — PV endpoint shifted by custom_endpoint_offset
//
// catch_x/y use lazy (function) parameters so values are read from the
// previous physics trial's jsPsych data at execution time.
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Build a feedback trial node for a given trial index.
 *
 * @param {number} trialIndex - 0-based trial index.
 * @param {Array<{x: number, y: number}>|null} trueEndpoints
 *   Pre-extracted PV endpoints from full_paths.csv, or null to use live data.
 * @param {Array<{x: number, y: number}>|null} paEndpoints
 *   Pre-extracted PA endpoints from full_paths_aligned.csv, or null.
 * @param {object} jsPsychInstance - The running jsPsych instance.
 * @returns {object} jsPsych trial definition object.
 */
export function createFeedbackTrial(trialIndex, trueEndpoints, paEndpoints, jsPsychInstance) {
  const mode = CONFIG.FEEDBACK.endpoint_mode;

  // Resolve the PV endpoint (physics-violating Ball B trajectory)
  const pvEndpointX = trueEndpoints && trueEndpoints[trialIndex] !== undefined
    ? trueEndpoints[trialIndex].x
    : () => {
        const rows = jsPsychInstance.data.get()
          .filter({ trial_part: 'physics_trial', trial_index: trialIndex })
          .last(1).values();
        return rows[0]?.true_endpoint_x ?? 0;
      };
  const pvEndpointY = trueEndpoints && trueEndpoints[trialIndex] !== undefined
    ? trueEndpoints[trialIndex].y
    : () => {
        const rows = jsPsychInstance.data.get()
          .filter({ trial_part: 'physics_trial', trial_index: trialIndex })
          .last(1).values();
        return rows[0]?.true_endpoint_y ?? 0;
      };

  // Resolve feedback endpoint based on mode
  let feedbackX, feedbackY;

  if (mode === 'pa' && paEndpoints && paEndpoints[trialIndex] !== undefined) {
    feedbackX = paEndpoints[trialIndex].x;
    feedbackY = paEndpoints[trialIndex].y;
  } else if (mode === 'custom') {
    const offset = CONFIG.FEEDBACK.custom_endpoint_offset;
    // For static PV values, apply offset directly; for lazy functions, wrap in a new function
    if (typeof pvEndpointX === 'function') {
      feedbackX = () => pvEndpointX() + offset.x;
      feedbackY = () => pvEndpointY() + offset.y;
    } else {
      feedbackX = pvEndpointX + offset.x;
      feedbackY = pvEndpointY + offset.y;
    }
  } else {
    // Default: 'pv' mode (or 'pa' without data falls back to PV)
    feedbackX = pvEndpointX;
    feedbackY = pvEndpointY;
  }

  return {
    type: FeedbackTrialPlugin,
    trial_index: trialIndex,
    catch_x: () => {
      const rows = jsPsychInstance.data.get()
        .filter({ trial_part: 'physics_trial', trial_index: trialIndex })
        .last(1).values();
      return rows[0]?.catch_x ?? 0;
    },
    catch_y: () => {
      const rows = jsPsychInstance.data.get()
        .filter({ trial_part: 'physics_trial', trial_index: trialIndex })
        .last(1).values();
      return rows[0]?.catch_y ?? 0;
    },
    feedback_endpoint_x: feedbackX,
    feedback_endpoint_y: feedbackY,
    canvas_width:  window.innerWidth,
    canvas_height: window.innerHeight,
    data: {
      trial_part:  'feedback',
      trial_index: trialIndex,
    },
  };
}
