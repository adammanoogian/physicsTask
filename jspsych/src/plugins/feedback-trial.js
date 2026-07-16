/**
 * feedback-trial.js
 *
 * Custom jsPsych plugin that renders post-trial accuracy feedback on a canvas.
 *
 * Displays:
 *   - A ghost ball (outlined circle, no fill) at the bias-interpolated feedback endpoint
 *   - A dashed error line from the participant's prediction to the ghost ball
 *   - A "+" crosshair at the participant's click position
 *   - Points earned and error distance (normalised to screen diagonal)
 *   - Updates the persistent score overlay via score-tracker.js
 *
 * The feedback endpoint is computed per-trial as:
 *     feedback_endpoint = PV + bias × (PA - PV)
 * where bias comes from trial_metadata.csv:feedback_bias (default 0 = PV).
 * Real-valued, no clamping. bias=0 → PV (Phase 3 behaviour), bias=1 → PA.
 *
 * Score and streak target the endpoint chosen by CONFIG.FEEDBACK.reward_target:
 *   'displayed' = score against the rendered ghost ball (Phase 3 behaviour)
 *   'pv'        = score against the physics-violating endpoint
 *   'pa'        = score against the physics-aligned endpoint
 *
 * The trial ends when the participant presses any key.
 *
 * Coordinate system: PsychoPy height units (origin = screen centre, y+ up).
 */

import { normToPixel, normSizeToPixel } from '../utils/coordinates.js';
import { angularError, angleLerp, wrapAngle } from '../utils/angular.js';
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
      /** PV (physics-violating) endpoint x in norm coordinates — used by reward_target='pv'. */
      pv_endpoint_x: {
        type: jsPsych.ParameterType.FLOAT,
        default: 0,
      },
      pv_endpoint_y: {
        type: jsPsych.ParameterType.FLOAT,
        default: 0,
      },
      /** PA (physics-aligned) endpoint x in norm coordinates — used by reward_target='pa'. */
      pa_endpoint_x: {
        type: jsPsych.ParameterType.FLOAT,
        default: 0,
      },
      pa_endpoint_y: {
        type: jsPsych.ParameterType.FLOAT,
        default: 0,
      },
      /** Per-trial bias scalar used in the interpolation formula. Logged for analysis. */
      feedback_bias: {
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
      // ── Phase 6: disc (circular-error) arena params — additive, default keeps
      // rect behaviour unchanged when arena_mode is left at its default.
      /** 'rect' (default, byte-for-byte unchanged) | 'disc' (Phase 6 circular-error path). */
      arena_mode: {
        type: jsPsych.ParameterType.STRING,
        default: 'rect',
      },
      /** Participant's predicted exit angle on the disc rim, radians. */
      predicted_exit_angle: {
        type: jsPsych.ParameterType.FLOAT,
        default: 0,
      },
      /** Ground-truth (PV) exit angle, radians — used by reward_target='pv'. */
      pv_exit_angle: {
        type: jsPsych.ParameterType.FLOAT,
        default: 0,
      },
      /** Physics-aligned (PA) exit angle, radians — used by reward_target='pa'; falls back to PV. */
      pa_exit_angle: {
        type: jsPsych.ParameterType.FLOAT,
        default: 0,
      },
      /** Bias-resolved feedback exit angle (via angleLerp), radians — the displayed ghost. */
      feedback_exit_angle: {
        type: jsPsych.ParameterType.FLOAT,
        default: 0,
      },
      /** Disc geometry: { center: {x, y}, arena_radius, ball_diameter } (norm/height units). */
      disc_params: {
        type: jsPsych.ParameterType.OBJECT,
        default: null,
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

    // ── Disc (circular-error) feedback path (Phase 6) ────────────────────────
    // Entirely separate render + scoring path, gated by arena_mode. Returns
    // BEFORE any rect-mode drawing/scoring/finishTrial below, so the rect path
    // is byte-for-byte unchanged when arena_mode !== 'disc'.
    if (trial.arena_mode === 'disc') {
      const jsPsychRef = this.jsPsych;
      const dp = trial.disc_params || {
        center: CONFIG.DISC.center,
        arena_radius: CONFIG.DISC.arena_radius,
        ball_diameter: CONFIG.DISC.moving_ball_diameter,
      };

      // Black background
      ctx.fillStyle = '#000000';
      ctx.fillRect(0, 0, cw, ch);

      // ── Arena rim (stroked circle) ───────────────────────────────────────
      const { px: centerPx, py: centerPy } = normToPixel(dp.center.x, dp.center.y, cw, ch);
      const arenaRadiusPx = normSizeToPixel(dp.arena_radius, ch);
      ctx.save();
      ctx.strokeStyle = CONFIG.DISC.rim_color_go;
      ctx.lineWidth   = CONFIG.DISC.rim_line_width;
      ctx.beginPath();
      ctx.arc(centerPx, centerPy, arenaRadiusPx, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      // Rim point helper: angle (radians) -> norm/height-unit {x, y}
      const rimPoint = (angle) => ({
        x: dp.center.x + dp.arena_radius * Math.cos(angle),
        y: dp.center.y + dp.arena_radius * Math.sin(angle),
      });

      const predictedPoint = rimPoint(trial.predicted_exit_angle);
      const feedbackPoint  = rimPoint(trial.feedback_exit_angle);
      const { px: predPx, py: predPy } = normToPixel(predictedPoint.x, predictedPoint.y, cw, ch);
      const { px: fbPx, py: fbPy }     = normToPixel(feedbackPoint.x, feedbackPoint.y, cw, ch);

      // ── Displayed angular error (predicted vs the ghost/feedback endpoint) ──
      // Normalised to [0,1] against PI (the max possible circular error) so the
      // existing CONFIG.FEEDBACK.error_line_thresholds fractions apply unchanged.
      const displayedAngErr = angularError(trial.predicted_exit_angle, trial.feedback_exit_angle);
      const displayedAngErrRatio = displayedAngErr / Math.PI;

      function errorColor(ratio) {
        const thresholds = CONFIG.FEEDBACK.error_line_thresholds;
        for (const t of thresholds) {
          if (ratio <= t.max) return t.color;
        }
        return CONFIG.FEEDBACK.error_line_color_far;
      }

      // ── Dashed chord line from prediction to feedback (ghost) rim point ─────
      ctx.save();
      ctx.strokeStyle = errorColor(displayedAngErrRatio);
      ctx.lineWidth   = CONFIG.FEEDBACK.error_line_width;
      ctx.setLineDash([8, 6]);
      ctx.beginPath();
      ctx.moveTo(predPx, predPy);
      ctx.lineTo(fbPx, fbPy);
      ctx.stroke();
      ctx.restore();

      // ── Ghost target (outlined circle, no fill) at feedback exit rim point ──
      const ghostRadiusPx = normSizeToPixel(dp.ball_diameter / 2, ch);
      ctx.save();
      ctx.strokeStyle = CONFIG.FEEDBACK.ghost_ball_color;
      ctx.lineWidth   = CONFIG.FEEDBACK.ghost_ball_line_width;
      ctx.beginPath();
      ctx.arc(fbPx, fbPy, ghostRadiusPx, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      // ── "+" crosshair at participant's predicted exit rim point ────────────
      const ARM = 8; // arm length in pixels
      ctx.save();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth   = 2;
      ctx.setLineDash([]);
      ctx.beginPath();
      ctx.moveTo(predPx - ARM, predPy);
      ctx.lineTo(predPx + ARM, predPy);
      ctx.moveTo(predPx, predPy - ARM);
      ctx.lineTo(predPx, predPy + ARM);
      ctx.stroke();
      ctx.restore();

      // ── Scoring: pick scoring angle per CONFIG.FEEDBACK.reward_target ───────
      // 'pv' -> pv_exit_angle; 'pa' -> pa_exit_angle; else -> feedback_exit_angle.
      const target = CONFIG.FEEDBACK.reward_target;
      let scoringAngle;
      if (target === 'pv') {
        scoringAngle = trial.pv_exit_angle;
      } else if (target === 'pa') {
        scoringAngle = trial.pa_exit_angle;
      } else {
        scoringAngle = trial.feedback_exit_angle;
      }
      const scoringAngErr = angularError(trial.predicted_exit_angle, scoringAngle);
      // Arc-length distance keeps updateScore/streak thresholds in the same
      // height-unit scale as rect mode (RESEARCH: arc-length metric).
      const arcLenDistance = dp.arena_radius * scoringAngErr;

      let points = 0;
      if (CONFIG.FEEDBACK.show_score) {
        points = updateScore(arcLenDistance);
      }

      // ── Points earned and degree-based error readout ────────────────────────
      // Circular error is naturally bounded [0,180] deg, so no screen-diagonal
      // normalisation is needed here (replaces the rect '%' readout).
      ctx.save();
      ctx.textAlign    = 'center';
      ctx.textBaseline = 'middle';
      if (CONFIG.FEEDBACK.show_score) {
        ctx.fillStyle = errorColor(displayedAngErrRatio);
        ctx.font      = 'bold 28px sans-serif';
        ctx.fillText(`+${points} points`, cw / 2, ch / 2 - 30);
      }
      ctx.fillStyle = '#aaaaaa';
      ctx.font      = '14px sans-serif';
      const errDeg = (scoringAngErr * 180 / Math.PI).toFixed(1);
      ctx.fillText(`Error: ${errDeg} deg`, cw / 2, ch / 2 + 10);
      ctx.restore();

      // ── "Press any key to continue" prompt ───────────────────────────────────
      ctx.save();
      ctx.fillStyle    = '#ffffff';
      ctx.font         = '16px sans-serif';
      ctx.textAlign    = 'center';
      ctx.textBaseline = 'bottom';
      ctx.fillText('Press any key to continue', cw / 2, ch - 20);
      ctx.restore();

      // ── Keypress handler ─────────────────────────────────────────────────────
      // Data row is a superset of the rect feedback schema: the xy rim-point
      // columns (catch_x/y, feedback/pv/pa_endpoint_x/y) and the arc-length
      // displayed_distance/scoring_distance let the sports_perception tidy
      // pipeline and bias-manipulation check consume disc rows unchanged,
      // while the *_angle/*_error columns carry the native circular metrics.
      const pvPoint = rimPoint(trial.pv_exit_angle);
      const paPoint = rimPoint(trial.pa_exit_angle);
      function onDiscKeyDown() {
        document.removeEventListener('keydown', onDiscKeyDown);
        jsPsychRef.finishTrial({
          trial_part:              'feedback',
          trial_index:             trial.trial_index,
          task_trial:              trial.trial_index,
          arena_mode:              'disc',
          predicted_exit_angle:    trial.predicted_exit_angle,
          ground_truth_exit_angle: trial.pv_exit_angle,
          pa_exit_angle:           trial.pa_exit_angle,
          feedback_exit_angle:     trial.feedback_exit_angle,
          circular_error:          displayedAngErr,
          scoring_circular_error:  scoringAngErr,
          // Signed errors (radians, wrap-safe): positive = clicked
          // counter-clockwise of the target angle.
          signed_circular_error:   wrapAngle(trial.predicted_exit_angle - trial.feedback_exit_angle),
          signed_scoring_error:    wrapAngle(trial.predicted_exit_angle - scoringAngle),
          // Arc-length distances (height units) — same scale rect distances
          // use, so scoring.py::points_from_error_distance applies directly.
          displayed_distance:      dp.arena_radius * displayedAngErr,
          scoring_distance:        arcLenDistance,
          // xy rim points (norm/height units), rect-schema column names.
          catch_x:                 predictedPoint.x,
          catch_y:                 predictedPoint.y,
          feedback_endpoint_x:     feedbackPoint.x,
          feedback_endpoint_y:     feedbackPoint.y,
          pv_endpoint_x:           pvPoint.x,
          pv_endpoint_y:           pvPoint.y,
          pa_endpoint_x:           paPoint.x,
          pa_endpoint_y:           paPoint.y,
          reward_target:           CONFIG.FEEDBACK.reward_target,
          feedback_bias:           trial.feedback_bias,
          points_earned:           points,
          feedback_rt:             performance.now() - trialStartTime,
        });
      }

      document.addEventListener('keydown', onDiscKeyDown);
      return;
    }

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

    // ── Compute displayed-endpoint distance (used by error line color) ──────
    const dx = trial.catch_x - trial.feedback_endpoint_x;
    const dy = trial.catch_y - trial.feedback_endpoint_y;
    const displayedDistance = Math.sqrt(dx * dx + dy * dy);

    // ── Compute scoring-endpoint distance per CONFIG.FEEDBACK.reward_target ──
    // 'displayed' (default) = score against the rendered ghost ball (= Phase 3)
    // 'pv'                  = score against the physics-violating endpoint
    // 'pa'                  = score against the physics-aligned endpoint
    const target = CONFIG.FEEDBACK.reward_target;
    let scoringEndpointX, scoringEndpointY;
    if (target === 'pv') {
      scoringEndpointX = trial.pv_endpoint_x;
      scoringEndpointY = trial.pv_endpoint_y;
    } else if (target === 'pa') {
      scoringEndpointX = trial.pa_endpoint_x;
      scoringEndpointY = trial.pa_endpoint_y;
    } else {
      scoringEndpointX = trial.feedback_endpoint_x;
      scoringEndpointY = trial.feedback_endpoint_y;
    }
    const sdx = trial.catch_x - scoringEndpointX;
    const sdy = trial.catch_y - scoringEndpointY;
    const scoringDistance = Math.sqrt(sdx * sdx + sdy * sdy);

    // ── Distance-to-color: green (close) → yellow (moderate) → red (far) ──
    function errorColor(dist) {
      const thresholds = CONFIG.FEEDBACK.error_line_thresholds;
      for (const t of thresholds) {
        if (dist <= t.max) return t.color;
      }
      return CONFIG.FEEDBACK.error_line_color_far;
    }

    // ── Draw dashed error line from prediction to displayed endpoint ─────────
    // Colour is based on displayedDistance (visual cue tied to the line itself).
    ctx.save();
    ctx.strokeStyle = errorColor(displayedDistance);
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

    // ── Scoring (uses scoringDistance — routed through reward_target) ────────
    let points = 0;
    if (CONFIG.FEEDBACK.show_score) {
      points = updateScore(scoringDistance);
    }

    // ── Points earned and distance display ──────────────────────────────────
    ctx.save();
    ctx.textAlign    = 'center';
    ctx.textBaseline = 'middle';
    if (CONFIG.FEEDBACK.show_score) {
      // Points colour follows displayedDistance so it matches the visible line colour (UX cue).
      ctx.fillStyle = errorColor(displayedDistance);
      ctx.font      = 'bold 28px sans-serif';
      ctx.fillText(`+${points} points`, cw / 2, ch / 2 - 30);
    }
    ctx.fillStyle = '#aaaaaa';
    ctx.font      = '14px sans-serif';
    // Phase 5 fix (2026-04-05-fix-feedback-reward-distance todo):
    // Previous code displayed errorDistance * 100 with a '%' suffix, but errorDistance
    // is in PsychoPy height units (unbounded above), not a 0-100 percentage. Normalise
    // to the screen diagonal so the % is honest. Uses scoringDistance so the displayed
    // Distance label is consistent with the points awarded under any reward_target
    // (Research Pitfall 5).
    const aspectRatio = cw / ch;
    const maxDistance = Math.hypot(aspectRatio, 1);  // furthest possible click→ghost in height units
    const distPct = (scoringDistance / maxDistance * 100).toFixed(1);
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
        // Phase 5: log both displayed and scoring distances for transparency
        displayed_distance:   displayedDistance,
        scoring_distance:     scoringDistance,
        reward_target:        CONFIG.FEEDBACK.reward_target,
        feedback_bias:        trial.feedback_bias,
        catch_x:              trial.catch_x,
        catch_y:              trial.catch_y,
        feedback_endpoint_x:  trial.feedback_endpoint_x,
        feedback_endpoint_y:  trial.feedback_endpoint_y,
        pv_endpoint_x:        trial.pv_endpoint_x,
        pv_endpoint_y:        trial.pv_endpoint_y,
        pa_endpoint_x:        trial.pa_endpoint_x,
        pa_endpoint_y:        trial.pa_endpoint_y,
      });
    }

    document.addEventListener('keydown', onKeyDown.bind(this));
  }
}

export default FeedbackTrialPlugin;

// ─────────────────────────────────────────────────────────────────────────────
// createFeedbackTrial helper
//
// Builds a jsPsych trial definition for FeedbackTrialPlugin. Resolves the
// feedback endpoint via the bias-scalar interpolation:
//   feedback_endpoint = PV + bias × (PA - PV)
// bias is drawn from the per-trial value in trial_metadata.csv (default 0 = PV).
// When paEndpoints is missing or the slot is undefined, paX/paY collapse to
// pvX/pvY, so the formula degrades cleanly to the bias=0 branch.
//
// catch_x/y use lazy (function) parameters so values are read from the
// previous physics trial's jsPsych data at execution time.
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Build a feedback trial node for a given trial index.
 *
 * Phase 5: bias-scalar interpolation replaces the legacy endpoint switch:
 *   feedback_endpoint = PV + bias × (PA - PV)
 * bias is drawn from the per-trial value in trial_metadata.csv (default 0 = PV).
 *
 * @param {number} trialIndex - 0-based trial index.
 * @param {Array<{x: number, y: number}>|null} trueEndpoints - PV endpoints from full_paths.csv (Phase 3).
 * @param {Array<{x: number, y: number}>|null} paEndpoints   - PA endpoints from full_paths_aligned.csv (Phase 5).
 * @param {number} biasOverride - Per-trial bias scalar (from metadata[i].feedbackBias).
 * @param {object} jsPsychInstance - Running jsPsych instance (for lazy live-mode lookups).
 * @returns {object} jsPsych trial definition.
 */
export function createFeedbackTrial(trialIndex, trueEndpoints, paEndpoints, biasOverride, jsPsychInstance) {
  const bias = (typeof biasOverride === 'number' && Number.isFinite(biasOverride))
    ? biasOverride
    : CONFIG.FEEDBACK.default_bias;

  // ── Resolve PV endpoint (lazy fallback for live-mode trials w/o full_paths.csv) ─
  const pvX = trueEndpoints && trueEndpoints[trialIndex] !== undefined
    ? trueEndpoints[trialIndex].x
    : () => {
        const rows = jsPsychInstance.data.get()
          .filter({ trial_part: 'physics_trial', trial_index: trialIndex })
          .last(1).values();
        return rows[0]?.true_endpoint_x ?? 0;
      };
  const pvY = trueEndpoints && trueEndpoints[trialIndex] !== undefined
    ? trueEndpoints[trialIndex].y
    : () => {
        const rows = jsPsychInstance.data.get()
          .filter({ trial_part: 'physics_trial', trial_index: trialIndex })
          .last(1).values();
        return rows[0]?.true_endpoint_y ?? 0;
      };

  // ── Resolve PA endpoint (Phase 5; falls back to PV when aligned CSV is missing)
  // When paEndpoints is null OR the slot is undefined, paX = pvX so the formula
  // collapses to the bias=0 branch silently — backwards-compatible regression
  // shield for missing full_paths_aligned.csv.
  const paX = (paEndpoints && paEndpoints[trialIndex] !== undefined)
    ? paEndpoints[trialIndex].x
    : pvX;
  const paY = (paEndpoints && paEndpoints[trialIndex] !== undefined)
    ? paEndpoints[trialIndex].y
    : pvY;

  // ── Bias-scalar interpolation: bias=0 → PV, bias=1 → PA, real-valued unbounded ─
  // If pvX or paX is a function (lazy fallback), wrap the whole formula in a closure.
  // Eager path (both static numbers) is the common case.
  const pvIsLazy = typeof pvX === 'function';
  const paIsLazy = typeof paX === 'function';
  let feedbackX, feedbackY;
  if (pvIsLazy || paIsLazy) {
    feedbackX = () => {
      const px = pvIsLazy ? pvX() : pvX;
      const ax = paIsLazy ? paX() : paX;
      return px + bias * (ax - px);
    };
    feedbackY = () => {
      const py = pvIsLazy ? pvY() : pvY;
      const ay = paIsLazy ? paY() : paY;
      return py + bias * (ay - py);
    };
  } else {
    feedbackX = pvX + bias * (paX - pvX);
    feedbackY = pvY + bias * (paY - pvY);
  }

  // For pv/pa-targeted scoring, the plugin needs concrete values (not closures)
  // for trial.pv_endpoint_x etc. Wrap lazy paths in arrow fns; eager paths pass through.
  const pvForPlugin_x = pvIsLazy ? (() => pvX()) : pvX;
  const pvForPlugin_y = pvIsLazy ? (() => pvY()) : pvY;
  const paForPlugin_x = paIsLazy ? (() => paX()) : paX;
  const paForPlugin_y = paIsLazy ? (() => paY()) : paY;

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
    pv_endpoint_x:       pvForPlugin_x,
    pv_endpoint_y:       pvForPlugin_y,
    pa_endpoint_x:       paForPlugin_x,
    pa_endpoint_y:       paForPlugin_y,
    feedback_bias:       bias,
    canvas_width:  window.innerWidth,
    canvas_height: window.innerHeight,
    data: {
      trial_part:  'feedback',
      trial_index: trialIndex,
    },
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// createDiscFeedbackTrial helper (Phase 6)
//
// Builds a jsPsych trial definition for FeedbackTrialPlugin in disc (angular)
// mode. Mirrors createFeedbackTrial's structure but resolves ANGLES instead of
// xy endpoints. The feedback exit angle MUST be resolved via the wrap-safe
// angleLerp(pv, pa, bias) helper (angular.js) — NEVER a naive linear
// `pv + bias*(pa-pv)` on raw angle values, which breaks at the +/-180deg wrap
// boundary (see angular.js / 06-RESEARCH.md Risk 5).
//
// predicted_exit_angle/pv_exit_angle are read lazily from the previous
// physics trial's jsPsych data (trial_part:'physics_trial', trial_index),
// mirroring the rect builder's lazy catch_x/y pattern for live-mode trials.
//
// PA exit angle: the MVP has no separate PA disc source, so pa_exit_angle
// falls back to pv_exit_angle (bias collapses to PV) UNLESS discParams
// supplies a numeric pa_exit_angle — this parallels the rect builder's
// PA-missing collapse to PV.
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Build a disc (circular-error) feedback trial node for a given trial index.
 *
 * @param {number} trialIndex - 0-based trial index.
 * @param {number} biasOverride - Per-trial bias scalar (from metadata[i].feedbackBias).
 * @param {object} discParams - Disc geometry: { center: {x, y}, arena_radius, ball_diameter,
 *   pa_exit_angle? }. Optional pa_exit_angle overrides the PV fallback.
 * @param {object} jsPsychInstance - Running jsPsych instance (for lazy data lookups).
 * @returns {object} jsPsych trial definition for FeedbackTrialPlugin in disc mode.
 */
// ─────────────────────────────────────────────────────────────────────────────
// createScenarioFeedbackTrial helper (Phase 9, BNCE-07)
//
// Builds a jsPsych trial definition for FeedbackTrialPlugin's EXISTING rect
// (xy) scoring/render path for scenario-generic (non-Michotte, non-disc) free-
// 2D-endpoint scenarios — Bouncing (Phase 9) is the first consumer. No plugin
// change is needed: Bouncing endpoints are 2D xy, so the rect Euclidean
// scoring + ghost-ball render already apply directly once fed
// feedback_endpoint_x/y, pv_endpoint_x/y, pa_endpoint_x/y in norm/height-unit
// coordinates (the SAME space createFeedbackTrial's rect builder uses).
//
// Reuses the exact PV + bias*(PA-PV) interpolation and eager/lazy closure
// shape as createFeedbackTrial:
//   - catch_x/y are ALWAYS lazy (read from the previous physics_trial row at
//     trial runtime — the click position is never known ahead of time).
//   - PV/PA are EAGER when scenarioParams supplies a numeric pv_endpoint/
//     pa_endpoint (the generator's precomputed rollout, e.g. bounce.js's
//     V.final/G.final), else LAZY (fallback to the previous physics trial's
//     live-captured true_endpoint_x/y — mirrors createFeedbackTrial's
//     trueEndpoints-array eager/lazy split, just keyed off a single
//     scenarioParams object instead of a full per-trial array, matching
//     createDiscFeedbackTrial's discParams convention).
//
// COORDINATE-SPACE NOTE (resolves the open item flagged in 09-03-SUMMARY.md/
// 09-04-PLAN.md's design notes): bounce.js's pv_endpoint/pa_endpoint are raw
// ENGINE [0,1]-space coordinates (simulateBounceTrial's ball.x/ball.y,
// unconverted) — NOT the norm/height-unit [-0.5, 0.5] space every other
// feedback endpoint (catch_x/y, true_endpoint_x/y) is expressed in. This
// builder converts scenarioParams.pv_endpoint/pa_endpoint via the SAME -0.5
// offset physics-trial.js's live loop uses for trueEndpointX/Y
// (`liveEntities[0].x - 0.5`) before handing them to the plugin — the
// lazy/live fallback path (true_endpoint_x/y) is already norm-space and
// needs no conversion.
//
// PA-missing fallback: when scenarioParams has no numeric pa_endpoint, paX/
// paY collapse to pvX/pvY (backward-compatible regression shield, identical
// in spirit to createFeedbackTrial's PA-missing collapse).
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Build a scenario-generic (free-2D-endpoint) feedback trial node for a given
 * trial index. Phase 9's first consumer is Bouncing (bounce.js).
 *
 * @param {number} trialIndex - 0-based trial index.
 * @param {number} biasOverride - Per-trial bias scalar.
 * @param {{pv_endpoint?: {x:number,y:number}, pa_endpoint?: {x:number,y:number}}|null} scenarioParams -
 *   The generator's per-trial row (e.g. one element of bounce.js's
 *   generate() output). pv_endpoint/pa_endpoint are ENGINE [0,1]-space
 *   coordinates (converted to norm space internally). Optional — when
 *   omitted (or missing pv_endpoint), PV falls back to the previous physics
 *   trial's live-captured true_endpoint_x/y.
 * @param {object} jsPsychInstance - Running jsPsych instance (for lazy live-mode lookups).
 * @returns {object} jsPsych trial definition for FeedbackTrialPlugin's rect path.
 */
export function createScenarioFeedbackTrial(trialIndex, biasOverride, scenarioParams, jsPsychInstance) {
  const bias = (typeof biasOverride === 'number' && Number.isFinite(biasOverride))
    ? biasOverride
    : CONFIG.FEEDBACK.default_bias;

  // Engine [0,1] -> norm [-0.5,0.5] conversion (see COORDINATE-SPACE NOTE above).
  const toNorm = (engineCoord) => engineCoord - 0.5;

  // ── Resolve PV endpoint: eager (converted) from scenarioParams.pv_endpoint,
  // else lazy fallback to the previous physics trial's live-captured
  // true_endpoint_x/y (already norm-space) ──────────────────────────────────
  const hasEagerPv =
    !!scenarioParams &&
    !!scenarioParams.pv_endpoint &&
    typeof scenarioParams.pv_endpoint.x === 'number' &&
    typeof scenarioParams.pv_endpoint.y === 'number';
  const pvX = hasEagerPv
    ? toNorm(scenarioParams.pv_endpoint.x)
    : () => {
        const rows = jsPsychInstance.data.get()
          .filter({ trial_part: 'physics_trial', trial_index: trialIndex })
          .last(1).values();
        return rows[0]?.true_endpoint_x ?? 0;
      };
  const pvY = hasEagerPv
    ? toNorm(scenarioParams.pv_endpoint.y)
    : () => {
        const rows = jsPsychInstance.data.get()
          .filter({ trial_part: 'physics_trial', trial_index: trialIndex })
          .last(1).values();
        return rows[0]?.true_endpoint_y ?? 0;
      };

  // ── Resolve PA endpoint: eager (converted) from scenarioParams.pa_endpoint;
  // missing/non-numeric collapses silently to PV (bias effectively 0) ───────
  const hasEagerPa =
    !!scenarioParams &&
    !!scenarioParams.pa_endpoint &&
    typeof scenarioParams.pa_endpoint.x === 'number' &&
    typeof scenarioParams.pa_endpoint.y === 'number';
  const paX = hasEagerPa ? toNorm(scenarioParams.pa_endpoint.x) : pvX;
  const paY = hasEagerPa ? toNorm(scenarioParams.pa_endpoint.y) : pvY;

  // ── Bias-scalar interpolation: bias=0 -> PV, bias=1 -> PA, real-valued
  // unbounded — identical eager/lazy closure shape to createFeedbackTrial ──
  const pvIsLazy = typeof pvX === 'function';
  const paIsLazy = typeof paX === 'function';
  let feedbackX, feedbackY;
  if (pvIsLazy || paIsLazy) {
    feedbackX = () => {
      const px = pvIsLazy ? pvX() : pvX;
      const ax = paIsLazy ? paX() : paX;
      return px + bias * (ax - px);
    };
    feedbackY = () => {
      const py = pvIsLazy ? pvY() : pvY;
      const ay = paIsLazy ? paY() : paY;
      return py + bias * (ay - py);
    };
  } else {
    feedbackX = pvX + bias * (paX - pvX);
    feedbackY = pvY + bias * (paY - pvY);
  }

  // For pv/pa-targeted scoring, the plugin needs concrete values (not
  // closures) for trial.pv_endpoint_x etc. Wrap lazy paths in arrow fns;
  // eager paths pass through.
  const pvForPlugin_x = pvIsLazy ? (() => pvX()) : pvX;
  const pvForPlugin_y = pvIsLazy ? (() => pvY()) : pvY;
  const paForPlugin_x = paIsLazy ? (() => paX()) : paX;
  const paForPlugin_y = paIsLazy ? (() => paY()) : paY;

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
    pv_endpoint_x:       pvForPlugin_x,
    pv_endpoint_y:       pvForPlugin_y,
    pa_endpoint_x:       paForPlugin_x,
    pa_endpoint_y:       paForPlugin_y,
    feedback_bias:       bias,
    canvas_width:  window.innerWidth,
    canvas_height: window.innerHeight,
    data: {
      trial_part:  'feedback',
      trial_index: trialIndex,
    },
  };
}

export function createDiscFeedbackTrial(trialIndex, biasOverride, discParams, jsPsychInstance) {
  const bias = (typeof biasOverride === 'number' && Number.isFinite(biasOverride))
    ? biasOverride
    : CONFIG.FEEDBACK.default_bias;

  // ── Resolve predicted + PV (ground-truth) exit angles lazily from the
  // previous physics trial's jsPsych data ─────────────────────────────────
  // CRITICAL: do NOT filter on `trial_index` — jsPsych overwrites that key
  // with its own global trial counter when writing data, so such a filter
  // silently matches nothing and feedback renders the parameter defaults
  // (ghost stuck at angle 0). The feedback node always directly follows its
  // physics trial, so read the LAST physics_trial row and sanity-check its
  // disc_trial_index (the plugin's un-clobbered per-block key).
  const lastPhysicsRow = () => {
    const rows = jsPsychInstance.data.get()
      .filter({ trial_part: 'physics_trial' })
      .last(1).values();
    const row = rows[0];
    if (!row) {
      console.error(
        `disc feedback trial ${trialIndex}: expected a preceding physics_trial data row, found none`
      );
      return null;
    }
    if (row.disc_trial_index !== trialIndex) {
      console.warn(
        `disc feedback trial ${trialIndex}: last physics_trial row has disc_trial_index=${row.disc_trial_index} (expected ${trialIndex}) — pairing may be off`
      );
    }
    return row;
  };
  const predictedAngle = () => lastPhysicsRow()?.predicted_exit_angle ?? 0;
  const pvAngle = () => lastPhysicsRow()?.ground_truth_exit_angle ?? 0;

  // ── PA exit angle resolution (three-step fallback) ────────────────────────
  //   1. numeric discParams.pa_exit_angle override (tests / explicit callers)
  //   2. the physics row's pa_exit_angle — the egress-0 shadow-sim exit that
  //      disc-trial-generator.js precomputes per trial (the live PA source)
  //   3. PV (bias collapses, identical to pre-manipulation behaviour)
  const paIsProvided = discParams && typeof discParams.pa_exit_angle === 'number';
  const paFromRow = () => {
    const pa = lastPhysicsRow()?.pa_exit_angle;
    return (typeof pa === 'number' && Number.isFinite(pa)) ? pa : null;
  };
  const paAngle = paIsProvided
    ? discParams.pa_exit_angle
    : () => paFromRow() ?? pvAngle();

  // ── Wrap-safe bias interpolation: feedback_exit_angle = angleLerp(pv, pa, bias) ─
  // WRAP TRAP: must use angleLerp (wrap-safe), never `pv + bias*(pa-pv)`.
  const feedbackAngle = () => {
    const pv = pvAngle();
    const pa = paIsProvided ? paAngle : (paFromRow() ?? pv);
    return angleLerp(pv, pa, bias);
  };

  return {
    type: FeedbackTrialPlugin,
    arena_mode: 'disc',
    trial_index: trialIndex,
    predicted_exit_angle: predictedAngle,
    pv_exit_angle:        pvAngle,
    pa_exit_angle:        paAngle,
    feedback_exit_angle:  feedbackAngle,
    feedback_bias:        bias,
    disc_params:          discParams,
    canvas_width:  window.innerWidth,
    canvas_height: window.innerHeight,
    data: {
      trial_part:  'feedback',
      trial_index: trialIndex,
    },
  };
}
