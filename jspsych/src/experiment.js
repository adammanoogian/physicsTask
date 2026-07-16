/**
 * experiment.js
 *
 * Main experiment timeline for the Physics Prediction Task.
 *
 * Connects all components built in Plans 01-04:
 *   - config.js          — experiment constants (trial count, cue reminders, etc.)
 *   - csv-loader.js      — loads precomputed ball paths and trial metadata
 *   - physics-trial.js   — custom jsPsych canvas plugin + confidence slider helper
 *   - feedback-trial.js  — post-trial accuracy feedback with ghost ball + score overlay
 *   - score-tracker.js   — persistent score overlay on document.body
 *   - survey-trials.js   — loads and wraps all 7 SurveyJS JSON files
 *
 * No-bundler project: all jsPsych globals (initJsPsych, jsPsychPreload, etc.)
 * are loaded via <script> tags in index.html before this module runs.
 *
 * Timeline order (matches PsychoPy experiment):
 *   preload
 *   → fullscreen (enter)
 *   → PIS → consent → demographics → PDI → SPQ-BRU → CAPE  (6 pre-task surveys)
 *   → instruction loop (up to CONFIG.MAX_INSTRUCTION_ATTEMPTS retries)
 *       [instructions screen → example trial → confidence slider → [feedback] → continue/retry prompt]
 *   → 81 physics trials, each preceded by an optional cue reminder
 *       [optional cue reminder → physics trial → [feedback] → confidence slider]
 *   → [score summary screen]
 *   → debrief survey
 *   → fullscreen (exit)
 *
 * Data saving:
 *   - on_finish: downloads data as CSV (local testing)
 *   - Prolific redirect triggered if PROLIFIC_PID URL parameter is present
 */

import { CONFIG } from './config.js';
import { loadAllTrialData, loadFullPaths, extractTrueEndpoints } from './utils/csv-loader.js';
import PhysicsTrialPlugin, { createConfidenceSlider } from './plugins/physics-trial.js';
import FeedbackTrialPlugin, { createFeedbackTrial, createDiscFeedbackTrial, createScenarioFeedbackTrial } from './plugins/feedback-trial.js';
import { initScoreOverlay, hideScore, showScore, getTotal, getTrialCount } from './utils/score-tracker.js';
import { sampleFeedbackBias, sampleBiasLevels, makeSeededRng } from './utils/bias-sampler.js';
import { generateDistractors } from './utils/distractor-generator.js';
import { buildEntityConfig } from './utils/initial-conditions.js';
import { generateDiscTrials } from './utils/disc-trial-generator.js';
import { degToSizeNorm, diagonalInchesToWidthMm } from './utils/dva.js';
import { makeStaircaseBank } from './utils/staircase-bank.js';
import { getScenario, getScenarioIdForArena, SCENARIO_IDS } from './scenarios/registry.js';
// Surveys temporarily disabled for testing — uncomment when ready
// import { initSurveyTrials } from './surveys/survey-trials.js';

// ─── jsPsych initialisation ───────────────────────────────────────────────────
//
// initJsPsych is a global set by node_modules/jspsych/dist/index.browser.js
// (loaded via <script> tag in index.html before this module).
//
const jsPsych = initJsPsych({
  on_finish() {
    // ── Download CSV for local testing ──────────────────────────────────────
    const csvData = jsPsych.data.get().csv();
    const blob    = new Blob([csvData], { type: 'text/csv' });
    const url     = URL.createObjectURL(blob);
    const a       = document.createElement('a');
    a.href        = url;
    a.download    = `participant_${Date.now()}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);

    // ── Prolific redirect (if applicable) ────────────────────────────────────
    const prolificId = jsPsych.data.getURLVariable('PROLIFIC_PID');
    if (prolificId) {
      // Replace COMPLETION_CODE with your actual Prolific completion code.
      window.location = 'https://app.prolific.co/submissions/complete?cc=COMPLETION_CODE';
    }
  },
});

// Expose the running instance for headless test drivers (window.jsPsych is
// the library namespace, so a distinct name is required).
window.__jsPsychInstance = jsPsych;

// ─── Capture URL parameters (Prolific / SONA) ────────────────────────────────
jsPsych.data.addProperties({
  PROLIFIC_PID: jsPsych.data.getURLVariable('PROLIFIC_PID'),
  STUDY_ID:     jsPsych.data.getURLVariable('STUDY_ID'),
  SESSION_ID:   jsPsych.data.getURLVariable('SESSION_ID'),
  sona_id:      jsPsych.data.getURLVariable('sona_id'),
});

// ─── Timeline builder (async — CSV and survey loading are async) ──────────────
async function buildTimeline() {
  // Load precomputed path data and trial metadata.
  // Surveys temporarily disabled for testing.
  const { paths, metadata } = await loadAllTrialData(
    CONFIG.PATHS_CSV_URL, CONFIG.METADATA_CSV_URL
  );
  // const { preTaskSurveys, debriefTrial } = await initSurveyTrials();

  // ── Load full_paths.csv for precomputed PV endpoints (feedback mode only) ─
  // Falls back to null if CSV is absent — feedback-trial reads true_endpoint_x/y
  // from physics-trial.js jsPsych data at runtime in that case.
  let trueEndpoints = null;
  let paEndpoints   = null;
  if (CONFIG.FEEDBACK.enabled) {
    try {
      const fullPaths = await loadFullPaths(CONFIG.FULL_PATHS_CSV_URL);
      trueEndpoints = extractTrueEndpoints(fullPaths, CONFIG.NUM_TRIALS);
    } catch (err) {
      console.warn(
        'Feedback: Could not load full_paths.csv — true endpoints will be read from trial data ' +
        '(live mode or fallback).',
        err.message
      );
      // trueEndpoints remains null; createFeedbackTrial falls back to reading from previous trial data
    }

    // ── Phase 5: load full_paths_aligned.csv for PA endpoints. ───────────────
    // When missing, paEndpoints stays null and createFeedbackTrial collapses
    // bias formula to PV (paX = pvX) — backwards-compatible.
    try {
      const fullPathsPa = await loadFullPaths(CONFIG.FULL_PATHS_ALIGNED_CSV_URL);
      paEndpoints = extractTrueEndpoints(fullPathsPa, CONFIG.NUM_TRIALS);

      // Sanity-check alignment between PV and PA arrays.
      if (trueEndpoints && paEndpoints && paEndpoints.length !== trueEndpoints.length) {
        console.warn(
          `Feedback: PA endpoint count (${paEndpoints.length}) does not match ` +
          `PV endpoint count (${trueEndpoints.length}) — bias values for ` +
          `out-of-range trials will collapse to PV.`
        );
      }
    } catch (err) {
      console.warn(
        'Feedback: Could not load full_paths_aligned.csv — bias formula will collapse to PV ' +
        '(bias=0 effective behaviour, identical to Phase 3).',
        err.message
      );
    }
  }

  // ── Initialise score overlay (hidden at first — shown when main trials start) ─
  if (CONFIG.FEEDBACK.enabled && CONFIG.FEEDBACK.show_score) {
    initScoreOverlay(false); // create hidden — will show when trials start
  }

  // ── Per-trial feedback-bias assignment (shared by both arena branches) ──
  // Source priority: bias_levels (designed shuffled cycles) > bias_randomize
  // (stratified draws) > null (call sites fall back to per-trial metadata /
  // default_bias). All draws come from ONE seeded rng: a numeric
  // CONFIG.FEEDBACK.bias_seed gives every participant the identical
  // sequence; null draws a fresh per-participant seed. Either way the seed
  // and source are stamped on every data row (feedback_bias_seed /
  // feedback_bias_source) and each feedback trial logs its resolved
  // feedback_bias — the ground-truth assignment is always recoverable.
  function resolveRuntimeBias(nTrials) {
    if (!CONFIG.FEEDBACK.enabled || nTrials <= 0) return null;
    const levels = CONFIG.FEEDBACK.bias_levels;
    const useLevels = Array.isArray(levels) && levels.length > 0;
    if (!useLevels && !CONFIG.FEEDBACK.bias_randomize) return null;
    if (useLevels && CONFIG.FEEDBACK.bias_randomize) {
      console.warn(
        'CONFIG.FEEDBACK: bias_levels and bias_randomize are both set — bias_levels takes precedence.'
      );
    }
    const seed = (typeof CONFIG.FEEDBACK.bias_seed === 'number')
      ? CONFIG.FEEDBACK.bias_seed
      : Math.floor(Math.random() * 4294967296);
    const rng = makeSeededRng(seed);
    const values = useLevels
      ? sampleBiasLevels(nTrials, levels, rng)
      : sampleFeedbackBias(nTrials, CONFIG.FEEDBACK.bias_range, rng);
    jsPsych.data.addProperties({
      feedback_bias_seed: seed,
      feedback_bias_source: useLevels ? 'levels' : 'stratified',
    });
    return values;
  }

  const timeline = [];

  // ── Preload ball images ──────────────────────────────────────────────────
  timeline.push({
    type: jsPsychPreload,
    images: ['assets/ball_red.png', 'assets/ball_blue.png'],
    data: { trial_part: 'preload' },
  });

  // ── Enter fullscreen ─────────────────────────────────────────────────────
  timeline.push({
    type: jsPsychFullscreen,
    fullscreen_mode: true,
    message: '<p>The experiment will now switch to fullscreen mode.</p><p>Press the button below to continue.</p>',
    data: { trial_part: 'fullscreen_enter' },
  });

  // ── Pre-task surveys (PIS, consent, demographics, PDI, SPQ-BRU, CAPE) ───
  // Temporarily disabled for testing:
  // timeline.push(...preTaskSurveys);

  // ── Instruction loop with retry ──────────────────────────────────────────
  //
  // Participants see instructions, an example trial, a practice confidence
  // slider, then a continue/retry prompt.
  //
  // loop_function: returns true (repeat) if last response was 'r' and
  // instructionAttempts < MAX_INSTRUCTION_ATTEMPTS; returns false (exit) if
  // last response was 'g' or ' '.

  let instructionAttempts = 0;

  const instructionBlock = {
    timeline: [
      // ── Instruction screen ─────────────────────────────────────────────
      {
        type: jsPsychHtmlKeyboardResponse,
        stimulus: `
          <div style="max-width:800px; margin:0 auto; text-align:left; padding:20px;">
            <h2>Task Instructions</h2>
            <p>In this task you will see two balls on a black screen:</p>
            <ul>
              <li>A <strong style="color:#ff4444">red ball</strong> (Ball A)</li>
              <li>A <strong style="color:#4444ff">blue ball</strong> (Ball B)</li>
            </ul>
            <p><strong>Step 1:</strong> ${(CONFIG.TRIAL_START?.rect ?? 'click') === 'auto'
              ? 'Each trial starts automatically — the balls begin moving as soon as they appear.'
              : 'Click the <strong style="color:#ff4444">red ball</strong> to start the animation.'}</p>
            <p><strong>Step 2:</strong> Watch the balls move. After the animation, the balls will disappear and a <span style="color:#00b400">green rectangle</span> will appear at the bottom of the screen.</p>
            <p><strong>Step 3:</strong> Click inside the green rectangle where you think the <strong style="color:#4444ff">blue ball</strong> will land.</p>
            <p><strong>Step 4:</strong> Rate your confidence that the red ball <em>caused</em> the blue ball to move.</p>
            <hr/>
            <p>You will now see an example trial.</p>
            <p>Press <strong>'g'</strong> or <strong>Space</strong> to proceed when you are ready to start the real experiment,
               or press <strong>'r'</strong> to repeat the example.</p>
          </div>`,
        choices: ['g', 'r', ' '],
        data: { trial_part: 'instructions' },
      },

      // ── Example physics trial (trial 0, tagged as example) ────────────
      {
        type: PhysicsTrialPlugin,
        trial_index: 0,
        path_number:  metadata[0] ? (metadata[0].path_number ?? 0) : 0,
        path_data:    paths[metadata[0] ? (metadata[0].path_number ?? 0) : 0],
        cue_size_a:   metadata[0] ? metadata[0].cueSizeA : CONFIG.CUE_SIZE_A,
        cue_size_b:   metadata[0] ? metadata[0].cueSizeB : CONFIG.CUE_SIZE_B,
        ball_a_image: 'assets/ball_red.png',
        ball_b_image: 'assets/ball_blue.png',
        canvas_width:  window.innerWidth,
        canvas_height: window.innerHeight,
        data: { trial_part: 'example' },
      },

      // ── Feedback after example trial (if enabled) ─────────────────────
      ...(CONFIG.FEEDBACK.enabled ? [
        createFeedbackTrial(
          0,
          trueEndpoints,
          paEndpoints,
          metadata[0]?.feedbackBias ?? CONFIG.FEEDBACK.default_bias,
          jsPsych,
        )
      ] : []),

      // ── Multi-object practice trial (if multi-object enabled in live mode) ─
      ...(CONFIG.MULTI_OBJECT.enabled && CONFIG.PHYSICS_MODE === 'live' ? (() => {
        const practiceMeta = metadata[0] ?? {
          cueSizeA: CONFIG.CUE_SIZE_A, cueSizeB: CONFIG.CUE_SIZE_B,
          // Phase 8 (SCEN-02): sourced from CONFIG.SCENARIO, never a bare
          // 'michotte' literal — this practice fallback's block_type is the
          // rect Michotte scenario id, which is the same string by design.
          block_type: CONFIG.SCENARIO, speed_factor: 1.0,
          overlap: 1.0, egress: 0.0, temporal: 0, mass: 1.0, size: 1.0,
        };
        const ec = buildEntityConfig(practiceMeta);
        return [{
        type: PhysicsTrialPlugin,
        trial_index: 0,
        path_number:  0,
        path_data:    paths[0],
        cue_size_a:   practiceMeta.cueSizeA,
        cue_size_b:   practiceMeta.cueSizeB,
        ball_a_image: 'assets/ball_red.png',
        ball_b_image: 'assets/ball_blue.png',
        canvas_width:  window.innerWidth,
        canvas_height: window.innerHeight,
        mode:          'live',
        entity_config: ec,
        distractor_configs: generateDistractors(
          2,
          CONFIG.MULTI_OBJECT.default_seed,
          { x: ec.cubeA.startX, y: ec.cubeA.startY, diameter: practiceMeta.cueSizeA },
          { x: ec.cubeB.startX, y: ec.cubeB.startY, diameter: practiceMeta.cueSizeB },
          {
            diameter: CONFIG.MULTI_OBJECT.distractor_default_diameter,
            density: CONFIG.MULTI_OBJECT.distractor_default_density,
          }
        ),
        distractor_collision_enabled: false,
        data: { trial_part: 'practice_multi_object' },
      }]; })() : []),

      // ── Example confidence slider ──────────────────────────────────────
      createConfidenceSlider(0),

      // ── Continue / retry prompt ────────────────────────────────────────
      {
        type: jsPsychHtmlKeyboardResponse,
        stimulus: `
          <div style="max-width:800px; margin:0 auto; text-align:center; padding:40px;">
            <p>Press <strong>'g'</strong> or <strong>Space</strong> to start the main experiment.</p>
            <p>Press <strong>'r'</strong> to repeat the example.</p>
          </div>`,
        choices: ['g', 'r', ' '],
        data: { trial_part: 'instruction_gate' },
      },
    ],

    loop_function(data) {
      // data is the DataCollection for the most recent iteration of the loop.
      // The last trial in the loop is the continue/retry prompt.
      const lastResponse = data.last(1).values()[0].response;

      // 'g' or space → exit loop, start main experiment
      if (lastResponse === 'g' || lastResponse === ' ') {
        return false;
      }

      // 'r' → repeat instructions (if attempts remain)
      instructionAttempts += 1;
      return instructionAttempts < CONFIG.MAX_INSTRUCTION_ATTEMPTS;
    },
  };

  // TESTING: instructions skipped
  // timeline.push(instructionBlock);

  // ── Multi-object distractor instruction screen ───────────────────────────
  // TESTING: skipped
  // if (CONFIG.MULTI_OBJECT.enabled) { ... }

  // ── Main trial block ──────────────────────────────────────────────────────

  // Phase 8 (SCEN-01): CONFIG.SCENARIO_BLOCKS generalizes CONFIG.DISC.blocks
  // (07-06) across the scenario axis. null (default) resolves to exactly
  // today's single implicit block for the active ARENA_MODE — its scenario
  // id comes from the registry (getScenarioIdForArena), never a literal — so
  // the ARENA_MODE branch below builds byte-for-byte the same timeline nodes
  // as before. Multi-scenario block sequencing (actually consuming this
  // array to drive the timeline) is Phase 9+ work; for Phase 8 the existing
  // ARENA_MODE branch structure is kept intact and `scenario` is passed
  // through to each trial node individually within it (see buildDiscBlock
  // and the rect testTrials loop below).
  const scenarioBlocks = CONFIG.SCENARIO_BLOCKS ?? [{
    scenario: getScenarioIdForArena(CONFIG.ARENA_MODE),
    feedback: CONFIG.FEEDBACK.enabled,
  }];
  console.debug('[scenario] resolved block(s) (Phase 9+ dispatch hook, no timeline effect yet):', scenarioBlocks);

  if (CONFIG.ARENA_MODE === 'disc') {
    // ── Disc arena (Phase 6, Long-style radial arena) ─────────────────────

    // ── DVA sizing ────────────────────────────────────────────────────────
    // Reads screen_diagonal_inches / viewing_distance_cm from the
    // demographics survey response if present in jsPsych's data store.
    // Surveys are currently disabled for testing (see top of buildTimeline),
    // so this normally falls straight through to the CONFIG.DVA fallbacks.
    const demographicsRows = jsPsych.data.get().filter({ trial_part: 'demographics' }).values();
    const demographics = demographicsRows.length > 0 ? demographicsRows[demographicsRows.length - 1] : null;

    const discCanvasW = window.innerWidth;
    const discCanvasH = window.innerHeight;

    const screenWidthMm = (demographics && typeof demographics.screen_diagonal_inches === 'number')
      ? diagonalInchesToWidthMm(demographics.screen_diagonal_inches, discCanvasW, discCanvasH)
      : CONFIG.DVA.screen_width_mm;

    const viewDistMm = (demographics && typeof demographics.viewing_distance_cm === 'number')
      ? demographics.viewing_distance_cm * 10
      : CONFIG.DVA.viewing_distance_mm;

    let arenaRadiusNorm;
    if (CONFIG.DVA.use_dva_sizing) {
      const arenaDiameterNorm = degToSizeNorm(
        CONFIG.DVA.disc_dva, viewDistMm, screenWidthMm, discCanvasW, discCanvasH
      );
      arenaRadiusNorm = arenaDiameterNorm / 2;
    } else {
      arenaRadiusNorm = CONFIG.DISC.arena_radius;
    }

    // Ball diameters are kept as the configured norm/height-unit values
    // directly (RESEARCH: height-units == engine units, no rescale for the
    // MVP) — only the arena radius itself is DVA-derived.
    // Distractors honour the global multi-object gate on top of their own
    // enabled flag (Phase 4 parity: MULTI_OBJECT.enabled governs both arenas).
    const discConfig = {
      ...CONFIG.DISC,
      arena_radius: arenaRadiusNorm,
      distractors: CONFIG.MULTI_OBJECT.enabled
        ? CONFIG.DISC.distractors
        : { ...CONFIG.DISC.distractors, enabled: false },
    };

    // Phase 8 (SCEN-02): the disc scenario id resolved ONCE via the registry
    // — 'disc' here is the existing arena-mode string used throughout this
    // file, not a scenario name, so this stays within the no-bare-literal
    // rule. Never write 'disc_launch' as a literal anywhere in this file.
    const discScenarioId = getScenarioIdForArena('disc');
    const discThetaKeys = getScenario(discScenarioId).thetaKeys;
    // Builds this trial's theta vector (SCEN-04) from the per-trial disc
    // knobs generateDiscTrials already draws (egress_deg, overlap, temporal,
    // moving_mass, speed_factor) — the exact field names the registry lists
    // in discThetaKeys, so no remapping is needed. physics-trial.js prefixes
    // each with theta_ when it appends them to the data row (append-only).
    const discScenarioTheta = (dt) =>
      Object.fromEntries(discThetaKeys.map((key) => [key, dt[key]]));

    // B2 — preview-only generation feeding ONLY the instruction-loop example
    // trial below. generateDiscTrials builds its OWN internal makeRng(seed)
    // per call, so this is stream-independent of every block's generation
    // (buildDiscBlock, below) — it does NOT perturb any block's seeded rng.
    // On the default (CONFIG.DISC.blocks === null) path this is byte-for-byte
    // the OLD top-level discTrials[0].
    const previewTrial = generateDiscTrials(CONFIG.DISC.num_trials, CONFIG.DISC.seed, discConfig)[0];

    // Slim geometry object shared by every disc feedback trial (rim/ghost
    // rendering only needs center + arena_radius + the moving ball's size).
    const discFeedbackGeometry = {
      center: CONFIG.DISC.center,
      arena_radius: arenaRadiusNorm,
      // Ghost sized to the STRUCK center ball — its exit is what feedback marks.
      ball_diameter: CONFIG.DISC.center_ball_base_diameter,
    };

    // Per-trial plugin params from a generated trial (shared by the example
    // trial in the instruction loop and the main block below).
    const makeDiscParams = (dt) => ({
      ...dt,
      center: CONFIG.DISC.center,
      arena_radius: arenaRadiusNorm,
      moving_ball_diameter: CONFIG.DISC.moving_ball_diameter,
      center_ball_diameter: CONFIG.DISC.center_ball_base_diameter * Math.sqrt(dt.mass_ratio_k),
    });

    // ── Disc instruction loop with retry (rect instructionBlock analogue) ─
    // Instructions -> example trial (trial 0, flagged is_example) ->
    // [feedback] -> confidence slider -> continue/retry prompt, repeated up
    // to CONFIG.MAX_INSTRUCTION_ATTEMPTS times while 'r' is pressed.
    if (CONFIG.DISC.show_instructions) {
      const moverName  = CONFIG.DISC.moving_ball_color_name;
      const struckName = CONFIG.DISC.center_ball_color_name;
      const moverHex   = CONFIG.DISC.moving_ball_color;
      const distractorsOn = discConfig.distractors.enabled && discConfig.distractors.count > 0;

      let discInstructionAttempts = 0;

      // Example feedback + slider nodes get is_example so analysis can
      // exclude instruction-loop rows (they share task_trial 0 with the
      // first main trial).
      const exampleFeedback = CONFIG.FEEDBACK.enabled
        ? [createDiscFeedbackTrial(0, CONFIG.FEEDBACK.default_bias, discFeedbackGeometry, jsPsych)]
        : [];
      for (const node of exampleFeedback) {
        node.data = { ...node.data, is_example: true };
      }
      const exampleSlider = createConfidenceSlider(0, 0);
      exampleSlider.data = { ...exampleSlider.data, is_example: true };

      const discInstructionBlock = {
        timeline: [
          // ── Instruction screen ───────────────────────────────────────
          {
            type: jsPsychHtmlKeyboardResponse,
            stimulus: `
              <div style="max-width:800px; margin:0 auto; text-align:left; padding:20px;">
                <h2>Task Instructions</h2>
                <p>In this task you will see a circular arena outlined by a <strong style="color:#cc0000">red ring</strong>, with:</p>
                <ul>
                  <li>A <strong>${struckName} ball</strong> resting at the centre</li>
                  <li>A <strong style="color:${moverHex}">${moverName} ball</strong> at the edge of the arena</li>
                </ul>
                <p><strong>Step 1:</strong> ${(CONFIG.TRIAL_START?.disc ?? 'auto') === 'auto'
                  ? 'Each trial starts automatically.'
                  : `Click the <strong style="color:${moverHex}">${moverName} ball</strong> to start the trial.`} The <strong style="color:${moverHex}">${moverName} ball</strong> will move inward and strike the ${struckName} ball, knocking it toward the edge of the arena.</p>
                <p><strong>Step 2:</strong> After a moment the balls will <em>disappear</em> — but they keep moving behind the blank arena.</p>
                <p><strong>Step 3:</strong> When the ring turns <strong style="color:#00cc00">green</strong>, click on the ring at the point where you think the <strong>${struckName} ball</strong> will exit the arena.</p>
                <p><strong>Step 4:</strong> Rate your confidence that the ${moverName} ball <em>caused</em> the ${struckName} ball to move.</p>
                ${distractorsOn ? `<p>Grey balls may also drift around the arena. They are <em>not</em> part of the task — ignore them.</p>` : ''}
                ${CONFIG.FEEDBACK.enabled ? `<p>After each response you will see the correct exit point and earn points for accuracy.</p>` : ''}
                <hr/>
                <p>You will now see an example trial.</p>
                <p>Press <strong>'g'</strong> or <strong>Space</strong> to proceed when you are ready to start the real experiment,
                   or press <strong>'r'</strong> to repeat the example.</p>
              </div>`,
            choices: ['g', 'r', ' '],
            data: { trial_part: 'instructions', is_example: true },
          },

          // ── Example disc trial (trial 0, flagged is_example) ─────────
          // trial_part stays 'physics_trial' so the example's feedback node
          // finds its data row via the lastPhysicsRow pairing; is_example
          // marks it for exclusion in analysis.
          {
            type: PhysicsTrialPlugin,
            arena_mode: 'disc',
            trial_index: 0,
            canvas_width: discCanvasW,
            canvas_height: discCanvasH,
            disc_params: makeDiscParams(previewTrial),
            scenario: discScenarioId,
            scenario_theta: discScenarioTheta(previewTrial),
            data: { trial_part: 'physics_trial', trial_index: 0, is_example: true },
          },

          ...exampleFeedback,

          exampleSlider,

          // ── Continue / retry prompt ───────────────────────────────────
          {
            type: jsPsychHtmlKeyboardResponse,
            stimulus: `
              <div style="max-width:800px; margin:0 auto; text-align:center; padding:40px;">
                <p>Press <strong>'g'</strong> or <strong>Space</strong> to start the main experiment.</p>
                <p>Press <strong>'r'</strong> to repeat the example.</p>
              </div>`,
            choices: ['g', 'r', ' '],
            data: { trial_part: 'instruction_gate', is_example: true },
          },
        ],

        loop_function(data) {
          const lastResponse = data.last(1).values()[0].response;
          if (lastResponse === 'g' || lastResponse === ' ') {
            return false;
          }
          discInstructionAttempts += 1;
          return discInstructionAttempts < CONFIG.MAX_INSTRUCTION_ATTEMPTS;
        },
      };

      timeline.push(discInstructionBlock);
    }

    // Show score overlay when the MAIN disc trials begin (zero-duration
    // trial, placed after the instruction loop so the overlay stays hidden
    // during instructions/example).
    if (CONFIG.FEEDBACK.enabled && CONFIG.FEEDBACK.show_score) {
      timeline.push({
        type: jsPsychHtmlKeyboardResponse,
        stimulus: '',
        choices: [],
        trial_duration: 1,
        on_start: () => showScore(),
        data: { trial_part: 'score_show' },
      });
    }

    // ── Config-driven per-block loop (Phase 7 toolbox mandate) ────────────
    // null (default) = ONE block identical to today's single continuous
    // block: mode CONFIG.DISC.response_mode ('estimation'), CONFIG.DISC.num_trials
    // trials, feedback per CONFIG.FEEDBACK.enabled.
    const discBlocks = CONFIG.DISC.blocks ?? [{
      mode: CONFIG.DISC.response_mode,
      trials: CONFIG.DISC.num_trials,
      feedback: CONFIG.FEEDBACK.enabled,
    }];

    // Builds one block's trials + timeline nodes. blockIndex 0 on the
    // default single-block path uses seed CONFIG.DISC.seed + 0 ===
    // CONFIG.DISC.seed, so it regenerates the OLD top-level discTrials list
    // byte-for-byte (generateDiscTrials makes its own internal rng per call —
    // stream-independent of previewTrial's generation above and of any other
    // block's generation).
    function buildDiscBlock(blockConfig, blockIndex) {
      const blockTrials = generateDiscTrials(
        blockConfig.trials, CONFIG.DISC.seed + blockIndex, discConfig
      );

      if (blockConfig.mode === 'discrimination') {
        // ── Discrimination block: one seeded staircase bank per block ────
        // (Phase 7). The bank draws from its OWN CONFIG.STAIRCASE.seed
        // stream (never CONFIG.DISC.seed's) and is closured over this
        // block's build so its state (per-condition-cell staircases) is
        // scoped to THIS discrimination block only.
        const bank = makeStaircaseBank({
          conditionAxes: CONFIG.STAIRCASE.condition_axes,
          method: CONFIG.STAIRCASE.method,
          rule: CONFIG.STAIRCASE.rule,
          startOffsetDeg: CONFIG.STAIRCASE.start_offset_deg,
          stepDeg: CONFIG.STAIRCASE.step_deg,
          minStepDeg: CONFIG.STAIRCASE.min_step_deg,
          stepHalvingAfter: CONFIG.STAIRCASE.step_halving_after,
          maxReversals: CONFIG.STAIRCASE.max_reversals,
          pseReversals: CONFIG.STAIRCASE.pse_reversals,
          constantOffsetsDeg: CONFIG.STAIRCASE.constant_offsets_deg,
          hybridSwitchReversals: CONFIG.STAIRCASE.hybrid_switch_reversals,
          referenceJitterDeg: CONFIG.DISC.reference.jitter_deg,
          seed: CONFIG.STAIRCASE.seed,
        });

        // B3 — SINGLE DRAW, resolved up front in generation order: this IS
        // the one bank.currentPhi(dt) call per trial (Plan 03's WeakMap
        // memo, keyed by trial-OBJECT identity). Doing it here (rather than
        // waiting for the dynamic reference_angle function below to fire at
        // actual trial start) both (a) registers every condition cell with
        // the bank -- required so bank.nextCellOrder() can interleave across
        // them below -- and (b) fixes the entropy-draw order to blockTrials'
        // seeded generation order, independent of how trials are later
        // reordered for interleaved display. The dynamic reference_angle/
        // staircase_meta closures below call the SAME bank.currentPhi(dt)
        // again when jsPsych actually starts that trial; the memo guarantees
        // that second (and only that) call is a pure cache hit -- zero
        // additional draws -- so the rendered phi and the logged meta can
        // never desync (checker B3).
        blockTrials.forEach((dt) => bank.currentPhi(dt));

        // Interleave one staircase per condition cell (CONFIG.STAIRCASE.
        // interleave): group the already-resolved trials by cell (memoized
        // reads only -- no further draws), then visit cells in the bank's
        // own seeded, full-coverage cycle (nextCellOrder), popping one
        // queued trial per visit. interleave === false preserves the
        // generator's own trial order.
        let orderedTrials = blockTrials;
        if (CONFIG.STAIRCASE.interleave) {
          const cellQueues = new Map();
          for (const dt of blockTrials) {
            const key = bank.currentPhi(dt).cell; // memoized -- no new draw
            if (!cellQueues.has(key)) cellQueues.set(key, []);
            cellQueues.get(key).push(dt);
          }
          orderedTrials = [];
          const nextCell = bank.nextCellOrder();
          let remaining = blockTrials.length;
          while (remaining > 0) {
            const queue = cellQueues.get(nextCell());
            if (queue && queue.length > 0) {
              orderedTrials.push(queue.shift());
              remaining -= 1;
            }
          }
        }

        orderedTrials.forEach((dt, i) => {
          const discParams = makeDiscParams(dt);

          // ── Discrimination physics trial ─────────────────────────────
          timeline.push({
            type: PhysicsTrialPlugin,
            arena_mode: 'disc',
            response_mode: 'discrimination',
            trial_index: i,
            canvas_width: discCanvasW,
            canvas_height: discCanvasH,
            disc_params: discParams,
            scenario: discScenarioId,
            scenario_theta: discScenarioTheta(dt),
            block_index: blockIndex,
            // B3 -- both dynamic params resolve via the SAME memoized
            // bank.currentPhi(dt) draw (Plan 03's per-trial-identity memo).
            // reference_angle/staircase_meta are declared FLOAT/OBJECT (not
            // FUNCTION) in physics-trial.js's info.parameters, so jsPsych
            // evaluates these functions once, at trial start.
            reference_angle: () => bank.currentPhi(dt).phi,
            staircase_meta: () => bank.currentPhi(dt),
            data: { trial_part: 'physics_trial', trial_index: i, block_index: blockIndex },
            // Advances THIS trial's condition cell using the just-logged
            // choice, before the next trial's dynamic reference_angle runs
            // (a different dt object -> a fresh memo entry -> a fresh draw).
            on_finish: (data) => { bank.update(dt, data.response_side); },
          });

          // NO feedback node for discrimination (Pitfall 5): "correct" is
          // contested (PV vs PA) so scoring it is ill-posed -- we are
          // measuring the percept, not accuracy. The confidence slider still
          // runs on both block types.
          timeline.push(createConfidenceSlider(i, blockIndex));
        });

        return;
      }

      // ── Estimation block (default path, byte-for-byte the old loop) ────
      // W6: bias resolved PER BLOCK, sized to THIS block's trial count —
      // never a single global bias array sized for a different block.
      const blockBias = resolveRuntimeBias(blockTrials.length);

      blockTrials.forEach((dt, i) => {
        const discParams = makeDiscParams(dt);

        // ── Physics trial ─────────────────────────────────────────────
        timeline.push({
          type: PhysicsTrialPlugin,
          arena_mode: 'disc',
          trial_index: i,
          canvas_width: discCanvasW,
          canvas_height: discCanvasH,
          disc_params: discParams,
          scenario: discScenarioId,
          scenario_theta: discScenarioTheta(dt),
          block_index: blockIndex,
          data: { trial_part: 'physics_trial', trial_index: i, block_index: blockIndex },
        });

        // ── Feedback trial (per-block gate) ────────────────────────────
        if (blockConfig.feedback) {
          const feedbackNode = createDiscFeedbackTrial(
            i,
            blockBias ? blockBias[i] : CONFIG.FEEDBACK.default_bias,
            discFeedbackGeometry,
            jsPsych,
          );
          feedbackNode.data = { ...feedbackNode.data, block_index: blockIndex };
          timeline.push(feedbackNode);
        }

        // ── Confidence slider (arena-agnostic, both block types) ───────
        timeline.push(createConfidenceSlider(i, blockIndex));
      });
    }

    discBlocks.forEach((blockConfig, blockIndex) => buildDiscBlock(blockConfig, blockIndex));
  } else if (CONFIG.SCENARIO === SCENARIO_IDS.BOUNCE) {
    // ── Bouncing scenario block (Phase 9, BNCE-06/07) ──────────────────────
    // Strictly additive sibling of the rect Michotte testTrials loop below —
    // reached ONLY when CONFIG.SCENARIO is explicitly set to
    // SCENARIO_IDS.BOUNCE (never a bare scenario-name string literal), so
    // the default CONFIG.SCENARIO === michotte path (the testTrials loop in
    // the final else branch) is completely untouched by this branch's
    // existence.
    //
    // Per-trial pipeline: registry-generated trial (bt) -> PhysicsTrialPlugin
    // (live mode, scenario delegate dispatch in physics-trial.js) ->
    // createScenarioFeedbackTrial (reuses the rect Euclidean scoring/render
    // path) -> optional XDV-01 plausibility rating, config-gated OFF by
    // default (CONFIG.XDV.enabled).
    const bounceCfg = CONFIG.SCENARIOS.bounce;
    const bounceTrials = getScenario(SCENARIO_IDS.BOUNCE).generate(
      bounceCfg.num_trials,
      bounceCfg.seed,
      bounceCfg,
    );

    // Show score overlay when the main Bouncing trials begin (mirrors the
    // rect/disc score_show pattern above).
    if (CONFIG.FEEDBACK.enabled && CONFIG.FEEDBACK.show_score) {
      timeline.push({
        type: jsPsychHtmlKeyboardResponse,
        stimulus: '',
        choices: [],
        trial_duration: 1,
        on_start: () => showScore(),
        data: { trial_part: 'score_show' },
      });
    }

    // Per-trial feedback bias (same seeded/logged resolver the rect/disc
    // branches use — shared by both arena branches, see resolveRuntimeBias
    // above).
    const bounceBias = resolveRuntimeBias(bounceTrials.length);

    bounceTrials.forEach((bt, i) => {
      // ── Physics trial ─────────────────────────────────────────────────
      timeline.push({
        type: PhysicsTrialPlugin,
        trial_index: i,
        arena_mode: 'rect',
        scenario: SCENARIO_IDS.BOUNCE,
        scenario_theta: {
          restitution_mult: bt.restitution_mult,
          reflection_deg: bt.reflection_deg,
          gravity_mult: bt.gravity_mult,
        },
        entity_config: bt.entity_config,
        occlusion_onset_frame: bt.occlusion_onset_frame,
        end_frame: bt.end_frame,
        mode: 'live',
        ball_a_image: 'assets/ball_red.png',
        canvas_width:  window.innerWidth,
        canvas_height: window.innerHeight,
        data: { trial_part: 'physics_trial', trial_index: i },
      });

      // ── Feedback trial (if enabled) ──────────────────────────────────
      if (CONFIG.FEEDBACK.enabled) {
        timeline.push(createScenarioFeedbackTrial(
          i,
          bounceBias ? bounceBias[i] : CONFIG.FEEDBACK.default_bias,
          { pv_endpoint: bt.pv_endpoint, pa_endpoint: bt.pa_endpoint },
          jsPsych,
        ));
      }

      // ── XDV-01: optional plausibility rating (research XDV-01) ───────
      // Config-gated OFF by default (CONFIG.XDV.enabled) — when disabled,
      // no node is pushed and every other timeline (rect Michotte, disc)
      // is completely unaffected. Reuses createConfidenceSlider's slider
      // structure verbatim (min/max/step/labels/on_finish rescaling) —
      // only the prompt text and trial_part tag are overridden, so no
      // change to createConfidenceSlider's signature is needed.
      if (CONFIG.XDV.enabled) {
        const xdvNode = createConfidenceSlider(i);
        xdvNode.stimulus = `<p>${CONFIG.XDV.prompt_templates[SCENARIO_IDS.BOUNCE]}</p>`;
        xdvNode.data = { ...xdvNode.data, trial_part: 'xdv_rating' };
        timeline.push(xdvNode);
      }
    });
  } else if (CONFIG.SCENARIO === SCENARIO_IDS.PROJECTILE) {
    // ── Projectile / Falling scenario block (Phase 10, PROJ-04/05) ─────────
    // Strictly additive sibling of the Bouncing block above and the rect
    // Michotte testTrials loop below — reached ONLY when CONFIG.SCENARIO is
    // explicitly set to SCENARIO_IDS.PROJECTILE (never a bare scenario-name
    // string literal), so neither the default CONFIG.SCENARIO === michotte
    // path nor the Bouncing block's existence is affected by this branch.
    //
    // Per-trial pipeline: registry-generated trial (pt) -> PhysicsTrialPlugin
    // (live mode, scenario delegate + stepFrame dispatch in
    // physics-trial.js) -> createScenarioFeedbackTrial (reuses the rect
    // Euclidean scoring/render path, REUSED UNCHANGED — projectile's
    // pv/pa endpoints are engine-space {x,y} exactly like bounce) -> optional
    // XDV-01 plausibility rating, config-gated OFF by default
    // (CONFIG.XDV.enabled). Mirrors the Bouncing block above verbatim.
    const projectileCfg = CONFIG.SCENARIOS.projectile;
    const projectileTrials = getScenario(SCENARIO_IDS.PROJECTILE).generate(
      projectileCfg.num_trials,
      projectileCfg.seed,
      projectileCfg,
    );

    // Show score overlay when the main Projectile trials begin (mirrors the
    // rect/disc/Bouncing score_show pattern above).
    if (CONFIG.FEEDBACK.enabled && CONFIG.FEEDBACK.show_score) {
      timeline.push({
        type: jsPsychHtmlKeyboardResponse,
        stimulus: '',
        choices: [],
        trial_duration: 1,
        on_start: () => showScore(),
        data: { trial_part: 'score_show' },
      });
    }

    // Per-trial feedback bias (same seeded/logged resolver the rect/disc/
    // Bouncing branches use — shared across all arena/scenario branches, see
    // resolveRuntimeBias above).
    const projectileBias = resolveRuntimeBias(projectileTrials.length);

    projectileTrials.forEach((pt, i) => {
      // ── Physics trial ─────────────────────────────────────────────────
      timeline.push({
        type: PhysicsTrialPlugin,
        trial_index: i,
        arena_mode: 'rect',
        scenario: SCENARIO_IDS.PROJECTILE,
        scenario_theta: {
          gravity_mult: pt.gravity_mult,
          drag_mult: pt.drag_mult,
          drift_accel: pt.drift_accel,
        },
        entity_config: pt.entity_config,
        occlusion_onset_frame: pt.occlusion_onset_frame,
        end_frame: pt.end_frame,
        mode: 'live',
        ball_a_image: 'assets/ball_red.png',
        canvas_width:  window.innerWidth,
        canvas_height: window.innerHeight,
        data: { trial_part: 'physics_trial', trial_index: i },
      });

      // ── Feedback trial (if enabled) ──────────────────────────────────
      if (CONFIG.FEEDBACK.enabled) {
        timeline.push(createScenarioFeedbackTrial(
          i,
          projectileBias ? projectileBias[i] : CONFIG.FEEDBACK.default_bias,
          { pv_endpoint: pt.pv_endpoint, pa_endpoint: pt.pa_endpoint },
          jsPsych,
        ));
      }

      // ── XDV-01: optional plausibility rating (research XDV-01) ───────
      // Config-gated OFF by default (CONFIG.XDV.enabled) — when disabled,
      // no node is pushed and every other timeline (rect Michotte, disc,
      // Bouncing) is completely unaffected. Reuses createConfidenceSlider's
      // slider structure verbatim (min/max/step/labels/on_finish
      // rescaling) — only the prompt text and trial_part tag are
      // overridden, so no change to createConfidenceSlider's signature is
      // needed.
      if (CONFIG.XDV.enabled) {
        const xdvNode = createConfidenceSlider(i);
        xdvNode.stimulus = `<p>${CONFIG.XDV.prompt_templates[SCENARIO_IDS.PROJECTILE]}</p>`;
        xdvNode.data = { ...xdvNode.data, trial_part: 'xdv_rating' };
        timeline.push(xdvNode);
      }
    });
  } else {
    // TESTING: only collision-type trials with PV/PA divergence > 0.05
    const testTrials = [8,11,14,15,25,26,29,31,32,35,37,38,47,48,50,51,52,54,56,60,62,69,74,75,79];

    // TESTING: trial counter overlay (bottom-right)
    const trialCounterEl = document.createElement('div');
    trialCounterEl.id = 'trial-counter';
    trialCounterEl.style.cssText = 'position:fixed;bottom:10px;right:10px;color:#888;font:14px monospace;z-index:9999;';
    document.body.appendChild(trialCounterEl);

    // Show score overlay when main trials begin (zero-duration trial).
    if (CONFIG.FEEDBACK.enabled && CONFIG.FEEDBACK.show_score) {
      timeline.push({
        type: jsPsychHtmlKeyboardResponse,
        stimulus: '',
        choices: [],
        trial_duration: 1,
        on_start: () => showScore(),
        data: { trial_part: 'score_show' },
      });
    }

    // ── Per-trial bias (designed levels or stratified randomization) ──────
    // Seeded + logged via resolveRuntimeBias; overrides metadata bias. Null
    // falls back to metadata[i].feedbackBias, then default_bias.
    const runtimeBias = resolveRuntimeBias(testTrials.length);

    let testTrialNum = 0;
    for (const i of testTrials) {
      const trialMeta   = metadata[i];
      const pathNumber  = trialMeta ? (trialMeta.path_number ?? i) : i;
      const cueSizeA    = trialMeta ? trialMeta.cueSizeA : CONFIG.CUE_SIZE_A;
      const cueSizeB    = trialMeta ? trialMeta.cueSizeB : CONFIG.CUE_SIZE_B;

      const currentTestNum = testTrialNum;

      // ── Physics trial ───────────────────────────────────────────────────
      const trialNode = {
        type: PhysicsTrialPlugin,
        trial_index:   i,
        path_number:   pathNumber,
        path_data:     paths[pathNumber],
        cue_size_a:    cueSizeA,
        cue_size_b:    cueSizeB,
        ball_a_image:  'assets/ball_red.png',
        ball_b_image:  'assets/ball_blue.png',
        canvas_width:  window.innerWidth,
        canvas_height: window.innerHeight,
        mode:          CONFIG.PHYSICS_MODE,
        scenario:        CONFIG.SCENARIO,
        scenario_theta:  getScenario(CONFIG.SCENARIO).neutralTheta,
        on_start: () => { trialCounterEl.textContent = `Trial ${currentTestNum + 1}/${testTrials.length} (idx ${i})`; },
        data: { trial_part: 'physics_trial', trial_index: i },
      };

      // Supply entity config when running in live mode
      if (CONFIG.PHYSICS_MODE === 'live') {
        trialNode.entity_config = buildEntityConfig(trialMeta);

        if (CONFIG.MULTI_OBJECT.enabled) {
          const distractorSeed = CONFIG.MULTI_OBJECT.default_seed + i;
          const ec = trialNode.entity_config;
          const ballAPos = {
            x: ec.cubeA.startX,
            y: ec.cubeA.startY,
            diameter: cueSizeA,
          };
          const ballBPos = {
            x: ec.cubeB.startX,
            y: ec.cubeB.startY,
            diameter: cueSizeB,
          };
          trialNode.distractor_configs = generateDistractors(
            2, distractorSeed, ballAPos, ballBPos,
            {
              diameter: CONFIG.MULTI_OBJECT.distractor_default_diameter,
              density: CONFIG.MULTI_OBJECT.distractor_default_density,
            }
          );
          trialNode.distractor_collision_enabled = trialMeta?.distractor_collision ?? false;
        }
      }

      timeline.push(trialNode);

      // ── Feedback trial (if enabled) ─────────────────────────────────────
      if (CONFIG.FEEDBACK.enabled) {
        timeline.push(createFeedbackTrial(
          i,
          trueEndpoints,
          paEndpoints,
          runtimeBias
            ? runtimeBias[currentTestNum]
            : (metadata[i]?.feedbackBias ?? CONFIG.FEEDBACK.default_bias),
          jsPsych,
        ));
      }

      // TESTING: confidence slider skipped
      testTrialNum++;
    }
  }

  // ── Score summary screen (if feedback enabled) ───────────────────────────
  // Shown after all trials; hides the running score overlay first.
  if (CONFIG.FEEDBACK.enabled) {
    timeline.push({
      type: jsPsychHtmlKeyboardResponse,
      stimulus: () => `
        <div style="text-align:center; padding:40px; color:#fff; background:#000; min-height:100vh; display:flex; flex-direction:column; justify-content:center; align-items:center;">
          <h2 style="font-size:1.5em; margin-bottom:20px;">Your Score</h2>
          <p style="font-size:3em; font-weight:bold; margin:20px 0;">${getTotal()} points</p>
          <p style="font-size:1.1em; color:#aaa;">Across ${getTrialCount()} trials</p>
          <p style="margin-top:40px; font-size:0.9em; color:#888;">Press Space to continue</p>
        </div>`,
      choices: [' '],
      on_start: () => hideScore(),
      data: { trial_part: 'score_summary' },
    });
  }

  // ── Debrief survey ───────────────────────────────────────────────────────
  // Temporarily disabled for testing:
  // timeline.push(debriefTrial);

  // ── Exit fullscreen ──────────────────────────────────────────────────────
  // Hide score overlay in case it's still visible (belt-and-suspenders).
  timeline.push({
    type: jsPsychFullscreen,
    fullscreen_mode: false,
    on_start: () => { if (CONFIG.FEEDBACK.enabled) hideScore(); },
    data: { trial_part: 'fullscreen_exit' },
  });

  return timeline;
}

// ─── Run the experiment ───────────────────────────────────────────────────────
buildTimeline()
  .then((timeline) => {
    jsPsych.run(timeline);
  })
  .catch((err) => {
    console.error('Experiment failed to load:', err);
    document.body.innerHTML = `
      <div style="max-width:600px; margin:60px auto; font-family:sans-serif; color:#c00;">
        <h2>Experiment failed to load</h2>
        <p>${err.message}</p>
        <pre style="background:#f5f5f5; padding:12px; font-size:12px; overflow:auto;">${err.stack || ''}</pre>
        <p>Please reload the page or contact the researcher.</p>
      </div>`;
  });
