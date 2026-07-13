# Disc-arena data schema & sports_perception integration

How the disc (radial-arena, `CONFIG.ARENA_MODE = 'disc'`) mode maps onto the
`../sports_perception` analysis pipeline, and which columns each trial row
carries. The disc schema is a **superset** of the rect schema the
sports_perception tidy build (`scripts/utils/data_utils.py::build_tidy_trials`)
consumes — its Euclidean machinery (`true_error_distance`, `points_true`, the
bias manipulation check in `04_main_analysis/02_analyze_task_performance.py`)
works on disc rows unchanged, while native circular metrics ride alongside.

## False feedback (bias) in disc mode

Same formula as rect, on angles instead of xy endpoints:

```
feedback_exit_angle = angleLerp(PV, PA, bias)     // wrap-safe
```

- **PV** (physics-violating, displayed) — the live simulation's exit angle.
  The manipulation is `CONFIG.DISC.egress_levels` (degrees): each trial draws
  one level via a shuffled cycle; a nonzero level rotates the moving ball's
  post-collision velocity delta (`PhysicsEntity.egress`, solver semantics).
- **PA** (physics-aligned) — a headless shadow simulation of the identical
  trial with egress forced to 0 (`disc-physics.js::simulateDiscTrial`), run
  at generation time in `disc-trial-generator.js`. PA == PV when egress is 0.
- **bias** — per-trial. Sources, highest priority first: runtime stratified
  randomization (`CONFIG.FEEDBACK.bias_randomize` + `bias_range`, same
  `sampleFeedbackBias` sampler as rect / `sports_perception.simulation`),
  else `CONFIG.FEEDBACK.default_bias`.
- **reward_target** (`displayed` | `pv` | `pa`) — dispatches which angle the
  score/streak is computed against, identical semantics to rect.

Knobs to enable the manipulation (all default-off / honest):

```js
CONFIG.DISC.egress_levels = [-25, 0, 25]; // PV/PA divergence source
CONFIG.FEEDBACK.bias_randomize = true;    // stratified per-participant bias
CONFIG.FEEDBACK.bias_range = [0, 0.25];
```

## Row schemas (jsPsych data)

Join key across all rows: **`task_trial`** (sports_perception's name) ==
`disc_trial_index` (0-based block index). Do NOT join on `trial_index` —
jsPsych overwrites it with its global trial counter.

### `trial_part: 'physics_trial'`

| column | meaning |
|---|---|
| `task_trial`, `disc_trial_index` | join key (identical values) |
| `predicted_exit_angle` | participant's rim click, atan2 radians |
| `ground_truth_exit_angle` | live-captured displayed (PV) exit angle |
| `pv_exit_angle_precomputed` | shadow-sim PV exit — cross-check, equals live capture |
| `pa_exit_angle` | shadow-sim physics-aligned exit (egress 0) |
| `catch_x`, `catch_y` | raw click position, norm/height units (rect-schema names) |
| `true_endpoint_x/y` | PV exit as an xy rim point (rect-schema names) |
| `relative_angle_alpha` | impact-parameter angle (radians) |
| `mass_ratio_k`, `egress_deg`, `will_collide` | design factors (will_collide from simulation) |
| `spawn_index`, `spawn_jitter`, `arena_radius` | geometry/reproducibility |
| `collision_occurred` | live one-shot collision latch |
| `collision_ms`, `exit_capture_ms`, `go_cue_ms` | event latencies from trial start |
| `choice_rt` | go-cue → rim click, ms |
| `mode` (`'live'`), `arena_mode` (`'disc'`), `mouse.*` | schema compat / PsychoPy-style mouse arrays |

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

Carries `task_trial` plus `slider.response` (1–5) and `slider.rt` (s).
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
