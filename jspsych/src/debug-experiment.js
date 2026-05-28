/**
 * debug-experiment.js
 *
 * Debug/test experiment for the Physics Prediction Task.
 *
 * Loads the same CSV data as the main experiment, then creates a minimal
 * set of test trials covering each condition type (control, egress at
 * +/-4.5 and +/-15 degrees, overlap at 0.75 and 1.25). Each condition
 * runs TWICE: once precomputed, once live — so the researcher can compare.
 *
 * For each trial:
 *   1. Pre-trial info screen showing condition parameters
 *   2. Physics trial with HUD overlay active
 *   3. Feedback trial
 *   4. Post-trial summary showing all recorded data
 *
 * After all trials: summary table of all conditions tested.
 *
 * No-bundler project: jsPsych globals loaded via <script> tags in debug.html.
 */

import { CONFIG } from './config.js';
import { loadAllTrialData, loadFullPaths, extractTrueEndpoints } from './utils/csv-loader.js';
import PhysicsTrialPlugin from './plugins/physics-trial.js';
import FeedbackTrialPlugin, { createFeedbackTrial } from './plugins/feedback-trial.js';
import { initScoreOverlay, hideScore, showScore, getTotal, getTrialCount } from './utils/score-tracker.js';
import { initHud, updateHud, tickFps } from './debug-hud.js';

// ── Debug condition definitions ──────────────────────────────────────────────
// Each entry defines a condition to test with its egress/overlap parameters.
// path_number is assigned during buildTimeline based on available CSV data.
const DEBUG_CONDITIONS = [
  { label: 'Control',       trial_type: 'control', egress: 0,     overlap: 1.0  },
  { label: 'Egress +4.5',   trial_type: 'egress',  egress: 4.5,   overlap: 1.0  },
  { label: 'Egress -4.5',   trial_type: 'egress',  egress: -4.5,  overlap: 1.0  },
  { label: 'Egress +15',    trial_type: 'egress',  egress: 15,    overlap: 1.0  },
  { label: 'Egress -15',    trial_type: 'egress',  egress: -15,   overlap: 1.0  },
  { label: 'Overlap 0.75',  trial_type: 'overlap', egress: 0,     overlap: 0.75 },
  { label: 'Overlap 1.25',  trial_type: 'overlap', egress: 0,     overlap: 1.25 },
];

// ── jsPsych initialisation ───────────────────────────────────────────────────
const jsPsych = initJsPsych({
  on_finish() {
    console.log('=== DEBUG EXPERIMENT COMPLETE ===');
    console.log('All trial data:', jsPsych.data.get().json());
  },
});

// ── Monkey-patch the physics-trial plugin to inject HUD updates + console logging ─
// We wrap the original trial method to intercept each rAF frame.
const OriginalPhysicsTrial = PhysicsTrialPlugin.prototype.trial;

PhysicsTrialPlugin.prototype.trial = function(display_element, trial) {
  // Store debug metadata on the trial object so the patched rAF can read it
  const debugMeta = trial._debug_meta || {};

  // Call the original trial method — this sets up the canvas and rAF loop
  OriginalPhysicsTrial.call(this, display_element, trial);

  // After the original sets up, inject a MutationObserver-based frame logger.
  // Since we cannot intercept rAF inside the closure directly, we use a
  // secondary rAF loop that reads canvas state and updates the HUD.
  let debugFrameCount = 0;
  let debugRafId = null;
  let lastLogFrame = -1;

  function debugLoop() {
    debugFrameCount++;

    // Read the ball positions from the trial's live entities if available
    let ballAx = null, ballAy = null, ballBx = null, ballBy = null;
    let collisionFlag = 'none';
    let phase = 'unknown';

    // For live mode, read from the entity objects stored on the trial
    if (trial.mode === 'live' && trial._debug_live_entities) {
      const entities = trial._debug_live_entities;
      if (entities[0]) {
        ballAx = entities[0].x - 0.5;
        ballAy = entities[0].y - 0.5;
        collisionFlag = entities[0].collision_flag || 'none';
      }
      if (entities[1]) {
        ballBx = entities[1].x - 0.5;
        ballBy = entities[1].y - 0.5;
        if (entities[1].collision_flag) {
          collisionFlag = entities[1].collision_flag;
        }
      }
    }

    // Update HUD
    updateHud({
      trial_type:     debugMeta.trial_type || '?',
      egress:         debugMeta.egress,
      overlap:        debugMeta.overlap,
      trial_number:   debugMeta.trial_number,
      total_trials:   debugMeta.total_trials,
      path_number:    trial.path_number,
      physics_mode:   trial.mode,
      frame_count:    debugFrameCount,
      ball_a_x:       ballAx,
      ball_a_y:       ballAy,
      ball_b_x:       ballBx,
      ball_b_y:       ballBy,
      collision_flag: collisionFlag,
      phase:          phase,
    });

    // Console log every 10 frames to avoid flooding
    if (debugFrameCount % 10 === 0 && debugFrameCount !== lastLogFrame) {
      lastLogFrame = debugFrameCount;
      console.log(
        `[DEBUG] Frame ${debugFrameCount} | ` +
        `Mode: ${trial.mode} | ` +
        `A: (${ballAx?.toFixed(4) ?? '?'}, ${ballAy?.toFixed(4) ?? '?'}) | ` +
        `B: (${ballBx?.toFixed(4) ?? '?'}, ${ballBy?.toFixed(4) ?? '?'}) | ` +
        `Collision: ${collisionFlag}`
      );
    }

    // Check if the trial element is still in the DOM (trial not finished)
    if (display_element.querySelector('canvas')) {
      debugRafId = requestAnimationFrame(debugLoop);
    } else {
      console.log(`[DEBUG] Trial ended after ${debugFrameCount} frames`);
    }
  }

  debugRafId = requestAnimationFrame(debugLoop);
};

// ── Timeline builder ─────────────────────────────────────────────────────────
async function buildTimeline() {
  console.log('=== DEBUG EXPERIMENT: Loading data ===');

  // Load CSV data (same as main experiment)
  const { paths, metadata } = await loadAllTrialData(
    CONFIG.PATHS_CSV_URL, CONFIG.METADATA_CSV_URL
  );

  console.log(`Loaded ${Object.keys(paths).length} paths, ${Object.keys(metadata).length} metadata entries`);

  // Load full paths for feedback endpoints
  let trueEndpoints = null;
  let paEndpoints = null;
  try {
    const fullPaths = await loadFullPaths(CONFIG.FULL_PATHS_CSV_URL);
    trueEndpoints = extractTrueEndpoints(fullPaths, CONFIG.NUM_TRIALS);
    console.log(`Loaded ${trueEndpoints.length} true endpoints from full_paths.csv`);
  } catch (err) {
    console.warn('Could not load full_paths.csv:', err.message);
  }

  try {
    const fullPathsPa = await loadFullPaths(CONFIG.FULL_PATHS_ALIGNED_CSV_URL);
    paEndpoints = extractTrueEndpoints(fullPathsPa, CONFIG.NUM_TRIALS);
    console.log(`Loaded ${paEndpoints.length} PA endpoints from full_paths_aligned.csv`);
  } catch (err) {
    console.warn('Could not load full_paths_aligned.csv:', err.message);
  }

  // Initialise score overlay (hidden initially)
  initScoreOverlay(false);

  // Initialise HUD
  initHud();

  const timeline = [];

  // ── Preload ball images ──────────────────────────────────────────────────
  timeline.push({
    type: jsPsychPreload,
    images: ['assets/ball_red.png', 'assets/ball_blue.png'],
    data: { trial_part: 'preload' },
  });

  // ── Welcome screen ───────────────────────────────────────────────────────
  timeline.push({
    type: jsPsychHtmlKeyboardResponse,
    stimulus: `
      <div style="max-width:800px; margin:0 auto; text-align:left; padding:20px; color:#fff; background:#111; border-radius:8px;">
        <h2 style="color:#0f0;">Physics Task Debug Page</h2>
        <p>This page runs one trial per condition type, in both <strong>precomputed</strong> and <strong>live</strong> modes.</p>
        <h3>Conditions tested:</h3>
        <table style="border-collapse:collapse; width:100%; margin:10px 0;">
          <tr style="border-bottom:1px solid #333;">
            <th style="text-align:left; padding:4px 8px; color:#0f0;">#</th>
            <th style="text-align:left; padding:4px 8px; color:#0f0;">Type</th>
            <th style="text-align:left; padding:4px 8px; color:#0f0;">Egress</th>
            <th style="text-align:left; padding:4px 8px; color:#0f0;">Overlap</th>
          </tr>
          ${DEBUG_CONDITIONS.map((c, i) => `
            <tr style="border-bottom:1px solid #222;">
              <td style="padding:4px 8px;">${i + 1}</td>
              <td style="padding:4px 8px;">${c.label}</td>
              <td style="padding:4px 8px;">${c.egress} deg</td>
              <td style="padding:4px 8px;">${c.overlap}</td>
            </tr>
          `).join('')}
        </table>
        <p>Each condition runs <strong>twice</strong>: precomputed then live (${DEBUG_CONDITIONS.length * 2} trials total).</p>
        <h3>Controls:</h3>
        <ul>
          <li><strong>Click red ball</strong> to start animation</li>
          <li><strong>Click green zone</strong> to make prediction</li>
          <li><strong>Press H</strong> to toggle the debug HUD overlay</li>
          <li><strong>Press any key</strong> to advance through info/feedback screens</li>
        </ul>
        <p>Open the browser console (F12) for detailed per-frame logging.</p>
        <p style="margin-top:20px; color:#888;">Press <strong>Space</strong> to begin.</p>
      </div>`,
    choices: [' '],
    data: { trial_part: 'debug_welcome' },
  });

  // ── Show score overlay ───────────────────────────────────────────────────
  timeline.push({
    type: jsPsychHtmlKeyboardResponse,
    stimulus: '',
    choices: [],
    trial_duration: 1,
    on_start: () => showScore(),
    data: { trial_part: 'score_show' },
  });

  // ── Build trial sequence ─────────────────────────────────────────────────
  // For each condition, run precomputed first, then live.
  // We use path 0 as the base path for all conditions. In live mode, the
  // egress/overlap parameters override the physics; in precomputed mode,
  // we replay whatever path was baked into the CSV (condition labels are
  // descriptive only for precomputed).

  // Assign path numbers — use paths 0 through 6 for the 7 conditions
  // to get some visual variety.
  const pathAssignments = [0, 1, 2, 3, 4, 5, 6];

  const totalTrials = DEBUG_CONDITIONS.length * 2;
  let trialCounter = 0;

  // Accumulator for the final summary table
  const trialResults = [];

  for (let ci = 0; ci < DEBUG_CONDITIONS.length; ci++) {
    const cond = DEBUG_CONDITIONS[ci];
    const pathNum = pathAssignments[ci];
    const pathData = paths[pathNum];
    const trialMeta = metadata[pathNum];
    const cueSizeA = trialMeta ? trialMeta.cueSizeA : CONFIG.CUE_SIZE_A;
    const cueSizeB = trialMeta ? trialMeta.cueSizeB : CONFIG.CUE_SIZE_B;

    // Run each condition in both modes
    for (const mode of ['precomputed', 'live']) {
      trialCounter++;
      const currentTrialNum = trialCounter;

      // ── Pre-trial info screen ──────────────────────────────────────────
      timeline.push({
        type: jsPsychHtmlKeyboardResponse,
        stimulus: `
          <div style="max-width:600px; margin:0 auto; text-align:center; padding:30px; color:#fff; background:#111; border-radius:8px; border:2px solid #0f0;">
            <h2 style="color:#0f0;">Trial ${currentTrialNum}/${totalTrials}</h2>
            <h3>${cond.label} &mdash; ${mode.toUpperCase()} mode</h3>
            <table style="border-collapse:collapse; margin:20px auto; text-align:left;">
              <tr><td style="padding:4px 12px; color:#888;">Condition:</td><td style="padding:4px 12px; font-weight:bold;">${cond.trial_type}</td></tr>
              <tr><td style="padding:4px 12px; color:#888;">Egress angle:</td><td style="padding:4px 12px;">${cond.egress} deg</td></tr>
              <tr><td style="padding:4px 12px; color:#888;">Overlap ratio:</td><td style="padding:4px 12px;">${cond.overlap}</td></tr>
              <tr><td style="padding:4px 12px; color:#888;">Physics mode:</td><td style="padding:4px 12px;">${mode}</td></tr>
              <tr><td style="padding:4px 12px; color:#888;">Path number:</td><td style="padding:4px 12px;">${pathNum}</td></tr>
              <tr><td style="padding:4px 12px; color:#888;">Ball sizes:</td><td style="padding:4px 12px;">A=${cueSizeA}, B=${cueSizeB}</td></tr>
            </table>
            <p style="color:#888; margin-top:20px;">Press <strong>Space</strong> to start this trial.</p>
            ${mode === 'live' ? '<p style="color:#ff0; font-size:0.85em;">LIVE: egress/overlap applied to engine entities</p>' : '<p style="color:#88f; font-size:0.85em;">PRECOMPUTED: replaying CSV path data (condition label is descriptive only)</p>'}
          </div>`,
        choices: [' '],
        on_start: () => {
          console.log(`\n=== TRIAL ${currentTrialNum}/${totalTrials}: ${cond.label} (${mode}) ===`);
          console.log(`  Path: ${pathNum}, Egress: ${cond.egress}, Overlap: ${cond.overlap}`);
        },
        data: {
          trial_part: 'debug_info',
          debug_trial_num: currentTrialNum,
          debug_condition: cond.label,
          debug_mode: mode,
        },
      });

      // ── Physics trial ──────────────────────────────────────────────────
      const trialNode = {
        type: PhysicsTrialPlugin,
        trial_index: pathNum,
        path_number: pathNum,
        path_data: pathData,
        cue_size_a: cueSizeA,
        cue_size_b: cueSizeB,
        ball_a_image: 'assets/ball_red.png',
        ball_b_image: 'assets/ball_blue.png',
        canvas_width: window.innerWidth,
        canvas_height: window.innerHeight,
        mode: mode,
        _debug_meta: {
          trial_type: cond.trial_type,
          egress: cond.egress,
          overlap: cond.overlap,
          trial_number: currentTrialNum,
          total_trials: totalTrials,
        },
        data: {
          trial_part: 'physics_trial',
          trial_index: pathNum,
          debug_trial_num: currentTrialNum,
          debug_condition: cond.label,
          debug_mode: mode,
          debug_egress: cond.egress,
          debug_overlap: cond.overlap,
        },
      };

      // Supply entity config for live mode with condition-specific egress/overlap
      if (mode === 'live') {
        const entities = {
          cubeA: {
            name: 'cubeA',
            diameter: cueSizeA,
            startX: pathData.ax[0] + 0.5,
            startY: pathData.ay[0] + 0.5,
            startVx: 0,
            startVy: 0.01,
            types: 'kinematic',
            egress: cond.egress,
            overlap: cond.overlap,
          },
          cubeB: {
            name: 'cubeB',
            diameter: cueSizeB,
            startX: pathData.bx[0] + 0.5,
            startY: pathData.by[0] + 0.5,
            startVx: 0,
            startVy: 0,
            types: 'kinematic',
            egress: cond.egress,
            overlap: cond.overlap,
          },
          boundary: { restitution: 0.95, catch_side: 'top' },
        };
        trialNode.entity_config = entities;

        // Store entity reference so debug loop can read positions
        // (The physics-trial plugin creates entities from entity_config,
        // so we will also try reading from the DOM-based approach.)
      }

      timeline.push(trialNode);

      // ── Feedback trial ─────────────────────────────────────────────────
      timeline.push(createFeedbackTrial(
        pathNum,
        trueEndpoints,
        paEndpoints,
        trialMeta?.feedbackBias ?? CONFIG.FEEDBACK.default_bias,
        jsPsych,
      ));

      // ── Post-trial summary screen ──────────────────────────────────────
      // Capture references for the closure
      const capturedTrialNum = currentTrialNum;
      const capturedCond = { ...cond };
      const capturedMode = mode;
      const capturedPathNum = pathNum;

      timeline.push({
        type: jsPsychHtmlKeyboardResponse,
        stimulus: () => {
          // Read the most recent physics trial and feedback trial data
          const physicsTrial = jsPsych.data.get()
            .filter({ trial_part: 'physics_trial', debug_trial_num: capturedTrialNum })
            .last(1).values()[0] || {};

          const feedbackTrial = jsPsych.data.get()
            .filter({ trial_part: 'feedback', trial_index: capturedPathNum })
            .last(1).values()[0] || {};

          const catchX = physicsTrial.catch_x;
          const catchY = physicsTrial.catch_y;
          const trueX = physicsTrial.true_endpoint_x;
          const trueY = physicsTrial.true_endpoint_y;
          const errorDist = (catchX != null && trueX != null)
            ? Math.sqrt((catchX - trueX) ** 2 + (catchY - trueY) ** 2).toFixed(4)
            : 'N/A';
          const points = feedbackTrial.points_earned ?? 'N/A';

          // Log to console
          console.log(`[DEBUG] Trial ${capturedTrialNum} SUMMARY:`);
          console.log(`  Condition: ${capturedCond.label} (${capturedMode})`);
          console.log(`  Catch position: (${catchX?.toFixed(4)}, ${catchY?.toFixed(4)})`);
          console.log(`  True endpoint:  (${trueX?.toFixed(4)}, ${trueY?.toFixed(4)})`);
          console.log(`  Error distance: ${errorDist}`);
          console.log(`  Points earned:  ${points}`);

          // Store for final summary
          trialResults.push({
            num: capturedTrialNum,
            label: capturedCond.label,
            type: capturedCond.trial_type,
            mode: capturedMode,
            egress: capturedCond.egress,
            overlap: capturedCond.overlap,
            path: capturedPathNum,
            catchX: catchX?.toFixed(4) ?? 'N/A',
            catchY: catchY?.toFixed(4) ?? 'N/A',
            trueX: trueX?.toFixed(4) ?? 'N/A',
            trueY: trueY?.toFixed(4) ?? 'N/A',
            error: errorDist,
            points: points,
          });

          return `
            <div style="max-width:700px; margin:0 auto; padding:20px; color:#fff; background:#111; border-radius:8px; border:1px solid #555;">
              <h2 style="color:#0f0;">Trial ${capturedTrialNum} Summary</h2>
              <h3>${capturedCond.label} &mdash; ${capturedMode.toUpperCase()}</h3>
              <table style="border-collapse:collapse; margin:15px auto; text-align:left; width:100%;">
                <tr style="border-bottom:1px solid #333;">
                  <td style="padding:6px 12px; color:#888;">Catch position:</td>
                  <td style="padding:6px 12px;">(${catchX?.toFixed(4) ?? 'N/A'}, ${catchY?.toFixed(4) ?? 'N/A'})</td>
                </tr>
                <tr style="border-bottom:1px solid #333;">
                  <td style="padding:6px 12px; color:#888;">True endpoint:</td>
                  <td style="padding:6px 12px;">(${trueX?.toFixed(4) ?? 'N/A'}, ${trueY?.toFixed(4) ?? 'N/A'})</td>
                </tr>
                <tr style="border-bottom:1px solid #333;">
                  <td style="padding:6px 12px; color:#888;">Error distance:</td>
                  <td style="padding:6px 12px; font-weight:bold; color:${errorDist !== 'N/A' && parseFloat(errorDist) < 0.1 ? '#0f0' : '#ff4444'};">${errorDist}</td>
                </tr>
                <tr style="border-bottom:1px solid #333;">
                  <td style="padding:6px 12px; color:#888;">Points earned:</td>
                  <td style="padding:6px 12px; font-weight:bold;">${points}</td>
                </tr>
                <tr style="border-bottom:1px solid #333;">
                  <td style="padding:6px 12px; color:#888;">Mode:</td>
                  <td style="padding:6px 12px;">${capturedMode}</td>
                </tr>
                <tr style="border-bottom:1px solid #333;">
                  <td style="padding:6px 12px; color:#888;">Egress / Overlap:</td>
                  <td style="padding:6px 12px;">${capturedCond.egress} deg / ${capturedCond.overlap}</td>
                </tr>
                <tr>
                  <td style="padding:6px 12px; color:#888;">Physics mode note:</td>
                  <td style="padding:6px 12px; font-size:0.85em; color:#888;">${capturedMode === 'precomputed' ? 'CSV replay — egress/overlap baked into path data' : 'JS engine — egress/overlap applied to entity params'}</td>
                </tr>
              </table>

              <div style="margin-top:15px; padding:10px; background:#1a1a1a; border-radius:4px; font-size:0.85em;">
                <strong style="color:#0f0;">Diagnostics:</strong>
                <ul style="margin:5px 0; padding-left:20px; color:#aaa;">
                  <li>Ball A launched: ${physicsTrial['mouse.clicked_name'] ? 'check console' : 'unknown'}</li>
                  <li>True endpoint recorded: ${trueX != null ? 'YES' : 'NO (check if ball reached catch zone)'}</li>
                  <li>Prediction recorded: ${catchX != null ? 'YES' : 'NO'}</li>
                  <li>Feedback endpoint: (${feedbackTrial.feedback_endpoint_x?.toFixed(4) ?? 'N/A'}, ${feedbackTrial.feedback_endpoint_y?.toFixed(4) ?? 'N/A'})</li>
                </ul>
              </div>

              <p style="color:#888; margin-top:15px; text-align:center;">Press <strong>Space</strong> to continue to next trial.</p>
            </div>`;
        },
        choices: [' '],
        data: {
          trial_part: 'debug_summary',
          debug_trial_num: capturedTrialNum,
        },
      });
    }
  }

  // ── Final summary table ────────────────────────────────────────────────────
  timeline.push({
    type: jsPsychHtmlKeyboardResponse,
    stimulus: () => {
      // Hide score overlay
      hideScore();

      const rows = trialResults.map(r => `
        <tr style="border-bottom:1px solid #333;">
          <td style="padding:4px 8px;">${r.num}</td>
          <td style="padding:4px 8px;">${r.label}</td>
          <td style="padding:4px 8px;">${r.mode}</td>
          <td style="padding:4px 8px;">${r.egress}</td>
          <td style="padding:4px 8px;">${r.overlap}</td>
          <td style="padding:4px 8px;">${r.path}</td>
          <td style="padding:4px 8px;">${r.catchX}, ${r.catchY}</td>
          <td style="padding:4px 8px;">${r.trueX}, ${r.trueY}</td>
          <td style="padding:4px 8px; font-weight:bold;">${r.error}</td>
          <td style="padding:4px 8px;">${r.points}</td>
        </tr>
      `).join('');

      console.log('\n=== FINAL SUMMARY ===');
      console.table(trialResults);

      return `
        <div style="max-width:1100px; margin:0 auto; padding:20px; color:#fff; background:#111; border-radius:8px; overflow-x:auto;">
          <h2 style="color:#0f0; text-align:center;">Debug Session Complete</h2>
          <p style="text-align:center; color:#aaa;">Total score: ${getTotal()} across ${getTrialCount()} scored trials</p>

          <table style="border-collapse:collapse; width:100%; margin:20px 0; font-size:0.85em;">
            <thead>
              <tr style="border-bottom:2px solid #0f0; color:#0f0;">
                <th style="padding:6px 8px; text-align:left;">#</th>
                <th style="padding:6px 8px; text-align:left;">Condition</th>
                <th style="padding:6px 8px; text-align:left;">Mode</th>
                <th style="padding:6px 8px; text-align:left;">Egress</th>
                <th style="padding:6px 8px; text-align:left;">Overlap</th>
                <th style="padding:6px 8px; text-align:left;">Path</th>
                <th style="padding:6px 8px; text-align:left;">Catch (x, y)</th>
                <th style="padding:6px 8px; text-align:left;">True EP (x, y)</th>
                <th style="padding:6px 8px; text-align:left;">Error</th>
                <th style="padding:6px 8px; text-align:left;">Points</th>
              </tr>
            </thead>
            <tbody>${rows}</tbody>
          </table>

          <div style="margin-top:20px; padding:15px; background:#1a1a1a; border-radius:4px;">
            <h3 style="color:#0f0;">What to check:</h3>
            <ul style="color:#aaa; line-height:1.8;">
              <li>Compare precomputed vs live for the same condition — are Ball B endpoints similar?</li>
              <li>Egress conditions: does Ball B trajectory deflect in the expected direction?</li>
              <li>Overlap conditions: does collision detection trigger earlier (0.75) or later (1.25)?</li>
              <li>Control: does Ball B move in a natural physics trajectory after collision?</li>
              <li>Check the browser console (F12) for per-frame ball positions during each trial.</li>
              <li>Feedback ghost ball should appear at the true endpoint location.</li>
            </ul>
          </div>

          <p style="color:#888; margin-top:20px; text-align:center;">Press <strong>Space</strong> to finish. Data will be logged to console.</p>
        </div>`;
    },
    choices: [' '],
    data: { trial_part: 'debug_final_summary' },
  });

  return timeline;
}

// ── Run the debug experiment ─────────────────────────────────────────────────
buildTimeline()
  .then((timeline) => {
    jsPsych.run(timeline);
  })
  .catch((err) => {
    console.error('Debug experiment failed to load:', err);
    document.body.innerHTML = `
      <div style="max-width:600px; margin:60px auto; font-family:sans-serif; color:#c00;">
        <h2>Debug experiment failed to load</h2>
        <p>${err.message}</p>
        <pre style="background:#f5f5f5; padding:12px; font-size:12px; overflow:auto;">${err.stack || ''}</pre>
        <p>Check that resources/reduced_paths.csv and resources/trial_metadata.csv exist.</p>
      </div>`;
  });
