/**
 * Experiment configuration constants.
 *
 * Coordinate system: PsychoPy "height" units — origin at screen center,
 * y+ up, scale normalised to screen height (1 unit = screen height).
 * All spatial constants below use this system unless noted.
 */

export const CONFIG = {
  // Canvas dimensions are set at runtime from window dimensions.
  // These placeholder values are overwritten by experiment.js before use.
  CANVAS_WIDTH: window.innerWidth,
  CANVAS_HEIGHT: window.innerHeight,

  // ----- Trial counts -----
  NUM_TRIALS: 81,
  NUM_FRAMES: 300,

  // ----- Ball sizes (height units) -----
  // Change these to resize balls. Catch zone height tracks BALL_DIAMETER.
  BALL_DIAMETER: 0.125,
  CUE_SIZE_A: 0.125,
  CUE_SIZE_B: 0.125,

  // ----- Catch zone (height units, center-based) -----
  // Rectangle at the bottom of the screen where predictions are made.
  // Height matches BALL_DIAMETER so the zone is one ball-height tall.
  // To change ball size everywhere: update BALL_DIAMETER, CUE_SIZE_A, CUE_SIZE_B.
  CATCH_ZONE: { x: 0, y: 0.45, w: 1.0, h: 0.125 }, // h should match BALL_DIAMETER

  // ----- Cue reminder messages -----
  // Shown as interstitial screens at these trial numbers (1-indexed).
  CUE_REMINDER_TRIALS: [10, 30, 50, 73],
  CUE_REMINDER_MESSAGES: {
    10: "Remember to predict where the *blue* ball will land. Hit 'space' to continue.",
    30: "Remember to respond quickly after the balls disappear. Hit 'space' to continue.",
    50: "You're almost finished. Hit 'space' to continue.",
    73: "Almost done! Hit 'space' to continue.",
  },

  // ----- Instruction gate -----
  // Maximum allowed failed comprehension attempts before forcing continuation.
  MAX_INSTRUCTION_ATTEMPTS: 3,

  // ----- Confidence slider -----
  // jsPsych html-slider-response casts step to INT, so we use min=0,
  // max=1000, step=1 for effectively continuous output. Labels are
  // evenly spaced along the track. Stored value is 0-1000; divide by
  // 250 to recover the original 0-4 scale (or by 200 for 0-5).
  CONFIDENCE_SLIDER: {
    min: 0,
    max: 1000,
    step: 1,
    start: 500,
    labels: ['not at all', 'a little', 'maybe', 'probably', 'yes'],
    prompt: 'Do you believe that the red ball caused the movement of the blue ball?',
  },

  // ----- Data resource URLs (relative to index.html) -----
  PATHS_CSV_URL: 'resources/reduced_paths.csv',
  METADATA_CSV_URL: 'resources/trial_metadata.csv',

  // ----- Physics mode -----
  // 'precomputed' = replay CSV paths (Phase 1 behavior)
  // 'live' = run JS engine per frame (Phase 2)
  PHYSICS_MODE: 'live',

  // ----- Feedback & scoring (Phase 3) -----
  FEEDBACK: {
    enabled: true,
    show_score: true,

    // Which endpoint to show as the "correct answer" ghost ball.
    // 'pv'     = physics-violating trajectory endpoint (manipulated Ball B from full_paths.csv)
    // 'pa'     = physics-aligned endpoint (true physics, requires full_paths_aligned.csv)
    // 'custom' = PV endpoint shifted by custom_endpoint_offset (for false-feedback studies)
    endpoint_mode: 'pv',

    // Offset applied to PV endpoint when endpoint_mode is 'custom' (height units).
    // Positive x = shift right, positive y = shift up.
    custom_endpoint_offset: { x: 0, y: 0 },

    // Scoring
    score_max_per_trial: 100,
    score_scale: 100,  // points = max(0, score_max - error * score_scale)

    // Streak bonuses
    streak_threshold: 0.15,   // error distance <= this counts as "close" for streak
    streak_bonus: 10,         // bonus points per consecutive close prediction

    // Visuals
    ghost_ball_color: '#ffffff',
    ghost_ball_line_width: 2,
    error_line_thresholds: [
      { max: 0.10, color: '#00ff00' },  // green — close
      { max: 0.25, color: '#ffcc00' },  // yellow — moderate
    ],
    error_line_color_far: '#ff4444',     // red — far (beyond last threshold)
    error_line_width: 2,
  },

  FULL_PATHS_CSV_URL: 'resources/full_paths.csv',

  // ----- Multi-object / distractor trials (Phase 4) -----
  MULTI_OBJECT: {
    enabled: true,
    block_mode: 'interleaved',
    distractor_color: '#888888',
    distractor_default_diameter: 0.125,
    distractor_default_density: 1.74,
    default_seed: 42,
    distractor_csv_url: null,
  },
};
