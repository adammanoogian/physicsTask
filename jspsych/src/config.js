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
    // {mover}/{struck} resolve per arena mode from the *_color_name keys
    // below, so the question always matches the rendered ball colors.
    prompt_template: 'Do you believe that the {mover} ball caused the movement of the {struck} ball?',
  },

  // Human-readable ball color names for participant-facing text (rect mode).
  // Must match the ball PNG assets; disc mode uses DISC.*_color_name instead.
  BALL_A_COLOR_NAME: 'red',
  BALL_B_COLOR_NAME: 'blue',

  // ----- Data resource URLs (relative to index.html) -----
  PATHS_CSV_URL: 'resources/reduced_paths.csv',
  METADATA_CSV_URL: 'resources/trial_metadata.csv',

  // ----- Physics mode -----
  // 'precomputed' = replay CSV paths (Phase 1 behavior)
  // 'live' = run JS engine per frame (Phase 2)
  PHYSICS_MODE: 'live',

  // ----- Trial start mode (per arena mode) -----
  // How each trial's motion begins. Both values work in both arena modes;
  // the defaults reproduce the historical behaviour of each.
  //   'click' — balls frozen at frame 0 until the participant left-clicks
  //             the launcher ball (rect Ball A / disc moving ball).
  //   'auto'  — motion starts as soon as the trial screen appears
  //             (Long-style auto-play).
  // The drawn mode is logged per trial as `start_mode`. Instruction text
  // (Step 1) adapts automatically in both instruction blocks.
  TRIAL_START: {
    rect: 'click', // PsychoPy-matched default
    disc: 'auto',  // Long-matched default
  },

  // ----- Feedback & scoring (Phase 3 + Phase 5 bias manipulation) -----
  FEEDBACK: {
    enabled: true,
    show_score: true,

    // ── Phase 5 bias-scalar feedback ─────────────────────────────────────
    // Default bias when trial_metadata.csv has no feedback_bias column or
    // the value is blank. 0 = PV (reproduces Phase 3 behaviour). 1 = PA.
    // Real-valued, no clamping; bias < 0 or > 1 exaggerate/invert.
    // Per-trial overrides come from trial_metadata.csv:feedback_bias.
    default_bias: 0,

    // ── Runtime bias randomization ───────────────────────────────────────
    // When true, each participant gets a fresh stratified draw of bias
    // values over bias_range across their feedback trials (see
    // utils/bias-sampler.js), OVERRIDING trial_metadata.csv:feedback_bias.
    // The drawn value is logged per trial as feedback_bias. Default OFF:
    // the generic toolbox keeps metadata-driven bias; experiments opt in.
    bias_randomize: false,
    bias_range: [0, 0.25],
    bias_sampling: 'stratified',

    // ── Designed per-trial bias levels ───────────────────────────────────
    // When set (non-empty array), each feedback trial draws its bias from a
    // SHUFFLED CYCLE of these exact values (full coverage per cycle) — the
    // designed alternative to bias_randomize's stratified draws. Takes
    // precedence over bias_randomize (console warning if both are set) and
    // over trial_metadata.csv:feedback_bias. Works in both arena modes.
    bias_levels: null, // e.g. [0, 0.125, 0.25]

    // ── Bias reproducibility ─────────────────────────────────────────────
    // Seed for the bias assignment order (applies to BOTH bias_levels and
    // bias_randomize draws):
    //   null     = fresh random seed per participant (each gets their own
    //              assignment; the seed used is still logged on every data
    //              row as feedback_bias_seed, so any run is reconstructable)
    //   a number = fixed pseudorandom sequence — every participant sees the
    //              identical per-trial bias assignment.
    // Ground truth is always recoverable: feedback_bias is logged per trial
    // regardless of source.
    bias_seed: null,

    // ── Phase 5 reward target ────────────────────────────────────────────
    // Which endpoint distance is rewarded by score + streak.
    // 'displayed' = score against the bias-interpolated ghost ball (Phase 3 behaviour)
    // 'pv'        = always score against the physics-violating endpoint
    // 'pa'        = always score against the physics-aligned endpoint
    reward_target: 'displayed',

    // ── Scoring (unchanged from Phase 3) ────────────────────────────────
    score_max_per_trial: 100,
    score_scale: 100,
    streak_threshold: 0.15,
    streak_bonus: 10,

    // ── Visuals (unchanged from Phase 3) ────────────────────────────────
    ghost_ball_color: '#ffffff',
    ghost_ball_line_width: 2,
    error_line_thresholds: [
      { max: 0.10, color: '#00ff00' },
      { max: 0.25, color: '#ffcc00' },
    ],
    error_line_color_far: '#ff4444',
    error_line_width: 2,
  },

  FULL_PATHS_CSV_URL:         'resources/full_paths.csv',
  FULL_PATHS_ALIGNED_CSV_URL: 'resources/full_paths_aligned.csv',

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

  // ----- Arena mode (Phase 6) -----
  // Additive gate for the Phase 6 radial disc arena. 'rect' (default)
  // reproduces all existing validated behaviour byte-for-byte; 'disc'
  // enables the Long-style radial arena (see CONFIG.DISC / CONFIG.DVA below).
  ARENA_MODE: 'disc', // 'rect' (default, existing gravity task) | 'disc' (Long-style radial arena)

  // ----- Disc arena geometry, manipulations, and timing (Phase 6) -----
  // All values here are the disc-mode defaults; every knob is retunable
  // without code changes. Inert when ARENA_MODE !== 'disc'.
  DISC: {
    center: { x: 0, y: 0 }, // norm/height-units; arena centre = screen centre
    arena_radius: 0.4, // height units; fallback (Plan 06 may override from DVA)
    moving_ball_diameter: 0.06, // height units; fallback
    center_ball_base_diameter: 0.06, // height units; scaled by sqrt(k) at generation. Same as moving ball for now (equal size at k=1).
    mass_ratio_levels: [1], // equal mass/size for now; Long defaults were [3.375, 1, 0.422] (sqrt(k) scales center-ball size)
    target_collision_rate: 0.5, // drives the alpha-Gaussian sigma calibration
    collision_only: true, // true: resample alpha until every trial produces a struck-ball exit (misses excluded)
    min_alpha_deg: 0, // optional |alpha| floor (legacy; with struck-ball tracking head-on hits are fine — the hazard is GLANCING hits, handled by max_exit_frames)
    // Struck-ball exit budget (frames @60fps). collision_only resamples alpha
    // until the STRUCK CENTER BALL exits the arena within this many frames —
    // glancing hits transfer little momentum and leave it too slow (the
    // go-cue waits on exit capture). 300 = 5 s worst case.
    max_exit_frames: 300,
    // ── Per-trial manipulation levels ─────────────────────────────────────
    // Each is drawn via a shuffled cycle (full coverage per cycle length,
    // like mass_ratio_levels). All defaults are neutral/honest.
    //
    // Off-center impact angle (degrees). null = sample from the calibrated
    // alpha-Gaussian (target_collision_rate); an array (e.g. [-8, -4, 4, 8])
    // makes the off-center-ness an explicit design factor instead.
    alpha_levels_deg: null,
    // False-egress levels (degrees), applied to the STRUCK CENTER BALL: a
    // nonzero egress rotates its post-collision launch direction, so the
    // DISPLAYED exit is physics-VIOLATING (PV) while the egress-0 shadow
    // simulation supplies the physics-ALIGNED (PA) exit — the PV/PA pair
    // the feedback-bias interpolation needs. [0] = honest, PA == PV.
    egress_levels: [0], // e.g. [-25, 0, 25] to enable false egress
    // Contact-criterion levels, applied to the LAUNCHER (rect cubeA parity):
    // <1 = balls collide with a visible gap, >1 = visible interpenetration.
    overlap_levels: [1], // e.g. [0.75, 1, 1.25]
    // Temporal-gap levels (frames): both balls freeze at contact for N
    // frames before the struck ball launches (Michotte temporal gap).
    temporal_levels: [0], // e.g. [0, 10, 20]
    // Launcher mass overrides, DECOUPLED from size (rect `mass` condition
    // parity — violates size-mass congruence on purpose). null = launcher
    // mass stays at density*diameter^2.
    mass_levels: null, // e.g. [0.5, 1, 2]
    // Launcher speed factors (rect speed_factor parity): the trial's launch
    // speed is ball_speed * factor. [1] = constant speed for every trial.
    speed_levels: [1], // e.g. [0.75, 1, 1.5]
    num_spawn_positions: 12, // 30 deg apart
    spawn_jitter_deg: 5, // anti-adaptation jitter magnitude
    ball_speed: 0.01, // engine units/frame, constant-speed ballistic motion
    occlusion_ms: 1000, // PLACEHOLDER — needs tuning to Long's ~0.87s
    go_cue_delay_ms: 1000, // PLACEHOLDER — needs tuning; red->green delay after occlusion
    seed: 12345, // mulberry32 seed for runtime disc-trial generation
    num_trials: 24, // disc-block trial count; retunable
    rim_color_wait: '#cc0000', // red — clicks NOT accepted
    rim_color_go: '#00cc00', // green — go-cue, clicks accepted
    rim_line_width: 3,
    center_ball_color: '#ffffff',
    center_ball_color_name: 'white', // participant-facing name; keep in sync with center_ball_color
    moving_ball_color: '#4488ff',
    moving_ball_color_name: 'blue', // participant-facing name; keep in sync with moving_ball_color
    min_click_radius: 0.05, // height units; soft gate to avoid degenerate atan2 near centre
    // Rim-band click acceptance: null = legacy (any click beyond
    // min_click_radius is accepted and rim-projected); a number = clicks are
    // accepted ONLY within +/- this fraction of arena_radius around the rim
    // (e.g. 0.25 accepts 0.75R..1.25R), enforcing Long's click-ON-the-rim
    // response.
    rim_click_tolerance: null,
    // Show the disc instruction loop (instructions -> example trial ->
    // feedback -> slider -> continue/retry) before the main block. Mirrors
    // the rect instruction block; flip false to skip during rapid testing.
    show_instructions: true,
    // ----- Disc multi-object distractors (Phase 4 port) -----
    // Grey task-irrelevant balls drifting inside the arena. Seeded per trial
    // (seed_base + trial index) from a SEPARATE rng stream, so toggling
    // distractors never changes the main balls' seeded trajectories.
    // Distractors reflect off the rim (stay in the arena). When
    // collision_enabled is false (default, matches rect metadata default)
    // they pass through both task balls — pure visual clutter — and the
    // PV/PA shadow sims are unaffected; when true, edge-triggered elastic
    // collisions with the task balls are applied and the shadow sims
    // include the distractors so PA/PV stay exact.
    distractors: {
      enabled: true, // gated additionally by CONFIG.MULTI_OBJECT.enabled
      count: 2,
      diameter: 0.06, // same as task balls for now (matches equal-size choice)
      speed: 0.01, // engine units/frame, same scale as ball_speed
      collision_enabled: false,
      // Per-trial collision condition (rect trial_metadata.distractor_collision
      // parity): a shuffled cycle of booleans, e.g. [false, false, true] for
      // collision on 1/3 of trials. null = collision_enabled applies to every
      // trial. The drawn value is logged per trial as
      // distractor_collision_enabled, and the PV/PA shadow sims honour it.
      collision_levels: null,
      seed_base: 777,
    },

    // ── Phase 7: response mode + block sequencing ────────────────────────
    // 'estimation' (default) = existing continuous rim-click path, byte-
    // identical to Phase 6. 'discrimination' = Phase 7 discrete 2AFC against
    // a reference marker (see CONFIG.STAIRCASE below). A trial is EITHER
    // mode, never both (LOCKED — see 07-CONTEXT.md decision-consistent-bias
    // caution); block sequencing (below) is how both modes coexist across
    // a session without ever sharing a trial.
    response_mode: 'estimation',

    // null (default) = reproduce the existing single continuous 'estimation'
    // block exactly — no block machinery runs, nothing changes downstream.
    // When set, an ORDERED array of block descriptors, each:
    //   { mode: 'estimation'|'discrimination', trials: <int>, feedback: <bool> }
    // Discrimination-only, estimation-only, or a two-block sequence (Gu's
    // recommended discrete-baseline -> continuous-feedback design) are all
    // expressible. Blocks never mix modes within a single trial (LOCKED).
    blocks: null,

    // Short inward radial tick (reference marker) for discrimination trials
    // — NOT a full chord/diameter line and NOT an arc riding the rim
    // (LOCKED, user: a chord/arc lets participants visually track which
    // side the ball passed, turning a prediction into a tracking task).
    // tick_len is in height units (rendered inward from the rim at phi).
    // jitter_deg=0 = no anti-caching jitter by default; nonzero jitters the
    // presented phi at SCHEDULE time (not render time) so a fixed motor
    // response can't be cached trial-to-trial.
    reference: { tick_len: 0.08, color: '#ffcc00', jitter_deg: 0 },

    // 'time' (default) = existing wall-clock occlusion_ms behavior, byte-
    // identical to Phase 6. 'post_collision_frames' = occlude N frames AFTER
    // the collision resolves — the concrete N condition lever from
    // 07-CONTEXT.md (evidence-accumulation manipulation).
    occlusion_trigger: 'time',

    // N levels: frames of post-collision visible motion before occlusion,
    // used only when occlusion_trigger === 'post_collision_frames'. Drawn
    // via a shuffled cycle like every other *_levels knob (mass_ratio_levels
    // etc.). Single-element default is rng-neutral (no-op), matching the
    // Phase 6 idiom.
    visible_post_collision_frames_levels: [10],

    // Fraction-of-path occlusion (rect OCCLUSION.fraction analogue). When a
    // number in (0, 1], visible_post_collision_frames is computed PER TRIAL
    // as round(fraction * (exit_frame - collision_frame)) from the shadow
    // sim, so the occlusion point tracks ball_speed, speed_factor, and the
    // runtime arena radius (0.5 = occlude halfway between collision and the
    // rim). null = legacy behavior: draw from the levels cycle above. The
    // levels remain the fallback for trials without a simulated exit.
    occlusion_fraction: null,
  },

  // ----- Scenario abstraction (Phase 8) -----
  // Orthogonal to ARENA_MODE: ARENA_MODE selects the render/response surface
  // (rect vs disc); SCENARIO selects WHICH PHYSICS GENERATOR produces a
  // trial's entity_config (see jspsych/src/scenarios/registry.js). Additive
  // and inert at these defaults — 'michotte' reproduces today's rect
  // Michotte behaviour byte-for-byte; no existing code path reads these keys
  // yet (Plans 08-03/08-04 wire the registry into physics-trial.js).
  SCENARIO: 'michotte',

  // Per-scenario theta-knob level/config blocks, same shape convention as
  // CONFIG.DISC above (empty default). New scenarios (Phases 9-11) add their
  // own `*_levels` arrays + their own `seed` here, keyed by scenario id.
  SCENARIOS: {},

  // Ordered array of block descriptors { scenario, trials, feedback },
  // parallel to CONFIG.DISC.blocks. null (default) resolves in experiment.js
  // to exactly today's single implicit block (byte-for-byte), mirroring the
  // `CONFIG.DISC.blocks ?? [...]` precedent (07-06).
  SCENARIO_BLOCKS: null,

  // ----- Adaptive staircase / method-of-constant-stimuli (Phase 7) -----
  // Locates the per-condition point of subjective equality (PSE) for the
  // discrimination response mode above. Inert unless CONFIG.DISC.blocks
  // includes a 'discrimination' block. Every procedure/condition knob is a
  // CONFIG value per the toolbox mandate — no literal stimulus set, block
  // order, trial count, or condition list may be hardcoded downstream.
  STAIRCASE: {
    method: 'hybrid', // 'adaptive' | 'constant' | 'hybrid'
    rule: '1up1down', // target is 50% -> simple 1-up/1-down (no 2-down)
    start_offset_deg: null, // null = center on the PA<->PV midpoint per trial (egress/2). A number overrides.
    step_deg: 10, // initial staircase step
    step_halving_after: 1, // reversals between halvings (1 = halve every reversal, matching the prototype)
    min_step_deg: 1, // step floor
    max_reversals: 10, // convergence target
    pse_reversals: 6, // reversal window for the runtime PSE bracket
    constant_offsets_deg: [-21, -4, 0, 4, 21], // method-of-constant-stimuli offsets (Gu's set); relative to the PA<->PV midpoint
    hybrid_switch_reversals: 4, // hybrid: after this many reversals a cell switches adaptive->constant. Very high => pure adaptive.
    condition_axes: ['egress_deg', 'visible_post_collision_frames'], // trial FIELD names that define a condition cell (one interleaved PSE each). Config-supplied list, NOT hardcoded axes.
    response_keys: { cw: 'ArrowRight', ccw: 'ArrowLeft' }, // discrimination 2AFC keys (config-driven per the toolbox mandate)
    interleave: true, // interleave one staircase per condition cell within a discrimination block
    seed: 24680, // OWN mulberry32 stream (numeric=shared schedule for all participants; null=fresh per-participant, still logged). Decoupled from CONFIG.DISC.seed.
  },

  // ----- Degrees-of-visual-angle scaling (Phase 6) -----
  // Fallback viewing-distance/screen-width used when participant self-report
  // (demographics.json) is absent; used to size the disc arena in true DVA.
  DVA: {
    viewing_distance_mm: 600, // fallback when survey field absent
    screen_width_mm: 340, // fallback when survey field absent
    disc_dva: 14.5, // Long's disc subtends 14.5 deg; arena sized to this when DVA active
    use_dva_sizing: true, // true: derive arena_radius from disc_dva; false: use DISC.arena_radius literally
  },
};

// ----- Bouncing scenario config (Phase 9) -----
// Additive-only: CONFIG.SCENARIOS is declared as {} in the object literal
// above and is populated here via property assignment so that existing line
// is never touched — keeps this file's diff insertions-only and the Phase 8
// byte-diff regression gate (tests/scenario-regression.test.mjs) unaffected.
//
// DELIBERATE, DOCUMENTED generalization (see 09-RESEARCH.md Open Q1):
// Bouncing's gravity_mult knob + types:'dynamic' ball is a deliberate
// generalization beyond a strictly gravity-free Smith & Vul replication,
// mirroring the Phase 6 disc-arena precedent of extending past a literal
// paradigm port. Not a blocker.
CONFIG.SCENARIOS.bounce = {
  // Own seed for runtime bounce-trial generation — NEVER CONFIG.DISC.seed or
  // any other scenario's stream (Pitfall 4, decoupled seeded-rng streams).
  seed: 90310,

  // ── Per-trial manipulation levels (shuffled-cycle draws) ────────────────
  // Neutral single-element defaults are rng-neutral (no-op) until a
  // manipulation is explicitly enabled, matching the CONFIG.DISC idiom.
  restitution_mult_levels: [1], // e.g. [0.5, 0.75, 1]
  reflection_deg_levels: [0], // e.g. [-20, 0, 20]
  gravity_mult_levels: [1], // e.g. [0.5, 1, 2]

  // Bounce-count difficulty design factor (Smith & Vul precedent): how many
  // wall bounces the ground-truth (G) rollout produces DURING the occluded
  // window. Controlled via reject-and-resample on G's own count.
  bounce_count_levels: [0, 1, 2],

  // ── Base (unmultiplied) physics params ───────────────────────────────────
  // The generator's entity_config carries these BASE values verbatim; the
  // theta mults above are applied by simulateBounceTrial
  // (utils/bounce-physics.js) ONLY — never baked into entity_config
  // (double-application hazard).
  base_restitution: 0.75,
  base_gravity: 9.8,
  base_boundary_restitution: 0.75,

  // ── Ball/arena constants ─────────────────────────────────────────────────
  ball_diameter: 0.08,
  ball_start: { x: 0.5, y: 0.5, vx: 0.03, vy: 0.02 }, // engine [0,1] coords

  num_trials: 24, // bounce-block trial count; retunable

  // ── Occlusion (frame-index-gated, registry occlusion convention) ────────
  // occlusion_onset_frame = occlusion_onset_frames frames after trial start
  // — NEVER a live per-frame flag. This is the SAME window BNCE-05's
  // num_bounces/occluded_distance columns are computed over, and is
  // consumed verbatim by the live plugin (09-04) and the trial-node payload
  // (09-05). end_frame is the rollout's final/stop frame (max_frames).
  occlusion_onset_frames: 20,
  max_frames: 90,
};

// ----- Projectile / Falling scenario config (Phase 10) -----
// Additive-only, same technique as CONFIG.SCENARIOS.bounce above: property
// assignment AFTER the CONFIG object literal so config.js's git diff stays
// insertions-only (SCEN-07 byte-diff regression gate unaffected).
//
// theta-to-literature mapping is this project's OWN SYNTHESIS (MEDIUM
// confidence per research/FEATURES.md) — gravity_mult/drift_accel target
// McCloskey & Kaiser (1985, wrong-strength/straight-down gravity
// misconceptions) and McCloskey & Kohl (1983, curvilinear impetus / phantom
// horizontal force during occlusion), not a literal replication of either
// paper's exact stimulus parameters.
CONFIG.SCENARIOS.projectile = {
  seed: 71828,                 // OWN mulberry32 stream — never CONFIG.DISC.seed or any other scenario (Pitfall 4)
  // ── Per-trial manipulation levels (shuffled-cycle draws; neutral single-element defaults ship inert) ──
  gravity_mult_levels: [1],    // e.g. [0.5, 1, 2]  — wrong-strength gravity (McCloskey/Kaiser straight-down)
  drag_mult_levels:    [1],    // e.g. [1, 2, 4]    — exaggerated drag
  drift_accel_levels:  [0],    // e.g. [-0.002, 0, 0.002] engine vx units/frame — phantom horizontal force during occlusion (McCloskey & Kohl curvilinear impetus)
  // ── Base (unmultiplied) physics params — entity_config carries these verbatim; mults applied in simulateProjectileTrial ONLY ──
  base_gravity: 9.8,
  base_drag: 2.0,
  base_restitution: 0.75,
  // ── Ball / arena ──
  ball_diameter: 0.08,
  ball_start: { x: 0.2, y: 0.9, vx: 0.03, vy: 0.0 },  // horizontal launch near top, engine [0,1] coords — tune so it lands within max_frames
  ground_catch_side: 'down',   // Boundary catch_side for the ground plane (CollisionDetector bottom-catch)
  num_trials: 24,
  // ── Occlusion (frame-index-gated; cutoff_index === occlusion_onset_frame so drift manifests behind the occluder, PROJ-05) ──
  occlusion_onset_frames: 15,
  max_frames: 120,
};

// ----- Cross-scenario plausibility/naturalness ratings (research XDV-01) -----
// Global enable flag OFF by default — wiring the rating trial itself is
// 09-05 scope; this only lands the config surface (additive, inert).
CONFIG.XDV = {
  enabled: false,
  prompt_templates: {
    bounce: "Did the ball's bounce look physically plausible and natural?",
    projectile: "Did the object's fall look physically plausible and natural?",
  },
};
