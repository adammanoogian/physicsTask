/**
 * feedback-trial.js
 *
 * Custom jsPsych plugin that renders post-trial accuracy feedback on a canvas.
 *
 * Displays:
 *   - A dashed error line from the participant's click to the true endpoint
 *   - A ghost ball (outlined circle, no fill) at the true endpoint
 *   - An optional second ghost ball for dual-endpoint mode (PA vs PV)
 *   - A "+" crosshair marker at the participant's click position
 *   - Updates the persistent score overlay via score-tracker.js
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
      /** True endpoint x of Ball B in norm coordinates. */
      true_endpoint_x: {
        type: jsPsych.ParameterType.FLOAT,
        default: 0,
      },
      /** True endpoint y of Ball B in norm coordinates. */
      true_endpoint_y: {
        type: jsPsych.ParameterType.FLOAT,
        default: 0,
      },
      /** PA (physical appearance) endpoint x for dual-endpoint mode. null = not used. */
      pa_endpoint_x: {
        type: jsPsych.ParameterType.FLOAT,
        default: null,
      },
      /** PA (physical appearance) endpoint y for dual-endpoint mode. null = not used. */
      pa_endpoint_y: {
        type: jsPsych.ParameterType.FLOAT,
        default: null,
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

    // ── Draw catch zone (replicate pattern from physics-trial.js) ────────────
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
    const { px: truePx, py: truePy } =
      normToPixel(trial.true_endpoint_x, trial.true_endpoint_y, cw, ch);

    // ── Compute error distance (needed for color-coded line) ─────────────────
    const dx = trial.catch_x - trial.true_endpoint_x;
    const dy = trial.catch_y - trial.true_endpoint_y;
    const errorDistance = Math.sqrt(dx * dx + dy * dy);

    // ── Distance-to-color: green (close) → yellow (moderate) → red (far) ──
    function errorColor(dist) {
      const thresholds = CONFIG.FEEDBACK.error_line_thresholds;
      for (const t of thresholds) {
        if (dist <= t.max) return t.color;
      }
      return CONFIG.FEEDBACK.error_line_color_far;
    }

    // ── Draw dashed error line ───────────────────────────────────────────────
    ctx.save();
    ctx.strokeStyle = errorColor(errorDistance);
    ctx.lineWidth   = CONFIG.FEEDBACK.error_line_width;
    ctx.setLineDash([8, 6]);
    ctx.beginPath();
    ctx.moveTo(catchPx, catchPy);
    ctx.lineTo(truePx, truePy);
    ctx.stroke();
    ctx.restore();

    // ── Ghost ball radius in pixels ──────────────────────────────────────────
    const ghostRadiusPx = normSizeToPixel(trial.ball_diameter / 2, ch);

    // ── Draw ghost ball (outlined circle, no fill) ────────────────────────────
    // In dual-endpoint mode, the PV ball uses pv_endpoint_color instead of ghost_ball_color.
    const pvColor = (trial.pa_endpoint_x !== null && trial.pa_endpoint_y !== null)
      ? CONFIG.FEEDBACK.pv_endpoint_color
      : CONFIG.FEEDBACK.ghost_ball_color;

    ctx.save();
    ctx.strokeStyle = pvColor;
    ctx.lineWidth   = CONFIG.FEEDBACK.ghost_ball_line_width;
    ctx.beginPath();
    ctx.arc(truePx, truePy, ghostRadiusPx, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // ── Draw ghost ball label in dual-endpoint mode ───────────────────────────
    // In dual-endpoint mode, label the PV ghost ball with "PV" below it.
    if (trial.pa_endpoint_x !== null && trial.pa_endpoint_y !== null) {
      ctx.save();
      ctx.fillStyle    = pvColor;
      ctx.font         = '10px sans-serif';
      ctx.textAlign    = 'center';
      ctx.textBaseline = 'top';
      ctx.fillText('PV', truePx, truePy + ghostRadiusPx + 3);
      ctx.restore();
    }

    // ── Draw PA endpoint ghost ball (dual-endpoint mode only) ─────────────────
    if (trial.pa_endpoint_x !== null && trial.pa_endpoint_y !== null) {
      const { px: paPx, py: paPy } =
        normToPixel(trial.pa_endpoint_x, trial.pa_endpoint_y, cw, ch);

      ctx.save();
      ctx.strokeStyle = CONFIG.FEEDBACK.pa_endpoint_color;
      ctx.lineWidth   = CONFIG.FEEDBACK.ghost_ball_line_width;
      ctx.beginPath();
      ctx.arc(paPx, paPy, ghostRadiusPx, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      // Label the PA ghost ball
      ctx.save();
      ctx.fillStyle    = CONFIG.FEEDBACK.pa_endpoint_color;
      ctx.font         = '10px sans-serif';
      ctx.textAlign    = 'center';
      ctx.textBaseline = 'top';
      ctx.fillText('PA', paPx, paPy + ghostRadiusPx + 3);
      ctx.restore();
    }

    // ── Draw "+" crosshair at participant's click position ────────────────────
    const ARM = 8; // arm length in pixels
    ctx.save();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth   = 2;
    ctx.setLineDash([]); // solid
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
        trial_part:       'feedback',
        trial_index:      trial.trial_index,
        feedback_rt:      performance.now() - trialStartTime,
        points_earned:    points,
        error_distance:   errorDistance,
        catch_x:          trial.catch_x,
        catch_y:          trial.catch_y,
        true_endpoint_x:  trial.true_endpoint_x,
        true_endpoint_y:  trial.true_endpoint_y,
      });
    }

    // Bind so `this` resolves to the plugin instance inside the closure
    document.addEventListener('keydown', onKeyDown.bind(this));
  }
}

export default FeedbackTrialPlugin;

// ─────────────────────────────────────────────────────────────────────────────
// createFeedbackTrial helper
//
// Builds a jsPsych trial definition for FeedbackTrialPlugin using lazy (function)
// parameters so that catch_x/catch_y are read from the previous physics trial's
// data at timeline execution time — not when the timeline is built.
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Build a feedback trial node for a given trial index.
 *
 * catch_x and catch_y are read lazily from the preceding physics trial's jsPsych
 * data at execution time, so the timeline can be built before the experiment runs.
 *
 * true_endpoint_x/y is sourced from `trueEndpoints[trialIndex]` if provided
 * (precomputed from full_paths.csv), or falls back to the previous physics trial's
 * true_endpoint_x/true_endpoint_y (populated in live mode by physics-trial.js).
 *
 * @param {number} trialIndex - 0-based trial index.
 * @param {Array<{x: number, y: number}>|null} trueEndpoints
 *   Pre-extracted true endpoints from full_paths.csv, or null to use live data.
 * @param {object} jsPsychInstance - The running jsPsych instance.
 * @returns {object} jsPsych trial definition object.
 */
export function createFeedbackTrial(trialIndex, trueEndpoints, jsPsychInstance) {
  // DUAL-ENDPOINT NOTE: When full_paths_aligned.csv is generated (containing
  // path{n}_objD_x / path{n}_objD_y columns for physics-aligned Ball B),
  // load it here and pass pa_endpoint_x/y. For now, dual_endpoint config
  // flag is supported but shows only the PV endpoint until aligned CSV exists.
  //
  // In dual-endpoint mode, the plugin renders TWO labeled ghost balls:
  //   PV (physics-violating) — uses CONFIG.FEEDBACK.pv_endpoint_color (blue)
  //   PA (physics-aligned)   — uses CONFIG.FEEDBACK.pa_endpoint_color (grey)
  // When pa_endpoint_x is null (current default), it renders a single white ghost ball.

  if (CONFIG.FEEDBACK.dual_endpoint) {
    console.info(
      `createFeedbackTrial [${trialIndex}]: Dual-endpoint mode enabled but PA endpoint data ` +
      'not yet available. Requires full_paths_aligned.csv. Rendering single PV endpoint.'
    );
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
    true_endpoint_x: trueEndpoints && trueEndpoints[trialIndex] !== undefined
      // Precomputed mode: static value read from full_paths.csv at timeline build time
      ? trueEndpoints[trialIndex].x
      // Live mode: lazy function reads from previous physics trial's jsPsych data at runtime
      : () => {
          const rows = jsPsychInstance.data.get()
            .filter({ trial_part: 'physics_trial', trial_index: trialIndex })
            .last(1).values();
          return rows[0]?.true_endpoint_x ?? 0;
        },
    true_endpoint_y: trueEndpoints && trueEndpoints[trialIndex] !== undefined
      ? trueEndpoints[trialIndex].y
      : () => {
          const rows = jsPsychInstance.data.get()
            .filter({ trial_part: 'physics_trial', trial_index: trialIndex })
            .last(1).values();
          return rows[0]?.true_endpoint_y ?? 0;
        },
    // PA (physics-aligned) endpoint: null until full_paths_aligned.csv is available.
    // Plugin gracefully falls back to single-ball mode when these are null.
    pa_endpoint_x: null,
    pa_endpoint_y: null,
    canvas_width:  window.innerWidth,
    canvas_height: window.innerHeight,
    data: {
      trial_part:  'feedback',
      trial_index: trialIndex,
    },
  };
}
