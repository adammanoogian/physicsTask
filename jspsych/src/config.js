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
  CUE_SIZE_A: 0.125,
  CUE_SIZE_B: 0.125,

  // ----- Catch zone (height units, center-based) -----
  // Rectangle at the bottom of the screen where predictions are made.
  CATCH_ZONE: { x: 0, y: 0.45, w: 1.0, h: 0.2 },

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
  CONFIDENCE_SLIDER: {
    min: 1,
    max: 5,
    step: 0.001,
    start: 3,
    labels: ['not at all', 'a little', 'maybe', 'probably', 'yes'],
    prompt: 'Do you believe that the red ball caused the movement of the blue ball?',
  },

  // ----- Data resource URLs (relative to index.html) -----
  PATHS_CSV_URL: 'resources/reduced_paths.csv',
  METADATA_CSV_URL: 'resources/trial_metadata.csv',
};
