# Disc-arena data schema & sports_perception integration

How the disc (radial-arena, `CONFIG.ARENA_MODE = 'disc'`) mode maps onto the
`../sports_perception` analysis pipeline, and which columns each trial row
carries. The disc schema is a **superset** of the rect schema the
sports_perception tidy build (`scripts/utils/data_utils.py::build_tidy_trials`)
consumes — its Euclidean machinery (`true_error_distance`, `points_true`, the
bias manipulation check in `04_main_analysis/02_analyze_task_performance.py`)
works on disc rows unchanged, while native circular metrics ride alongside.

## Trial semantics (Michotte launching)

The launcher (blue) strikes the resting center ball (white); the center ball
is knocked to the rim. **The trial endpoint is the STRUCK CENTER BALL's rim
exit** — participants predict where IT will exit, and all exit-angle columns
refer to it. Miss trials have no endpoint (excluded by `collision_only`);
glancing hits that leave the struck ball too slow to exit within
`CONFIG.DISC.max_exit_frames` are resampled at generation, and the live
trial falls back to the precomputed PV exit if capture ever times out.

## False feedback (bias) in disc mode

Same formula as rect, on angles instead of xy endpoints:

```
feedback_exit_angle = angleLerp(PV, PA, bias)     // wrap-safe
```

- **PV** (physics-violating, displayed) — the live simulation's exit angle.
  The manipulation is `CONFIG.DISC.egress_levels` (degrees): each trial draws
  one level via a shuffled cycle; a nonzero level rotates the STRUCK CENTER
  BALL's post-collision launch direction (`PhysicsEntity.egress`, rect cubeB
  parity). Because the struck ball starts at rest, PV − PA equals the egress
  angle exactly (clean symmetric manipulation).
- **PA** (physics-aligned) — a headless shadow simulation of the identical
  trial with the struck ball's egress forced to 0
  (`disc-physics.js::simulateDiscTrial`), run at generation time in
  `disc-trial-generator.js`. PA == PV when egress is 0.
- **bias** — per-trial. Sources, highest priority first:
  1. `CONFIG.FEEDBACK.bias_levels` — DESIGNED levels drawn via shuffled
     cycles (each consecutive block of `levels.length` trials contains every
     level exactly once);
  2. `CONFIG.FEEDBACK.bias_randomize` + `bias_range` — stratified draws
     (same `sampleFeedbackBias` sampler as rect / `sports_perception.simulation`);
  3. `CONFIG.FEEDBACK.default_bias`.
  Both runtime channels draw from one seeded rng: numeric
  `CONFIG.FEEDBACK.bias_seed` = identical assignment for every participant
  (pseudorandomized shared sequence); `null` = fresh per-participant seed.
  Either way every data row carries `feedback_bias_seed` +
  `feedback_bias_source` and each feedback trial logs its resolved
  `feedback_bias`, so the ground-truth assignment is always recoverable.
  The same resolver drives the rect branch (there, a null resolution falls
  back to `trial_metadata.csv:feedback_bias` before `default_bias`).
- **reward_target** (`displayed` | `pv` | `pa`) — dispatches which angle the
  score/streak is computed against, identical semantics to rect.

Knobs to enable the manipulation (all default-off / honest):

```js
CONFIG.DISC.egress_levels = [-25, 0, 25]; // PV/PA divergence source
CONFIG.FEEDBACK.bias_randomize = true;    // stratified per-participant bias
CONFIG.FEEDBACK.bias_range = [0, 0.25];
```

## Condition parameterization (per-trial shuffled cycles)

All the rect manipulation dimensions exist in disc mode, each as a levels
array in `CONFIG.DISC` drawn via a shuffled cycle (full coverage per cycle;
single-element defaults are rng-neutral). Placement follows rect's
`initial-conditions.js` conventions:

| knob | applies to | meaning |
|---|---|---|
| `alpha_levels_deg` (null) | launcher aim | explicit off-center impact angles; null = calibrated Gaussian sampling (`target_collision_rate`) |
| `egress_levels` ([0]) | struck ball | false-egress rotation of its launch direction (PV/PA source) |
| `overlap_levels` ([1]) | launcher | contact criterion: <1 collide-at-gap, >1 interpenetration |
| `temporal_levels` ([0]) | struck ball | frames both balls freeze at contact before launch (Michotte temporal gap; clean freeze, not rect's snap-back) |
| `mass_ratio_levels` ([1]) | struck ball | mass via sqrt(k)-scaled diameter — size+mass congruent (Long-style) |
| `mass_levels` (null) | launcher | explicit mass override DECOUPLED from size (rect `mass` parity) |
| `speed_levels` ([1]) | launcher | launch-speed factor: velocity = ball_speed × factor (rect `speed_factor` parity). Slow factors lengthen struck-ball exits — raise `max_exit_frames` if levels drop well below 1 |

## Multi-object distractors (Phase 4 port)

`CONFIG.DISC.distractors` (`enabled`, `count`, `diameter`, `speed`,
`collision_enabled`, `seed_base`; additionally gated by
`CONFIG.MULTI_OBJECT.enabled`): grey task-irrelevant balls drifting inside
the arena, reflecting off the rim (the disc analogue of rect's Boundary
walls). Seeded per trial (`seed_base + trial index`) from a rng stream
separate from the trial generator, so toggling distractors never changes the
main balls' trajectories. With `collision_enabled: false` (default) they pass
through the task balls — pure visual load, PV/PA sims unaffected. With
`true`, edge-triggered elastic collisions apply and the PV/PA shadow sims
include the distractors so the feedback angles stay exact.

`collision_levels` (default null) makes collision a PER-TRIAL condition
(rect `trial_metadata.distractor_collision` parity): a shuffled boolean
cycle, e.g. `[false, false, true]` for collision on 1/3 of trials,
overriding `collision_enabled`. The cycle is consumed even when distractors
are disabled, so toggling `enabled` never shifts the main rng stream. The
drawn value is logged per trial as `distractor_collision_enabled`.

## Instructions

`CONFIG.DISC.show_instructions` (default true) prepends the disc instruction
loop: instructions (softcoded ball-color names, distractor note when
enabled) → example trial (flagged `is_example`) → feedback → confidence
slider → continue/retry gate ('g'/Space continue, 'r' repeat, capped at
`CONFIG.MAX_INSTRUCTION_ATTEMPTS`). Mirrors the rect instruction block.

## Row schemas (jsPsych data)

Join key across all rows: **`task_trial`** (sports_perception's name) ==
`disc_trial_index` (0-based trial index within its block). Do NOT join on
`trial_index` — jsPsych overwrites it with its global trial counter.

**Multi-block join key (Phase 7, `CONFIG.DISC.blocks`):** once more than one
block runs (e.g. a discrimination block followed by an estimation block),
`task_trial` values REPEAT across blocks (block 0 trial 0, block 1 trial 0,
...). Every row — `physics_trial`, `feedback` (when present), and
`post_trial` (confidence slider) — carries `block_index` (0-based,
`CONFIG.DISC.blocks` sequencing; `0` on the single-block default). The
authoritative join key is therefore the PAIR **`(block_index, task_trial)`**,
not `task_trial` alone. On the `CONFIG.DISC.blocks === null` default path
`block_index` is always `0`, so this is a no-op for existing single-block
analyses.

### `trial_part: 'physics_trial'`

| column | meaning |
|---|---|
| `task_trial`, `disc_trial_index` | join key (identical values) |
| `predicted_exit_angle` | participant's rim click, atan2 radians |
| `ground_truth_exit_angle` | live-captured displayed (PV) exit of the STRUCK ball |
| `pv_exit_angle_precomputed` | shadow-sim PV exit — cross-check, equals live capture |
| `pa_exit_angle` | shadow-sim physics-aligned exit (struck-ball egress 0) |
| `catch_x`, `catch_y` | raw click position, norm/height units (rect-schema names) |
| `true_endpoint_x/y` | struck-ball PV exit as an xy rim point (rect-schema names) |
| `relative_angle_alpha` | off-center impact angle (radians; designed when alpha_levels_deg set) |
| `mass_ratio_k`, `egress_deg`, `overlap`, `temporal_frames`, `moving_mass`, `speed_factor` | condition levels this trial drew |
| `will_collide` | from the shadow simulation (exact) |
| `num_distractors`, `distractor_collision_enabled` | multi-object condition (0 / false when distractors off) |
| `is_example` | `true` on instruction-loop rows (example trial + its feedback/slider share `task_trial` 0 with the first main trial — exclude on this flag) |
| `spawn_index`, `spawn_jitter`, `arena_radius` | geometry/reproducibility |
| `collision_occurred` | live one-shot collision latch |
| `collision_ms`, `exit_capture_ms`, `go_cue_ms` | event latencies from trial start |
| `choice_rt` | go-cue → rim click, ms |
| `start_mode` | how motion began: `'auto'` (default, Long-style) or `'click'` (launcher-ball click-to-start; `CONFIG.TRIAL_START.disc`) — rect rows carry the same column from `CONFIG.TRIAL_START.rect` |
| `mode` (`'live'`), `arena_mode` (`'disc'`), `mouse.*` | schema compat / PsychoPy-style mouse arrays |

#### Discrimination-mode columns (Phase 7, `response_mode === 'discrimination'` only)

Extends (never replaces) the physics-trial row above. `predicted_exit_angle`
stays `null` (no rim click in this mode — the response is a keyboard 2AFC
against the reference tick). Runtime captures the raw choice/RT/correctness
only; NO MLE/DDM/meta-d'/psychometric-function fitting happens in JS — all
of that is offline Python analysis, driven by these columns.

| column | meaning |
|---|---|
| `response_mode` | `'estimation'` (default, existing continuous rim-click rows) or `'discrimination'` |
| `response_side` | participant's keyboard 2AFC choice, `'cw'` \| `'ccw'` (`CONFIG.STAIRCASE.response_keys`) |
| `reference_angle` | absolute reference-tick angle shown at the go-cue, radians |
| `reference_tick_len` | `CONFIG.DISC.reference.tick_len` at trial time, height units |
| `reference_jitter` | schedule-time jitter applied to the reference angle (degrees), from `staircase_meta.jitterDeg`; `null` if not staircase-driven |
| `correct` | wrap-safe side of `ground_truth_exit_angle` (the KNOWN DISPLAYED PV exit) relative to `reference_angle`, compared to `response_side` — for offline meta-d' only, no runtime feedback is given from this column |
| `staircase_id`, `condition_cell` | the condition-cell key (`staircase-bank.js`'s `cellKey`) this trial's staircase belongs to (identical values) |
| `staircase_step` | the staircase's offset (degrees) in effect for this trial (`staircase_meta.offsetDeg`) |
| `reversal_count` | staircase reversal count at this trial |
| `staircase_converged` | whether the staircase had reached `CONFIG.STAIRCASE.max_reversals` |
| `staircase_method` | `'adaptive'` \| `'constant'` — which regime resolved this trial (relevant for the `'hybrid'` method) |
| `staircase_seed` | `CONFIG.STAIRCASE.seed` in effect (own mulberry32 stream, decoupled from `CONFIG.DISC.seed`) |
| `staircase_source` | provenance tag from `staircase-bank.js` (e.g. which cycle/step produced this trial's offset) |
| `pse_bracket_deg` | the cell's current PSE estimate (from `pseBracket`/`CONFIG.STAIRCASE.pse_reversals`), for hybrid recentring / online monitoring |
| `visible_post_collision_frames` | the N level this trial drew (`CONFIG.DISC.visible_post_collision_frames_levels`); only meaningful when `occlusion_trigger === 'post_collision_frames'` |
| `occlusion_onset_frame` | frame count since collision at occlusion onset (`'post_collision_frames'` trigger); `0` under the default `'time'` trigger |
| `block_index` | 0-based index of the current estimation/discrimination block (`CONFIG.DISC.blocks` sequencing) |

**Offline susceptibility metric (PA bias).** The per-condition susceptibility is the PA bias of
the fitted PSE: `PA_bias = (PSE − PV) / (PA − PV)`, with **PV = `ground_truth_exit_angle`** (the
displayed physics-violating exit — the task ground truth — mapped to **0**) and **PA =
`pa_exit_angle`** (the physics-aligned Newtonian exit, mapped to **+1**). Signed (may fall
outside `[0, 1]` when the PSE overshoots an endpoint), wrap-safe. This is the angular analogue of
the sister repo `physics_dev` metric `error_normalized_catch = (response − PV) / (PA − PV)` —
keep that sign convention (0 = at the stimulus, positive = dragged toward the intuitive Newtonian
reference) when porting the offline PSE/DDM/meta-d' analysis. `utils/staircase.js::paBias()` uses
the identical formula for online monitoring.

### `trial_part: 'feedback'`

| column | meaning |
|---|---|
| `task_trial` | join key |
| `feedback_exit_angle` | displayed ghost angle = angleLerp(PV, PA, bias) |
| `circular_error`, `scoring_circular_error` | absolute angular errors (radians) vs displayed / reward_target |
| `signed_circular_error`, `signed_scoring_error` | wrap-safe signed versions (+ = counter-clockwise of target) |
| `displayed_distance`, `scoring_distance` | arc-length (radius × angle, height units) — same scale as rect distances, so `scoring.py::points_from_error_distance` applies |
| `catch_x/y` | prediction as an xy **rim point** (rim-projected, unlike the physics row's raw click) |
| `feedback_endpoint_x/y`, `pv_endpoint_x/y`, `pa_endpoint_x/y` | rim points, rect-schema names — feed the pipeline's bias manipulation check |
| `feedback_bias`, `reward_target`, `points_earned`, `feedback_rt` | identical to rect |

### `trial_part: 'post_trial'` (confidence slider)

Carries `task_trial`, `block_index` (Phase 7; `0` on the single-block
default), plus `slider.response` (1–5) and `slider.rt` (s).
Note: sports_perception's tidy build filters `trial_part == 'confidence_slider'`
for its own slider rows — when porting the disc module there, either use that
repo's slider builder or relabel this row's `trial_part`.

## Porting checklist for sports_perception

1. Copy `src/utils/{disc-physics,disc-geometry,disc-trial-generator,angular,dva}.js`,
   `src/plugins/disc-arena.js`, and the disc branches of
   `physics-trial.js` / `feedback-trial.js` / `experiment.js` (both repos
   share the same ported engine under `src/engine/`).
2. Set `ARENA_MODE: 'disc'` and the `CONFIG.DISC` / `CONFIG.DVA` blocks.
3. Design-level columns (`half`, `condition_type`, `trial_number_in_half`)
   come from that repo's timeline `data:` blocks, as they do for rect.
4. Angular analogue of `points_true`: recompute points from
   `angularError(predicted_exit_angle, ground_truth_exit_angle) * arena_radius`
   with `scoring.py::points_from_error_distance` — this is the disc
   counterpart of the Euclidean click→true-endpoint recomputation (arc length
   vs chord differ by <1% below ~30° error; pick one and use it for both
   `points_earned` parity checks and `points_true`).
