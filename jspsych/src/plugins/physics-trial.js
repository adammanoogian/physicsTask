/**
 * physics-trial.js
 *
 * Custom jsPsych plugin for the Physics Prediction Task.
 *
 * Renders precomputed ball trajectories on a canvas, handles the trial state
 * machine (wait for Ball A click → animate → wait for catch zone click), and
 * records per-frame mouse data in a PsychoPy-compatible format.
 *
 * State machine:
 *   WAITING   – Balls frozen at frame 0. Leaves via CONFIG.TRIAL_START:
 *               'click' = awaiting left-click on the launcher ball
 *               (rect Ball A / disc moving ball); 'auto' = promoted to
 *               ANIMATING on the first frame.
 *   ANIMATING – Advance one frame per rAF. NaN coordinate = occluded (skip draw).
 *               Transition to PREDICTING when frames exhausted.
 *   PREDICTING – Balls hidden. Catch zone visible. Awaiting click inside zone.
 */

import {
  normToPixel,
  pixelToNorm,
  normSizeToPixel,
  hitTestRect,
  hitTestCircle,
} from '../utils/coordinates.js';
import { CONFIG } from '../config.js';
import { Engine, PhysicsEntity, Boundary, EntityManager, KINEMATIC } from '../engine/index.js';
import * as discArena from './disc-arena.js';
import { checkDiscExit, exitAngle } from '../utils/disc-geometry.js';
import { stepDiscFrame } from '../utils/disc-physics.js';
import { wrapAngle } from '../utils/angular.js';
import { getScenario } from '../scenarios/registry.js';

// ─── Trial phases ────────────────────────────────────────────────────────────
// OCCLUDED is disc-mode only (Phase 6) — rect mode never enters this phase.
const PHASE = Object.freeze({
  WAITING: 'WAITING',
  ANIMATING: 'ANIMATING',
  OCCLUDED: 'OCCLUDED',
  PREDICTING: 'PREDICTING',
});

// ─── Catch-zone style ────────────────────────────────────────────────────────
const CATCH_ZONE_FILL   = 'rgba(0, 180, 0, 0.3)';
const CATCH_ZONE_STROKE = 'rgba(0, 150, 0, 1)';
const CATCH_ZONE_LINE   = 2; // px

// ─── Plugin class ─────────────────────────────────────────────────────────────
class PhysicsTrialPlugin {
  static info = {
    name: 'physics-trial',
    parameters: {
      /** 0-based index of this trial in the block (0–80). */
      trial_index: {
        type: jsPsych.ParameterType.INT,
        default: 0,
      },
      /** Which path number to replay (usually === trial_index). */
      path_number: {
        type: jsPsych.ParameterType.INT,
        default: 0,
      },
      /**
       * Precomputed animation path data.
       * Shape: { ax: number[], ay: number[], bx: number[], by: number[] }
       * Each array has CONFIG.NUM_FRAMES (300) entries in PsychoPy height units.
       * NaN values indicate occlusion (ball should not be drawn that frame).
       */
      path_data: {
        type: jsPsych.ParameterType.OBJECT,
        default: { ax: [], ay: [], bx: [], by: [] },
      },
      /** Ball A (red) diameter in height units. */
      cue_size_a: {
        type: jsPsych.ParameterType.FLOAT,
        default: CONFIG.CUE_SIZE_A,
      },
      /** Ball B (blue) diameter in height units. */
      cue_size_b: {
        type: jsPsych.ParameterType.FLOAT,
        default: CONFIG.CUE_SIZE_B,
      },
      /** URL/path to the red ball PNG image. */
      ball_a_image: {
        type: jsPsych.ParameterType.IMAGE,
        default: null,
      },
      /** URL/path to the blue ball PNG image. */
      ball_b_image: {
        type: jsPsych.ParameterType.IMAGE,
        default: null,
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
      /** Physics simulation mode. 'precomputed' replays path_data; 'live' runs Engine.step(). */
      mode: {
        type: jsPsych.ParameterType.STRING,
        default: 'precomputed',
      },
      /** Entity configuration for live mode. Required when mode === 'live'.
       *  Shape: { cubeA: {...PhysicsEntity params}, cubeB: {...}, boundary: {...} }
       */
      entity_config: {
        type: jsPsych.ParameterType.OBJECT,
        default: null,
      },
      /** Array of distractor configs. When non-empty, EntityManager is used instead of
       *  manual entity construction. Each entry is a PhysicsEntity param object.
       */
      distractor_configs: {
        type: jsPsych.ParameterType.OBJECT,
        default: [],
      },
      /** When true, distractors collide with Ball A and Ball B.
       *  Distractors never collide with each other. Passed to EntityManager.
       */
      distractor_collision_enabled: {
        type: jsPsych.ParameterType.BOOL,
        default: false,
      },
      /** Arena mode gate (Phase 6). 'rect' (default) reproduces all existing
       *  validated behaviour byte-for-byte; 'disc' enables the radial arena.
       */
      arena_mode: {
        type: jsPsych.ParameterType.STRING,
        default: 'rect',
      },
      /** Scenario axis (Phase 8). Selects WHICH PHYSICS GENERATOR produced
       *  this trial's entity_config/disc trial (see
       *  jspsych/src/scenarios/registry.js) — orthogonal to arena_mode
       *  (render/response surface). The bare 'michotte' default here is the
       *  SCEN-02 precedented, documented exception: it follows the
       *  arena_mode ('rect'), response_mode ('estimation'), and mode
       *  ('precomputed', deliberately NOT read from CONFIG at declaration
       *  time — see STATE.md decision) plugin-parameter-default precedents.
       *  The default exists only as the per-trial-override fallback;
       *  experiment.js always supplies the real value from CONFIG.SCENARIO /
       *  the registry, never a bare literal.
       */
      scenario: {
        type: jsPsych.ParameterType.STRING,
        default: 'michotte',
      },
      /** Drawn theta vector for this trial's scenario — a flat
       *  { key: value } map whose keys match the scenario's registry
       *  thetaKeys (see scenarios/registry.js). Append-only: endTrial()
       *  emits each entry as a theta_<key> data column so it can never
       *  collide with/replace an existing schema column. null (default)
       *  emits no theta_* columns (michotte's thetaKeys is [] so this stays
       *  inert for the existing rect path).
       */
      scenario_theta: {
        type: jsPsych.ParameterType.OBJECT,
        default: null,
      },
      /** Bouncing (Phase 9) live-loop occlusion window — the frame index at
       *  which the ball is hidden. Generator-supplied verbatim
       *  (jspsych/src/scenarios/bounce.js's occlusion_onset_frame); consumed
       *  ONLY by the scenario-delegate live-step branch below. null (default)
       *  for scenarios that don't use the delegate loop (michotte/disc_launch
       *  ignore this field entirely — their own occlusion mechanisms are
       *  unaffected).
       */
      occlusion_onset_frame: {
        type: jsPsych.ParameterType.INT,
        default: null,
      },
      /** Bouncing (Phase 9) live-loop occlusion window — the frame index at
       *  which the rollout's TRUE FINAL position is captured (generator-
       *  supplied verbatim, bounce.js's end_frame — matches the generator's
       *  pv_endpoint since both run the identical stepBounceFrame sequence).
       *  See occlusion_onset_frame.
       */
      end_frame: {
        type: jsPsych.ParameterType.INT,
        default: null,
      },
      /** Per-trial disc-arena params. Required when arena_mode === 'disc'.
       *  Shape: { center: {x, y}, arena_radius, moving_ball_diameter,
       *  center_ball_diameter, entity_config, relative_angle_alpha,
       *  mass_ratio_k, spawn_index, spawn_jitter }
       */
      disc_params: {
        type: jsPsych.ParameterType.OBJECT,
        default: null,
      },
      /** Response-mode gate (Phase 7). 'estimation' (default) reproduces the
       *  existing continuous rim-click disc path byte-for-byte;
       *  'discrimination' enables the discrete 2AFC reference-tick path
       *  (see CONFIG.STAIRCASE). Never affects rect mode.
       */
      response_mode: {
        type: jsPsych.ParameterType.STRING,
        default: 'estimation',
      },
      /** Absolute reference-tick angle (radians) for this discrimination
       *  trial. Declared FLOAT (not FUNCTION) so a dynamic-parameter function
       *  assigned by experiment.js is evaluated by jsPsych at trial start,
       *  not invoked mid-trial (RESEARCH Pattern 1 caveat).
       */
      reference_angle: {
        type: jsPsych.ParameterType.FLOAT,
        default: null,
      },
      /** Staircase/condition-cell metadata for this discrimination trial
       *  (cell key, offsetDeg, reversalCount, converged, method, seed,
       *  source, pseDeg, jitterDeg). Declared OBJECT (not FUNCTION) for the
       *  same dynamic-parameter reason as reference_angle.
       */
      staircase_meta: {
        type: jsPsych.ParameterType.OBJECT,
        default: null,
      },
      /** 0-based index of the current block (estimation/discrimination
       *  sequencing, CONFIG.DISC.blocks). Rides along on every trial row.
       */
      block_index: {
        type: jsPsych.ParameterType.INT,
        default: 0,
      },
    },
  };

  constructor(jsPsych) {
    this.jsPsych = jsPsych;
  }

  trial(display_element, trial) {
    // ── Canvas setup ────────────────────────────────────────────────────────
    const cw = trial.canvas_width;
    const ch = trial.canvas_height;

    const canvas = document.createElement('canvas');
    canvas.width  = cw;
    canvas.height = ch;
    canvas.style.display = 'block';
    canvas.style.margin  = '0 auto';
    canvas.style.cursor  = 'crosshair';

    display_element.innerHTML = '';
    display_element.appendChild(canvas);

    const ctx = canvas.getContext('2d');

    // ── Load ball images (already preloaded by jsPsych preload plugin) ──────
    const imgA = new Image();
    imgA.src = trial.ball_a_image;
    const imgB = new Image();
    imgB.src = trial.ball_b_image;

    // ── Ball sizes in pixels (diameter → half-size for centering) ───────────
    const sizeAPx  = normSizeToPixel(trial.cue_size_a, ch);
    const sizeBPx  = normSizeToPixel(trial.cue_size_b, ch);
    const halfAPx  = sizeAPx / 2;
    const halfBPx  = sizeBPx / 2;
    const radiusA  = trial.cue_size_a / 2; // height units, for hit-test
    const radiusB  = trial.cue_size_b / 2; // height units, for hit-test

    // ── Catch-zone geometry (height units) ───────────────────────────────────
    const CZ = CONFIG.CATCH_ZONE; // { x, y, w, h }  (center-based)

    // ── Mouse / interaction state ────────────────────────────────────────────
    let mousePixelX  = 0; // latest canvas-relative pixel position
    let mousePixelY  = 0;
    let isLeftDown   = false;
    let leftClickedThisFrame = false;  // consumed once per frame

    // ── Live mode setup ───────────────────────────────────────────────────────
    let liveEntities = null;
    let livePassthroughPairs = null;
    let liveFrameCount = 0;
    const LIVE_MAX_FRAMES = 120; // same as Python default
    // Bouncing (Phase 9) live-loop frame counter — separate from
    // liveFrameCount (Michotte's counter) so the two phase machines never
    // interfere. Stays 0 / unused when the scenario delegate is null.
    let bounceFrameCount = 0;

    // ── Disc-mode setup (Phase 6) ─────────────────────────────────────────────
    // Populated only when trial.arena_mode === 'disc'; left inert (null/false)
    // otherwise so rect-mode control flow never observes them.
    let discParams        = null;  // trial.disc_params (center, arena_radius, ...)
    let discAnimStartTime = null;  // performance.now() when ANIMATING begins
    let discOcclusionTime = null;  // performance.now() when OCCLUDED begins
    let discExitCaptured  = false; // latched true once ground_truth_exit_angle is captured
    let groundTruthExitAngle = null;
    let rimGo             = false; // red (false) -> green (true) go-cue state
    // Event timestamps (performance.now()) for RT/latency metrics.
    let discGoCueTime     = null;  // rim turned green (clicks accepted)
    let discCollisionTime = null;  // one-shot collision resolved
    let discExitTime      = null;  // ground-truth exit captured
    // One-shot collision latch (disc-physics.js): Engine-internal resolution
    // for the movingBall/centerBall pair is disabled via passthroughPairs and
    // the elastic exchange is applied exactly once — prevents the slow-speed
    // re-detection undo that let the moving ball pass through the center ball.
    const discCollisionState = { collided: false };
    let discStepOpts = null; // distractor stepping opts (null when no distractors)
    // Phase 7 discrimination-only: frame counter for the N (post-collision-
    // frames) occlusion trigger. Inert (stays 0, never read) in estimation
    // mode / the default 'time' trigger.
    let framesSinceCollision = 0;
    // Phase 7 discrimination-only: 'cw' | 'ccw' set by the scoped keyboard
    // handler (onDiscKeydown), read by endTrial's discrimination schema.
    // Stays null in estimation/rect modes.
    let responseSide = null;

    // Phase 9 scenario dispatch (BNCE-06/07, replaces the Phase 8-era
    // comment this superseded): resolve this trial's scenario delegate ONCE
    // here. null for michotte/disc_launch (their code paths below are fully
    // untouched); non-null for bounce (Phase 9's first populated registry
    // delegate — see scenarios/registry.js). Every site below nests
    // `if (delegate != null) { ... } else { <existing code, unchanged> }`
    // ONE LEVEL INSIDE the existing rect (arena_mode !== 'disc') branches,
    // never as a parallel top-level branch.
    const delegate = getScenario(trial.scenario).delegate;
    // Phase 10 (PROJ-04/05) generalization: resolve this trial's per-frame
    // stepper from the registry too, once, alongside delegate. Bouncing's
    // stepBounceFrame(entities, theta) ignores the extra (frameIndex,
    // cutoffIndex) args a Projectile-shaped call passes — same call site,
    // byte-identical Bouncing behavior. Only read where delegate != null.
    const stepFrame = getScenario(trial.scenario).stepFrame;

    if (trial.arena_mode === 'disc') {
      if (!trial.disc_params) {
        console.error(
          `disc mode requires disc_params; expected object, got ${trial.disc_params === null ? 'null' : typeof trial.disc_params}`
        );
        this.jsPsych.finishTrial({ error: 'disc mode requires disc_params' });
        return;
      }
      discParams = trial.disc_params;
      liveEntities = discArena.buildDiscEntities(discParams.entity_config);
      // liveEntities[0] = movingBall, liveEntities[1] = centerBall,
      // liveEntities[2..] = distractors (if any); NO boundary, NO mass
      // override (center-ball mass ratio derives from its diameter).
      const centerEngineX = discParams.center.x + 0.5;
      const centerEngineY = discParams.center.y + 0.5;
      if (liveEntities.length > 2) {
        discStepOpts = {
          distractorCollisionEnabled: discParams.distractor_collision_enabled ?? false,
          arenaCenter: { x: centerEngineX, y: centerEngineY },
          arenaRadius: discParams.arena_radius,
        };
      }
    } else if (trial.mode === 'live' && trial.entity_config) {
      if (delegate != null) {
        // Bouncing (Phase 9): build [ball, boundary] via the scenario
        // delegate. Theta mults (restitution_mult/gravity_mult) are already
        // baked into trial.entity_config by the generator (bounce.js's
        // simulateBounceTrial contract) — the delegate only reconstructs
        // live entities, it never applies a multiplier itself.
        liveEntities = delegate.buildBounceEntities(trial.entity_config);
      } else {
        if (trial.distractor_configs && trial.distractor_configs.length > 0) {
          // Multi-object: use EntityManager to build entities and passthrough pairs
          const entityManager = new EntityManager({
            ...trial.entity_config,
            distractors: trial.distractor_configs,
            distractor_collision_enabled: trial.distractor_collision_enabled,
          });
          liveEntities = entityManager.entities;
          livePassthroughPairs = entityManager.passthroughPairs;
        } else {
          // Standard 2-ball: manual construction (backward compatible)
          const cfg = trial.entity_config;
          const cubeA = new PhysicsEntity(cfg.cubeA);
          const cubeB = new PhysicsEntity(cfg.cubeB);
          const boundary = new Boundary(cfg.boundary);
          liveEntities = [cubeA, cubeB, boundary];
        }
        // Apply mass after creation — constructor overwrites mass with
        // density*diameter^2, but the Python runner sets mass to the
        // condition ratio (matching apply_physics_conditions).
        const cfg = trial.entity_config;
        if (cfg.cubeA.mass != null) liveEntities[0].mass = cfg.cubeA.mass;
        if (cfg.cubeB.mass != null) liveEntities[1].mass = cfg.cubeB.mass;
      }
    }

    // ── Trial state ──────────────────────────────────────────────────────────
    let phase          = PHASE.WAITING;
    let triggeredFrame = 0; // animation frame counter (used in ANIMATING)
    const totalFrames  = trial.path_data.ax.length;

    // How this trial leaves WAITING (CONFIG.TRIAL_START): 'click' = launcher
    // ball must be clicked; 'auto' = promoted to ANIMATING on the first frame.
    const startMode = trial.arena_mode === 'disc'
      ? (CONFIG.TRIAL_START?.disc ?? 'auto')
      : (CONFIG.TRIAL_START?.rect ?? 'click');

    // ── Mouse recording arrays (equal-length guaranteed — all pushed together) ──
    const mouseData = {
      x:            [],
      y:            [],
      leftButton:   [],
      midButton:    [],
      rightButton:  [],
      time:         [],
      clicked_name: [],
    };

    // ── Timing ───────────────────────────────────────────────────────────────
    const startTime = performance.now();
    let rafId = null;

    // ── Prediction result ────────────────────────────────────────────────────
    let predictionNormX = null;
    let predictionNormY = null;
    let predictedExitAngle = null; // disc mode only

    // ── True endpoint (Ball B's last known position before occlusion) ─────────
    let trueEndpointX = null;
    let trueEndpointY = null;

    // ────────────────────────────────────────────────────────────────────────
    // Helper: draw the catch-zone rectangle
    // ────────────────────────────────────────────────────────────────────────
    function drawCatchZone() {
      // CZ.x, CZ.y are the centre of the zone in height units.
      // Convert top-left corner to pixels for fillRect/strokeRect.
      const leftNorm = CZ.x - CZ.w / 2;
      const topNorm  = CZ.y + CZ.h / 2; // height units: top = higher y value

      const { px: leftPx, py: topPx } = normToPixel(leftNorm, topNorm, cw, ch);
      const widthPx  = normSizeToPixel(CZ.w, ch);
      const heightPx = normSizeToPixel(CZ.h, ch);

      ctx.fillStyle   = CATCH_ZONE_FILL;
      ctx.strokeStyle = CATCH_ZONE_STROKE;
      ctx.lineWidth   = CATCH_ZONE_LINE;

      ctx.fillRect(leftPx, topPx, widthPx, heightPx);
      ctx.strokeRect(leftPx, topPx, widthPx, heightPx);
    }

    // ────────────────────────────────────────────────────────────────────────
    // Helper: draw a single ball image (skipped if coordinate is NaN/null)
    // ────────────────────────────────────────────────────────────────────────
    function drawBall(img, normX, normY, halfPx, sizePx) {
      if (normX === null || isNaN(normX) || normY === null || isNaN(normY)) {
        return; // occluded — do not draw
      }
      const { px, py } = normToPixel(normX, normY, cw, ch);
      ctx.drawImage(img, px - halfPx, py - halfPx, sizePx, sizePx);
    }

    // ────────────────────────────────────────────────────────────────────────
    // Helper: draw a single distractor ball (grey circle, canvas arc)
    // ────────────────────────────────────────────────────────────────────────
    function drawDistractor(normX, normY, diameterNorm) {
      if (normX === null || isNaN(normX) || normY === null || isNaN(normY)) return;
      const { px, py } = normToPixel(normX, normY, cw, ch);
      const radiusPx = normSizeToPixel(diameterNorm / 2, ch);
      ctx.beginPath();
      ctx.arc(px, py, radiusPx, 0, Math.PI * 2);
      ctx.fillStyle = CONFIG.MULTI_OBJECT.distractor_color;
      ctx.fill();
    }

    // ────────────────────────────────────────────────────────────────────────
    // Helper: full canvas render for one frame
    // ────────────────────────────────────────────────────────────────────────
    function render(axNorm, ayNorm, bxNorm, byNorm, distractorPositions, showBalls) {
      if (trial.arena_mode === 'disc') {
        // axNorm/ayNorm carry the moving ball's current norm position;
        // bxNorm/byNorm carry the center ball's (it moves after being struck
        // — momentum transfer). renderDisc falls back to discParams.center
        // when they are null/NaN. No rectangular catch zone is drawn.
        discArena.renderDisc(ctx, cw, ch, discParams, {
          showBalls,
          rimGo,
          movingNormX: axNorm,
          movingNormY: ayNorm,
          centerNormX: bxNorm,
          centerNormY: byNorm,
          distractors: distractorPositions,
        });
        // Phase 7 discrimination-only: reference tick drawn ONLY from the
        // go-cue (PREDICTING + rimGo) — never during ANIMATING/OCCLUDED —
        // so it can't be eye-tracked against the ball's motion.
        if (trial.response_mode === 'discrimination' && phase === PHASE.PREDICTING && rimGo) {
          discArena.renderReferenceTick(
            ctx, cw, ch, discParams, trial.reference_angle,
            CONFIG.DISC.reference.tick_len, CONFIG.DISC.reference.color
          );
        }
        return;
      }

      if (delegate != null) {
        // Bouncing (Phase 9): no catch zone, no second ball — render via the
        // scenario delegate (black background + the ball, or background only
        // when hidden/occluded).
        delegate.renderBounceFrame(ctx, cw, ch, {
          showBall: showBalls,
          ballNormX: axNorm,
          ballNormY: ayNorm,
          ballDiameter: liveEntities[0].diameter,
          ballImage: imgA,
        });
        return;
      }

      // Black background
      ctx.fillStyle = '#000000';
      ctx.fillRect(0, 0, cw, ch);

      // Catch zone is always visible
      drawCatchZone();

      if (showBalls) {
        drawBall(imgA, axNorm, ayNorm, halfAPx, sizeAPx);
        drawBall(imgB, bxNorm, byNorm, halfBPx, sizeBPx);
        for (const dp of distractorPositions) {
          drawDistractor(dp.x, dp.y, dp.diameter);
        }
      }
    }

    // ────────────────────────────────────────────────────────────────────────
    // Helper: per-frame hit test — which object is under the cursor?
    // Returns 'objA' | 'objB' | 'catch_zone' | null
    // ────────────────────────────────────────────────────────────────────────
    function getClickedName(mNormX, mNormY, axNorm, ayNorm, bxNorm, byNorm, ballsVisible) {
      if (trial.arena_mode === 'disc') {
        // No CATCH_ZONE hit-test in disc mode — the response zone is the rim,
        // only live after the go-cue turns green.
        if (
          rimGo &&
          discArena.isClickInResponseZone(
            mNormX, mNormY, discParams.center.x, discParams.center.y, CONFIG.DISC.min_click_radius,
            discParams.arena_radius, CONFIG.DISC.rim_click_tolerance
          )
        ) {
          return 'rim';
        }
        return null;
      }

      if (delegate != null) {
        // Bouncing (Phase 9): free-2D-click hit-test — a click ANYWHERE
        // inside the arena counts, unlike Michotte's fixed bottom CATCH_ZONE
        // strip below.
        if (delegate.isClickInArena(mNormX, mNormY)) {
          return 'arena_click';
        }
        return null;
      }

      // Balls tested only when visible and non-NaN
      if (ballsVisible) {
        const aValid = axNorm !== null && !isNaN(axNorm) && ayNorm !== null && !isNaN(ayNorm);
        const bValid = bxNorm !== null && !isNaN(bxNorm) && byNorm !== null && !isNaN(byNorm);

        if (aValid && hitTestCircle(mNormX, mNormY, axNorm, ayNorm, radiusA)) {
          return 'objA';
        }
        if (bValid && hitTestCircle(mNormX, mNormY, bxNorm, byNorm, radiusB)) {
          return 'objB';
        }
      }

      if (hitTestRect(mNormX, mNormY, CZ.x, CZ.y, CZ.w, CZ.h)) {
        return 'catch_zone';
      }

      return null;
    }

    // ────────────────────────────────────────────────────────────────────────
    // Trial end — cancel animation, remove listeners, finishTrial
    // ────────────────────────────────────────────────────────────────────────
    function endTrial() {
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }

      canvas.removeEventListener('mousemove',  onMouseMove);
      canvas.removeEventListener('mousedown',  onMouseDown);
      canvas.removeEventListener('mouseup',    onMouseUp);
      canvas.removeEventListener('contextmenu', onContextMenu);
      // Phase 7 discrimination-only (Pitfall 4): only remove when it was
      // actually attached, mirroring the attach-site gate below.
      if (trial.arena_mode === 'disc' && trial.response_mode === 'discrimination') {
        window.removeEventListener('keydown', onDiscKeydown);
      }

      let trialData;
      if (trial.arena_mode === 'disc') {
        // Disc schema (Phase 6). circular_error is NOT computed/emitted here —
        // feedback-trial.js (Plan 05) is its sole owner.
        //
        // Rim-point xy columns (catch_x/y, true_endpoint_x/y) mirror the rect
        // schema so the sports_perception tidy pipeline (build_tidy_trials,
        // true_error_distance, points_true) consumes disc data unchanged.
        const rimX = (angle) =>
          angle === null ? null : discParams.center.x + discParams.arena_radius * Math.cos(angle);
        const rimY = (angle) =>
          angle === null ? null : discParams.center.y + discParams.arena_radius * Math.sin(angle);
        const nowMs = performance.now();
        trialData = {
          'mouse.x':            JSON.stringify(mouseData.x),
          'mouse.y':            JSON.stringify(mouseData.y),
          'mouse.leftButton':   JSON.stringify(mouseData.leftButton),
          'mouse.midButton':    JSON.stringify(mouseData.midButton),
          'mouse.rightButton':  JSON.stringify(mouseData.rightButton),
          'mouse.time':         JSON.stringify(mouseData.time),
          'mouse.clicked_name': JSON.stringify(mouseData.clicked_name),
          trial_index:              trial.trial_index,
          // jsPsych OVERWRITES `trial_index` with its own global trial counter
          // when writing data — disc_trial_index is the reliable per-block key
          // for joining feedback/analysis to this trial. task_trial is the
          // same value under the sports_perception pipeline's join-key name.
          disc_trial_index:         trial.trial_index,
          task_trial:               trial.trial_index,
          // Exit angles are the STRUCK CENTER BALL's rim exit (Michotte
          // launching: the launcher strikes it, it is knocked to the rim).
          predicted_exit_angle:     predictedExitAngle,
          ground_truth_exit_angle:  groundTruthExitAngle,
          pa_exit_angle:            discParams.pa_exit_angle ?? null,
          // Precomputed shadow-sim exit for the displayed run — should agree
          // with the live-captured ground_truth_exit_angle (cross-check column).
          pv_exit_angle_precomputed: discParams.pv_exit_angle ?? null,
          // Participant's rim click / ground-truth exit as xy rim points
          // (norm/height units) — the rect-schema names the analysis expects.
          catch_x:                  predictionNormX,
          catch_y:                  predictionNormY,
          true_endpoint_x:          rimX(groundTruthExitAngle),
          true_endpoint_y:          rimY(groundTruthExitAngle),
          relative_angle_alpha:     discParams.relative_angle_alpha,
          mass_ratio_k:             discParams.mass_ratio_k,
          egress_deg:               discParams.egress_deg ?? 0,
          overlap:                  discParams.overlap ?? 1,
          temporal_frames:          discParams.temporal ?? 0,
          moving_mass:              discParams.moving_mass ?? null,
          speed_factor:             discParams.speed_factor ?? 1,
          will_collide:             discParams.will_collide ?? null,
          num_distractors:          discParams.num_distractors ?? 0,
          distractor_collision_enabled: discParams.distractor_collision_enabled ?? false,
          spawn_index:              discParams.spawn_index,
          spawn_jitter:             discParams.spawn_jitter,
          collision_occurred:       discCollisionState.collided,
          arena_radius:             discParams.arena_radius,
          // Event latencies in ms from trial start; choice_rt is go-cue -> click.
          collision_ms:             discCollisionTime === null ? null : discCollisionTime - startTime,
          exit_capture_ms:          discExitTime === null ? null : discExitTime - startTime,
          go_cue_ms:                discGoCueTime === null ? null : discGoCueTime - startTime,
          choice_rt:                discGoCueTime === null ? null : nowMs - discGoCueTime,
          start_mode:               startMode,
          mode:                     'live',
          arena_mode:               'disc',
        };

        // Phase 7 discrimination-only: EXTEND (never replace) the disc row
        // with the raw choice + RT + correct-vs-PV + staircase meta the
        // adaptive procedure needs. The estimation row object above is
        // constructed identically either way — this is a pure addition, no
        // MLE/DDM/meta-d' fitting happens here (offline analysis owns that).
        if (trial.response_mode === 'discrimination') {
          const meta = trial.staircase_meta;
          // Correct-vs-PV: side of the KNOWN DISPLAYED PV exit relative to
          // the reference marker, via a wrap-safe signed difference
          // (angular.js's wrapAngle idiom) — purely for offline meta-d',
          // no runtime feedback is given.
          const signed =
            groundTruthExitAngle === null || trial.reference_angle === null
              ? null
              : wrapAngle(groundTruthExitAngle - trial.reference_angle);
          const actualSide = signed === null ? null : (signed > 0 ? 'ccw' : 'cw');
          Object.assign(trialData, {
            response_mode:            'discrimination',
            response_side:            responseSide, // 'cw' | 'ccw'
            reference_angle:          trial.reference_angle,
            reference_tick_len:       CONFIG.DISC.reference.tick_len,
            reference_jitter:         meta?.jitterDeg ?? null,
            correct:                  actualSide === null ? null : responseSide === actualSide,
            staircase_id:             meta?.cell ?? null,
            condition_cell:           meta?.cell ?? null,
            staircase_step:           meta?.offsetDeg ?? null,
            reversal_count:           meta?.reversalCount ?? null,
            staircase_converged:      meta?.converged ?? null,
            staircase_method:         meta?.method ?? null,
            staircase_seed:           meta?.seed ?? null,
            staircase_source:         meta?.source ?? null,
            pse_bracket_deg:          meta?.pseDeg ?? null,
            visible_post_collision_frames: discParams.visible_post_collision_frames ?? null,
            occlusion_onset_frame:    framesSinceCollision, // 0 under the 'time' trigger
            block_index:              trial.block_index,
          });
          // No rim click in discrimination mode — predicted_exit_angle (set
          // above from predictedExitAngle, which stays null here) is correct.
        }
      } else {
        trialData = {
          'mouse.x':            JSON.stringify(mouseData.x),
          'mouse.y':            JSON.stringify(mouseData.y),
          'mouse.leftButton':   JSON.stringify(mouseData.leftButton),
          'mouse.midButton':    JSON.stringify(mouseData.midButton),
          'mouse.rightButton':  JSON.stringify(mouseData.rightButton),
          'mouse.time':         JSON.stringify(mouseData.time),
          'mouse.clicked_name': JSON.stringify(mouseData.clicked_name),
          'PhysicsBlock.thisN':      trial.trial_index,
          'PhysicsBlock.thisTrialN': trial.trial_index,
          'path_number':             trial.path_number,
          'catch_x':                 predictionNormX,
          'catch_y':                 predictionNormY,
          'mode':                    trial.mode,
          'start_mode':              startMode,
          'true_endpoint_x':         trueEndpointX,
          'true_endpoint_y':         trueEndpointY,
        };
      }

      // Phase 8 scenario abstraction (SCEN-04): append-only widening applied
      // identically to BOTH rect and disc rows — one shared addition after
      // the if/else, never duplicated inside either branch. scenario_id is
      // always present; theta_<key> columns are added only when
      // scenario_theta carries keys (michotte's neutralTheta is {} so this
      // stays a no-op for existing rect rows — no existing column is
      // removed, reordered, or shadowed).
      Object.assign(trialData, {
        scenario_id: trial.scenario,
        ...Object.fromEntries(
          Object.entries(trial.scenario_theta ?? {}).map(([key, value]) => [`theta_${key}`, value])
        ),
      });

      this.jsPsych.finishTrial(trialData);
    }

    // Bind endTrial so `this` resolves to the plugin instance inside the closure
    endTrial = endTrial.bind(this);

    // ────────────────────────────────────────────────────────────────────────
    // Event listeners (track raw mouse state; recording happens in rAF only)
    // ────────────────────────────────────────────────────────────────────────
    function onMouseMove(e) {
      const rect = canvas.getBoundingClientRect();
      mousePixelX = e.clientX - rect.left;
      mousePixelY = e.clientY - rect.top;
    }

    function onMouseDown(e) {
      if (e.button === 0) {
        isLeftDown = true;
        leftClickedThisFrame = true;
      }
    }

    function onMouseUp(e) {
      if (e.button === 0) {
        isLeftDown = false;
      }
    }

    function onContextMenu(e) {
      e.preventDefault(); // suppress right-click menu on canvas
    }

    // Phase 7 discrimination-only (Pitfall 4 — strict scoping): only ever
    // attached when arena_mode==='disc' && response_mode==='discrimination'
    // (attach site below); estimation/rect keep mouse-only input untouched.
    function onDiscKeydown(e) {
      if (!(phase === PHASE.PREDICTING && rimGo)) return; // go-cue must be open
      const keys = CONFIG.STAIRCASE.response_keys;
      let side = null;
      if (e.key === keys.cw || e.code === keys.cw) {
        side = 'cw';
      } else if (e.key === keys.ccw || e.code === keys.ccw) {
        side = 'ccw';
      }
      if (side === null) return; // not a mapped response key
      responseSide = side;
      endTrial(); // choice_rt = now - discGoCueTime, reused verbatim
    }

    canvas.addEventListener('mousemove',   onMouseMove);
    canvas.addEventListener('mousedown',   onMouseDown);
    canvas.addEventListener('mouseup',     onMouseUp);
    canvas.addEventListener('contextmenu', onContextMenu);

    if (trial.arena_mode === 'disc' && trial.response_mode === 'discrimination') {
      window.addEventListener('keydown', onDiscKeydown);
    }

    // ────────────────────────────────────────────────────────────────────────
    // rAF animation loop — all mouse recording happens here
    // ────────────────────────────────────────────────────────────────────────
    function animationLoop() {
      // ── Determine current ball positions and visibility ─────────────────
      let axNorm, ayNorm, bxNorm, byNorm;
      let ballsVisible = true;
      let distractorPositions = [];

      if (trial.arena_mode === 'disc') {
        // ── Disc mode: inward-collide-exit, OCCLUDED go-cue gate ────────────
        // liveEntities[0] = movingBall (tracked for exit capture),
        // liveEntities[1] = centerBall (rendered live — it is knocked away by
        // the collision's momentum transfer).
        bxNorm = liveEntities[1].x - 0.5;
        byNorm = liveEntities[1].y - 0.5;

        const centerEngineX = discParams.center.x + 0.5;
        const centerEngineY = discParams.center.y + 0.5;

        // Distractor positions (entities 2..N) — hidden with the task balls
        // during occlusion (render's showBalls gate skips them).
        for (let d = 2; d < liveEntities.length; d++) {
          distractorPositions.push({
            x: liveEntities[d].x - 0.5,
            y: liveEntities[d].y - 0.5,
            diameter: liveEntities[d].diameter,
          });
        }

        if (phase === PHASE.WAITING) {
          // Frozen spawn frame — moving ball shown at its rim spawn position.
          // Leaves WAITING via the shared start gate below (auto-start on the
          // first frame, or click-to-launch on the moving ball).
          axNorm = liveEntities[0].x - 0.5;
          ayNorm = liveEntities[0].y - 0.5;
        } else if (phase === PHASE.ANIMATING || phase === PHASE.OCCLUDED) {
          // Step every frame regardless of occlusion, so the exit can still
          // be captured while the balls are hidden. stepDiscFrame (not raw
          // Engine.step) applies the one-shot collision resolution.
          const collidedBeforeStep = discCollisionState.collided;
          stepDiscFrame(liveEntities, discCollisionState, discStepOpts);
          if (!collidedBeforeStep && discCollisionState.collided) {
            discCollisionTime = performance.now();
          }
          // Phase 7 discrimination-only: count frames after the collision
          // latches, for the N (post_collision_frames) occlusion trigger.
          // Stays 0 / never read under the default 'time' trigger.
          if (
            trial.response_mode === 'discrimination' &&
            CONFIG.DISC.occlusion_trigger === 'post_collision_frames' &&
            discCollisionState.collided
          ) {
            framesSinceCollision++;
          }
          axNorm = liveEntities[0].x - 0.5;
          ayNorm = liveEntities[0].y - 0.5;
          bxNorm = liveEntities[1].x - 0.5;
          byNorm = liveEntities[1].y - 0.5;

          // Michotte launching semantics: the trial's endpoint is the STRUCK
          // CENTER BALL's rim exit (liveEntities[1]), not the launcher's.
          // The center ball spawns AT the arena centre, so no spawn guard is
          // needed — its exit test is only meaningful once it has been
          // struck (collision latch).
          if (
            !discExitCaptured && discCollisionState.collided &&
            checkDiscExit(liveEntities[1].x, liveEntities[1].y, liveEntities[1].radius, centerEngineX, centerEngineY, discParams.arena_radius)
          ) {
            groundTruthExitAngle = exitAngle(liveEntities[1].x, liveEntities[1].y, centerEngineX, centerEngineY);
            discExitCaptured = true;
            discExitTime = performance.now();
          }

          // Phase 7 discrimination-only occlusion trigger: N frames after
          // collision, INSTEAD of the wall-clock occlusion_ms check (Pitfall
          // 1 — must not write N into occlusion_ms). The 'time' trigger
          // (default, also used by estimation mode) is the unchanged ELSE.
          if (
            trial.response_mode === 'discrimination' &&
            CONFIG.DISC.occlusion_trigger === 'post_collision_frames'
          ) {
            if (
              phase === PHASE.ANIMATING &&
              framesSinceCollision >=
                (trial.disc_params.visible_post_collision_frames ??
                  CONFIG.DISC.visible_post_collision_frames_levels[0])
            ) {
              phase = PHASE.OCCLUDED;
              discOcclusionTime = performance.now();
            }
          } else if (phase === PHASE.ANIMATING && (performance.now() - discAnimStartTime) >= CONFIG.DISC.occlusion_ms) {
            phase = PHASE.OCCLUDED;
            discOcclusionTime = performance.now();
          }

          if (phase === PHASE.OCCLUDED) {
            ballsVisible = false;
            axNorm = ayNorm = NaN;
            // SAFETY NET: if the struck ball never reaches the rim (possible
            // with explicit alpha_levels_deg grazing hits — collision_only's
            // sim-budget acceptance can't protect designed levels), fall back
            // to the precomputed shadow-sim PV exit instead of hanging the
            // go-cue forever.
            if (!discExitCaptured) {
              const budgetMs =
                CONFIG.DISC.occlusion_ms +
                ((CONFIG.DISC.max_exit_frames ?? 600) / 60) * 1000 + 2000;
              if ((performance.now() - discAnimStartTime) >= budgetMs) {
                console.warn(
                  `disc trial ${trial.trial_index}: struck-ball exit not captured within ` +
                  `${Math.round(budgetMs)}ms — falling back to precomputed pv_exit_angle ` +
                  `(${discParams.pv_exit_angle})`
                );
                groundTruthExitAngle = discParams.pv_exit_angle ?? null;
                discExitCaptured = true;
                discExitTime = performance.now();
              }
            }
            // Go-cue: only fires once the true exit is known AND the
            // configured delay has elapsed since occlusion began.
            if (discExitCaptured && (performance.now() - discOcclusionTime) >= CONFIG.DISC.go_cue_delay_ms) {
              rimGo = true;
              discGoCueTime = performance.now();
              phase = PHASE.PREDICTING;
            }
          }
        } else {
          // PREDICTING — balls hidden, rim green, awaiting a rim click.
          ballsVisible = false;
          axNorm = ayNorm = NaN;
        }
      } else if (trial.mode === 'live' && liveEntities) {
        if (delegate != null) {
          // ── Bouncing (Phase 9) live-step: ANIMATING → OCCLUDED →
          // PREDICTING (mirrors disc mode's three-phase pattern, not rect
          // Michotte's single-phase stop). Phases are driven from the
          // generator-supplied frame-index fields (trial.occlusion_onset_frame /
          // trial.end_frame) — NEVER a live "am I occluded" flag (registry
          // occlusion convention) — consumed verbatim, never recomputed here.
          if (phase === PHASE.WAITING) {
            // Frozen spawn frame — ball shown at its initial position.
            axNorm = liveEntities[0].x - 0.5;
            ayNorm = liveEntities[0].y - 0.5;
          } else if (phase === PHASE.ANIMATING || phase === PHASE.OCCLUDED) {
            // Step every frame regardless of occlusion — physics keeps
            // stepping INVISIBLY through end_frame, exactly like disc mode's
            // OCCLUDED phase.
            stepFrame(liveEntities, trial.scenario_theta ?? {}, bounceFrameCount + 1, trial.occlusion_onset_frame);
            bounceFrameCount++;
            axNorm = liveEntities[0].x - 0.5;
            ayNorm = liveEntities[0].y - 0.5;

            if (phase === PHASE.ANIMATING && bounceFrameCount >= trial.occlusion_onset_frame) {
              phase = PHASE.OCCLUDED;
            }

            if (phase === PHASE.OCCLUDED) {
              ballsVisible = false;
              axNorm = ayNorm = NaN;
              if (bounceFrameCount >= trial.end_frame) {
                // Capture the rollout's TRUE FINAL position AT end_frame
                // (matches the generator's pv_endpoint, since both run the
                // identical stepBounceFrame sequence) — never at occlusion
                // onset.
                trueEndpointX = liveEntities[0].x - 0.5;
                trueEndpointY = liveEntities[0].y - 0.5;
                phase = PHASE.PREDICTING;
              }
            } else if (bounceFrameCount >= LIVE_MAX_FRAMES) {
              // Outer safety cap only — trial.end_frame is the authoritative
              // window; this guards against a malformed/missing end_frame
              // rather than ever firing in normal operation.
              trueEndpointX = liveEntities[0].x - 0.5;
              trueEndpointY = liveEntities[0].y - 0.5;
              phase = PHASE.PREDICTING;
              ballsVisible = false;
              axNorm = ayNorm = NaN;
            }
          } else {
            // PREDICTING — ball hidden, awaiting the free-2D click.
            ballsVisible = false;
            axNorm = ayNorm = NaN;
          }
        } else {
          // ── Live mode: positions computed by JS engine each frame ────────────
          // Coordinate transform: Engine runs in [0,1] space → display [-0.5, 0.5]
          if (phase === PHASE.WAITING) {
            // Show initial positions without stepping (entities not yet moved)
            axNorm = liveEntities[0].x - 0.5;
            ayNorm = liveEntities[0].y - 0.5;
            bxNorm = liveEntities[1].x - 0.5;
            byNorm = liveEntities[1].y - 0.5;
            // Show distractors at initial positions while waiting
            if (liveEntities.length > 3) {
              for (let d = 2; d < liveEntities.length - 1; d++) {
                distractorPositions.push({
                  x: liveEntities[d].x - 0.5,
                  y: liveEntities[d].y - 0.5,
                  diameter: liveEntities[d].diameter,
                });
              }
            }
          } else if (phase === PHASE.ANIMATING) {
            if (liveFrameCount < LIVE_MAX_FRAMES) {
              Engine.step(liveEntities, 0, livePassthroughPairs);
              liveFrameCount++;
              axNorm = liveEntities[0].x - 0.5;
              ayNorm = liveEntities[0].y - 0.5;
              bxNorm = liveEntities[1].x - 0.5;
              byNorm = liveEntities[1].y - 0.5;
              // Compute distractor positions (entities 2..N-2, boundary is last)
              if (liveEntities.length > 3) {
                for (let d = 2; d < liveEntities.length - 1; d++) {
                  distractorPositions.push({
                    x: liveEntities[d].x - 0.5,
                    y: liveEntities[d].y - 0.5,
                    diameter: liveEntities[d].diameter,
                  });
                }
              }
              // Transition to PREDICTING if catch collision occurred
              if (liveEntities[0].collision_flag === 'catch' ||
                  liveEntities[1].collision_flag === 'catch' ||
                  liveFrameCount >= LIVE_MAX_FRAMES) {
                // Capture Ball B's last known position before balls are hidden
                trueEndpointX = liveEntities[1].x - 0.5;
                trueEndpointY = liveEntities[1].y - 0.5;
                phase = PHASE.PREDICTING;
                ballsVisible = false;
                axNorm = ayNorm = bxNorm = byNorm = NaN;
                distractorPositions = []; // clear — distractors occlude with balls
              }
            } else {
              phase = PHASE.PREDICTING;
              ballsVisible = false;
              axNorm = ayNorm = bxNorm = byNorm = NaN;
            }
          } else {
            // PREDICTING — balls hidden
            ballsVisible = false;
            axNorm = ayNorm = bxNorm = byNorm = NaN;
          }
        }
      } else {
        // ── Precomputed mode: read positions from path_data arrays ────────────
        if (phase === PHASE.WAITING) {
          // Frame 0 positions — frozen until Ball A clicked
          axNorm = trial.path_data.ax[0];
          ayNorm = trial.path_data.ay[0];
          bxNorm = trial.path_data.bx[0];
          byNorm = trial.path_data.by[0];
        } else if (phase === PHASE.ANIMATING) {
          if (triggeredFrame < totalFrames) {
            axNorm = trial.path_data.ax[triggeredFrame];
            ayNorm = trial.path_data.ay[triggeredFrame];
            bxNorm = trial.path_data.bx[triggeredFrame];
            byNorm = trial.path_data.by[triggeredFrame];
            triggeredFrame++;
          } else {
            // Frames exhausted → transition to PREDICTING
            // Capture Ball B's true endpoint from last non-NaN path value
            if (trial.mode !== 'live') {
              for (let f = trial.path_data.bx.length - 1; f >= 0; f--) {
                if (trial.path_data.bx[f] !== null && !isNaN(trial.path_data.bx[f])) {
                  trueEndpointX = trial.path_data.bx[f];
                  trueEndpointY = trial.path_data.by[f];
                  break;
                }
              }
            }
            phase = PHASE.PREDICTING;
            ballsVisible = false;
            axNorm = ayNorm = bxNorm = byNorm = NaN;
          }
        } else {
          // PREDICTING — balls hidden
          ballsVisible = false;
          axNorm = ayNorm = bxNorm = byNorm = NaN;
        }
      }

      // ── Render this frame ────────────────────────────────────────────────
      render(axNorm, ayNorm, bxNorm, byNorm, distractorPositions, ballsVisible);

      // ── Convert mouse pixel position to normalized height units ──────────
      const { normX: mNormX, normY: mNormY } = pixelToNorm(mousePixelX, mousePixelY, cw, ch);

      // ── Hit test — which object is under cursor this frame? ──────────────
      const clickedName = getClickedName(mNormX, mNormY, axNorm, ayNorm, bxNorm, byNorm, ballsVisible);

      // ── Record mouse state (CRITICAL: all 7 arrays pushed together here) ─
      mouseData.x.push(mNormX);
      mouseData.y.push(mNormY);
      mouseData.leftButton.push(isLeftDown ? 1 : 0);
      mouseData.midButton.push(0);
      mouseData.rightButton.push(0);
      mouseData.time.push((performance.now() - startTime) / 1000);
      mouseData.clicked_name.push(clickedName);

      // ── State-machine transitions ────────────────────────────────────────

      // WAITING → ANIMATING: auto-start, or left click on the launcher ball
      // (rect Ball A / disc moving ball), per CONFIG.TRIAL_START.
      if (phase === PHASE.WAITING) {
        let launch = startMode === 'auto';
        if (!launch && leftClickedThisFrame) {
          const aValid = axNorm !== null && !isNaN(axNorm) && ayNorm !== null && !isNaN(ayNorm);
          // Disc trials carry no cue_size_a — hit-test the live launcher entity.
          // Bouncing (delegate != null) likewise carries no cue_size_a — its
          // ball's own diameter/radius (liveEntities[0].radius) is the
          // correct launcher hit-test size, mirroring disc mode.
          const launcherRadius = (trial.arena_mode === 'disc' || delegate != null)
            ? liveEntities[0].radius
            : radiusA;
          launch = aValid && hitTestCircle(mNormX, mNormY, axNorm, ayNorm, launcherRadius);
        }
        if (launch) {
          // Disc occlusion/go-cue timers count from motion onset, so a
          // click-started disc trial delays occlusion until the click.
          if (trial.arena_mode === 'disc') discAnimStartTime = performance.now();
          phase = PHASE.ANIMATING;
        }
      }

      if (trial.arena_mode === 'disc') {
        // Rim click ONLY accepted after the green go-cue (PREDICTING + rimGo),
        // and ONLY in estimation mode. Discrimination trials end EXCLUSIVELY
        // via the keyboard 2AFC (onDiscKeydown) -- this pre-existing
        // rim-click path is not response_mode-gated by construction (Plan 05
        // left it untouched), so without this gate a stray mouse click in the
        // response zone during a discrimination trial would end the trial via
        // the estimation click path (setting predicted_exit_angle, not
        // response_side) -- a malformed discrimination row (07-05 carryover
        // fix, folded into 07-06). Rect's ANIMATING-or-PREDICTING catch-zone
        // acceptance never applies here.
        if (
          trial.response_mode !== 'discrimination' &&
          phase === PHASE.PREDICTING && rimGo && leftClickedThisFrame
        ) {
          if (discArena.isClickInResponseZone(mNormX, mNormY, discParams.center.x, discParams.center.y, CONFIG.DISC.min_click_radius, discParams.arena_radius, CONFIG.DISC.rim_click_tolerance)) {
            predictedExitAngle = discArena.clickToExitAngle(mNormX, mNormY, discParams.center.x, discParams.center.y);
            predictionNormX = mNormX;
            predictionNormY = mNormY;
            leftClickedThisFrame = false;
            endTrial();
            return; // stop the loop
          }
        }
      } else {
        if (delegate != null) {
          // Bouncing (Phase 9): free-2D-click anywhere inside the arena ends
          // the trial — catch_x/catch_y are the click's own norm coords, no
          // CATCH_ZONE hit-test.
          if ((phase === PHASE.ANIMATING || phase === PHASE.PREDICTING) && leftClickedThisFrame) {
            if (delegate.isClickInArena(mNormX, mNormY)) {
              predictionNormX = mNormX;
              predictionNormY = mNormY;
              leftClickedThisFrame = false;
              endTrial();
              return; // stop the loop
            }
          }
        } else {
          // ANIMATING or PREDICTING: left click inside catch zone ends the trial.
          // The catch zone is active as soon as the animation starts (Ball A clicked),
          // so participants can respond at any time during or after the animation.
          if ((phase === PHASE.ANIMATING || phase === PHASE.PREDICTING) && leftClickedThisFrame) {
            if (hitTestRect(mNormX, mNormY, CZ.x, CZ.y, CZ.w, CZ.h)) {
              predictionNormX = mNormX;
              predictionNormY = mNormY;
              // Consume the click before ending so we don't double-fire
              leftClickedThisFrame = false;
              endTrial();
              return; // stop the loop
            }
          }
        }
      }

      // Reset per-frame click flag
      leftClickedThisFrame = false;

      // Schedule next frame
      rafId = requestAnimationFrame(animationLoop);
    }

    // ── Kick off the loop ────────────────────────────────────────────────────
    rafId = requestAnimationFrame(animationLoop);
  }
}

export default PhysicsTrialPlugin;

// ─────────────────────────────────────────────────────────────────────────────
// Confidence slider helper
//
// Creates a jsPsych html-slider-response trial to be placed immediately after
// each physics trial in the experiment timeline (Plan 05 wires this together).
//
// jsPsychHtmlSliderResponse is expected to be available as a global (loaded via
// <script> tag in index.html) or imported by the caller from node_modules.
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Build a confidence-slider trial node for a given trial index.
 *
 * @param {number} trialIndex - 0-based trial index (stored in data for pairing)
 * @param {number} [blockIndex=0] - 0-based block index (Phase 7 CONFIG.DISC.blocks
 *   sequencing). Rides along in `data` (mirrors the existing `is_example`
 *   merge pattern) so a (block_index, task_trial) join key disambiguates
 *   repeated task_trial values across blocks (Pitfall 2). Defaults to 0 so
 *   the rect call site (createConfidenceSlider(i)) is unaffected.
 * @returns {object} jsPsych trial definition object
 */
export function createConfidenceSlider(trialIndex, blockIndex = 0) {
  // Resolve the ball color names for the arena mode actually running, so the
  // question always matches the rendered stimuli (rect: red hits blue; disc:
  // the moving ball strikes the center ball).
  const [moverName, struckName] = CONFIG.ARENA_MODE === 'disc'
    ? [CONFIG.DISC.moving_ball_color_name, CONFIG.DISC.center_ball_color_name]
    : [CONFIG.BALL_A_COLOR_NAME, CONFIG.BALL_B_COLOR_NAME];
  const prompt = CONFIG.CONFIDENCE_SLIDER.prompt_template
    .replace('{mover}', moverName)
    .replace('{struck}', struckName);
  return {
    // jsPsychHtmlSliderResponse is a global loaded via <script> tag in index.html
    type: jsPsychHtmlSliderResponse,
    stimulus: `<p>${prompt}</p>`,
    labels: CONFIG.CONFIDENCE_SLIDER.labels,
    min:          CONFIG.CONFIDENCE_SLIDER.min,
    max:          CONFIG.CONFIDENCE_SLIDER.max,
    slider_start: CONFIG.CONFIDENCE_SLIDER.start,
    step:         CONFIG.CONFIDENCE_SLIDER.step,
    require_movement:     true,
    response_ends_trial:  true,
    data: {
      trial_part:  'post_trial',
      trial_index: trialIndex,
      // sports_perception pipeline join key (its tidy build joins slider rows
      // to physics rows on task_trial). block_index disambiguates repeated
      // task_trial values once multiple blocks exist (Pitfall 2) -- the join
      // key becomes (block_index, task_trial).
      task_trial:  trialIndex,
      block_index: blockIndex,
    },
    on_finish(data) {
      // Rescale 0-1000 → 1-5 for PsychoPy compatibility, and ms → seconds
      data['slider.response'] = 1 + (data.response / 1000) * 4;
      data['slider.rt']       = data.rt / 1000;
    },
  };
}
