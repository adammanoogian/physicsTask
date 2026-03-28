# Phase 3: Feedback & Reward - Research

**Researched:** 2026-03-28
**Domain:** jsPsych canvas plugin extension, true endpoint extraction, persistent DOM overlay
**Confidence:** HIGH

## Summary

Phase 3 adds a feedback visualization plugin and a scoring system to the existing jsPsych experiment. The codebase was thoroughly inspected. All findings are from direct source reading of the project itself plus jsPsych 8.2.3 internals.

The key finding is that `full_paths.csv` does not yet exist in `jspsych/resources/`. The Python `ExperimentRunner.save_results()` in `physicsTask/experiment/runner.py` already generates it alongside `reduced_paths.csv`, but it has not been placed in the jspsych resources folder. It must be generated and copied before precomputed feedback can work.

The true endpoint for a trial is Ball B's final position in centered `[-0.5, 0.5]` height-unit space. In `full_paths.csv` this is the value in the last non-NaN row of `path{n}_objB_x` / `path{n}_objB_y`. In live mode it is the position of Ball B at the frame where `collision_flag === 'catch'` (or the last frame if the engine runs to completion). The coordinate space matches everything else in the experiment: height units, origin at screen center, y+ up.

The recommended architecture is a new separate plugin file `jspsych/src/plugins/feedback-trial.js` plus a module `jspsych/src/utils/score-tracker.js`. The feedback plugin renders the ghost ball and error line on a fresh canvas using the same `normToPixel` helper already in `utils/coordinates.js`. The score overlay is a fixed-position `div` injected once into `document.body` by `score-tracker.js`, persisting across all jsPsych trials without being touched by jsPsych's `display_element.innerHTML = ""` cleanup cycle.

**Primary recommendation:** Build a standalone `feedback-trial.js` plugin (not an extension to the existing physics-trial plugin), with a separate `score-tracker.js` module that owns a persistent DOM overlay outside jsPsych's content element.

## Standard Stack

No new npm packages are required. All needed pieces are already present:

### Core (already installed)
| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| jspsych | 8.2.3 | Trial lifecycle, `finishTrial` | Already in project |
| papaparse | 5.5.3 | CSV parsing for `full_paths.csv` | Already used by `csv-loader.js` |

### Project utilities (already exist)
| Module | Path | Purpose |
|--------|------|---------|
| `normToPixel` | `src/utils/coordinates.js` | Convert norm coords to canvas pixels |
| `normSizeToPixel` | `src/utils/coordinates.js` | Convert size to pixels |
| `CONFIG` | `src/config.js` | Central constants, extend with feedback flags |

### No new dependencies
The canvas 2D API handles ghost ball and error line drawing. No animation library is needed — feedback is static until keypress.

**Installation:** None required.

## Architecture Patterns

### Recommended Project Structure
```
jspsych/
├── resources/
│   ├── reduced_paths.csv       # exists
│   ├── trial_metadata.csv      # exists
│   └── full_paths.csv          # MISSING — must be generated
├── src/
│   ├── config.js               # extend with feedback flags
│   ├── experiment.js           # wire feedback plugin into timeline
│   ├── plugins/
│   │   ├── physics-trial.js    # unchanged (Phase 1/2)
│   │   └── feedback-trial.js   # NEW — ghost ball + error line plugin
│   └── utils/
│       ├── coordinates.js      # unchanged
│       ├── csv-loader.js       # extend to load full_paths.csv
│       └── score-tracker.js    # NEW — persistent score overlay
```

### Pattern 1: Separate feedback plugin (not an extended physics plugin)

**What:** A new jsPsych plugin class `FeedbackTrialPlugin` in `feedback-trial.js`. It receives the true endpoint and participant's click as parameters, renders them on a canvas, waits for a keypress, then calls `finishTrial`.

**When to use:** Always. This is the correct pattern because:
- `physics-trial.js` calls `endTrial()` (which calls `finishTrial`) as soon as the catch zone is clicked. There is no hook inside the plugin to pause before `finishTrial`.
- A separate plugin node inserted in the timeline between the physics trial and confidence slider is the standard jsPsych pattern for inter-trial screens.
- jsPsych clears `display_element.innerHTML` between trials automatically (`cleanupTrial()` in `Trial.ts` line 163), so feedback canvas cleanup is automatic.

**Timeline slot:** In `experiment.js`, after each `trialNode` (PhysicsTrialPlugin) and before `createConfidenceSlider(i)`:
```javascript
// CURRENT (Phase 1/2):
timeline.push(trialNode);
timeline.push(createConfidenceSlider(i));

// PHASE 3:
timeline.push(trialNode);
if (CONFIG.FEEDBACK.enabled) {
  timeline.push(createFeedbackTrial(i));  // passes true_endpoint and trial index
}
timeline.push(createConfidenceSlider(i));
```

**How the true endpoint flows into the feedback trial:**

`createFeedbackTrial(i)` must read the participant's click result from the *previous* trial's data. In jsPsych 8.x, trial parameters can be functions that are evaluated at runtime:

```javascript
// Source: jsPsych 8 docs and src/timeline/Trial.ts
function createFeedbackTrial(trialIndex) {
  return {
    type: FeedbackTrialPlugin,
    trial_index: trialIndex,
    // jsPsych evaluates function parameters at runtime
    catch_x: () => jsPsych.data.get()
      .filter({ trial_part: 'physics_trial', trial_index: trialIndex })
      .last(1).values()[0]?.catch_x ?? 0,
    catch_y: () => jsPsych.data.get()
      .filter({ trial_part: 'physics_trial', trial_index: trialIndex })
      .last(1).values()[0]?.catch_y ?? 0,
    // true endpoint passed directly (preloaded from full_paths.csv)
    true_endpoint_x: trueEndpoints[trialIndex].x,
    true_endpoint_y: trueEndpoints[trialIndex].y,
    // dual-endpoint data (null when not in dual mode)
    pa_endpoint_x: CONFIG.FEEDBACK.dual_endpoint ? paEndpoints[trialIndex].x : null,
    pa_endpoint_y: CONFIG.FEEDBACK.dual_endpoint ? paEndpoints[trialIndex].y : null,
  };
}
```

### Pattern 2: True endpoint extraction from full_paths.csv

**Precomputed mode:**

`full_paths.csv` has identical column structure to `reduced_paths.csv`:
- Columns: `path{n}_objA_x`, `path{n}_objA_y`, `path{n}_objB_x`, `path{n}_objB_y`
- Rows: one per frame (120 rows — full simulation, not 300)
- Coordinate space: centered height units `[-0.5, 0.5]` (same as `reduced_paths.csv`)
- True endpoint of Ball B = last non-NaN entry in `path{n}_objB_x` / `path{n}_objB_y`

Note: `full_paths.csv` has 120 rows (full simulation), while `reduced_paths.csv` has 300 rows (padded with NaN after cutoff). The loadPaths function validates row count against `CONFIG.NUM_FRAMES` (300) and will warn for 120 rows. A separate `loadFullPaths` function should load it independently.

For dual-endpoint: Ball D (physics-aligned) endpoint = `path{n}_objD_x` / `path{n}_objD_y` last non-NaN row. The runner already computes and stores D_pos (the physics-aligned Ball B trajectory) in `full_paths.csv` as `path{n}_objC_x` (A-aligned) and `path{n}_objD_x` (B-aligned). Verify column names match runner output (runner uses `objA`/`objB` for PV and no explicit D columns in csv — see runner.py lines 782-794: only A and B, not C and D).

**IMPORTANT:** `save_results()` in runner.py (lines 783-793) saves only `A_pos` and `B_pos` (PV trajectories) to `full_paths.csv`. The `D_pos` (PA trajectory of Ball B) is NOT saved to `full_paths.csv`. For dual-endpoint display, a separate `full_paths_aligned.csv` or extra columns in `full_paths.csv` would need to be generated. This is a gap to flag (see Open Questions).

**Live mode:**

The true endpoint is already computed by the JS engine. Capture Ball B's position at the frame when `liveEntities[1].collision_flag === 'catch'` during the animation loop.

The physics-trial.js plugin currently does not return this. Options:
1. Add `true_endpoint_x` and `true_endpoint_y` to the `trialData` object in `endTrial()` — this requires access to the live entity state at catch time.
2. Re-run the engine in the feedback plugin (given the same entity_config). This is reliable but redundant computation.

Option 1 is preferred: capture the catch position in `animationLoop` when the PREDICTING transition fires and include it in the returned trial data. The feedback trial then reads it from `jsPsych.data`.

### Pattern 3: Persistent score overlay

**What:** A fixed-position `div` injected directly into `document.body` (not inside jsPsych's `display_element`). This survives jsPsych's `display_element.innerHTML = ""` cleanup between trials.

**Why `document.body`, not `display_element`:**

jsPsych's DOM structure is:
```
document.body
└── div.jspsych-display-element          ← display_element (passed to plugins)
    └── div.jspsych-content-wrapper
        └── div.jspsych-content          ← what plugins write to
```

Between trials, jsPsych calls `this.dependencies.getDisplayElement().innerHTML = ""` on the `jspsych-content` div, clearing all trial content. Anything inside `jspsych-content` is wiped. Anything attached to `document.body` directly is unaffected.

**Implementation pattern:**

```javascript
// score-tracker.js — creates overlay once on module load
const scoreDiv = document.createElement('div');
scoreDiv.id = 'score-overlay';
scoreDiv.style.cssText = `
  position: fixed;
  top: 16px;
  right: 20px;
  z-index: 9999;
  font-family: monospace;
  font-size: 14px;
  color: #ffffff;
  background: rgba(0,0,0,0.5);
  padding: 4px 10px;
  border-radius: 4px;
  pointer-events: none;
`;
document.body.appendChild(scoreDiv);

let cumulativeScore = 0;
let trialCount = 0;

export function updateScore(errorDistanceNorm) {
  // errorDistanceNorm in height units; scale to 0-100
  // Scaling: max error across screen is ~1.0 height units;
  // max(0, 100 - error * 100) gives 0 points at 1 unit error
  const points = Math.max(0, 100 - errorDistanceNorm * 100);
  cumulativeScore += Math.round(points);
  trialCount++;
  scoreDiv.textContent = `Score: ${cumulativeScore}`;
  return Math.round(points);
}

export function hideScore() {
  scoreDiv.style.display = 'none';
}

export function showScore() {
  scoreDiv.style.display = 'block';
}

export function getTotal() {
  return cumulativeScore;
}
```

**Config toggle:** Import and call `hideScore()` from `experiment.js` before `jsPsych.run()` when `CONFIG.FEEDBACK.score_display` is false.

### Pattern 4: FeedbackTrialPlugin structure

```javascript
// feedback-trial.js skeleton
class FeedbackTrialPlugin {
  static info = {
    name: 'feedback-trial',
    parameters: {
      trial_index:      { type: jsPsych.ParameterType.INT,    default: 0 },
      catch_x:          { type: jsPsych.ParameterType.FLOAT,  default: 0 },
      catch_y:          { type: jsPsych.ParameterType.FLOAT,  default: 0 },
      true_endpoint_x:  { type: jsPsych.ParameterType.FLOAT,  default: 0 },
      true_endpoint_y:  { type: jsPsych.ParameterType.FLOAT,  default: 0 },
      pa_endpoint_x:    { type: jsPsych.ParameterType.FLOAT,  default: null },
      pa_endpoint_y:    { type: jsPsych.ParameterType.FLOAT,  default: null },
      canvas_width:     { type: jsPsych.ParameterType.INT,    default: CONFIG.CANVAS_WIDTH },
      canvas_height:    { type: jsPsych.ParameterType.INT,    default: CONFIG.CANVAS_HEIGHT },
    },
  };

  trial(display_element, trial) {
    // 1. Clear display, create canvas (same as physics-trial.js)
    // 2. Draw black background + catch zone
    // 3. Draw error line from (catch_x, catch_y) to (true_endpoint_x, true_endpoint_y)
    // 4. Draw ghost ball (outlined circle) at (true_endpoint_x, true_endpoint_y)
    // 5. If dual-endpoint: draw second ghost ball at (pa_endpoint_x, pa_endpoint_y)
    // 6. Compute score, call updateScore() if enabled
    // 7. Wait for keypress → call finishTrial({ feedback_rt, points_earned })
  }
}
```

### Pattern 5: Config extension

Extend `CONFIG` in `config.js` with a `FEEDBACK` block:

```javascript
FEEDBACK: {
  enabled: true,              // master toggle
  score_display: true,        // show persistent score corner overlay
  dual_endpoint: false,       // show PA endpoint (debrief/training only)

  // Scoring
  score_max_per_trial: 100,   // points at zero error
  score_scale: 100,           // divisor: points = max(0, max - error * scale)

  // Visuals (Claude's discretion)
  ghost_ball_color: '#ffffff',
  ghost_ball_line_width: 2,
  error_line_color: '#ff8800',
  error_line_width: 2,
  pa_endpoint_color: '#aaaaaa',  // white/grey for physics-aligned
  pv_endpoint_color: '#4488ff',  // blue for physics-violating (dual mode)

  // Score overlay position
  score_corner: 'top-right',
},

// URLs
FULL_PATHS_CSV_URL: 'resources/full_paths.csv',
```

### Anti-Patterns to Avoid

- **Injecting score overlay into `display_element`:** jsPsych clears this between trials. The score disappears.
- **Extending physics-trial.js to handle feedback:** The plugin calls `finishTrial` immediately on catch-zone click. Adding a "wait for feedback" phase would require a new internal state and key listener that fights with the existing state machine. Cleaner as a separate plugin.
- **Using `on_finish` callback of physics trial to inject feedback into `display_element`:** By the time `on_finish` fires, jsPsych has already scheduled cleanup. The display element gets cleared before the user sees anything meaningful.
- **Reading `jsPsych.data` in a non-function parameter:** jsPsych evaluates static parameters at timeline-build time (before the trial runs), not at trial-run time. Any parameter that reads from `jsPsych.data` of a previous trial **must** be a function `() => jsPsych.data.get()...` so it is evaluated lazily.

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Ghost ball outline | Custom sprite/image | `canvas.arc()` + `ctx.stroke()` | Simple canvas primitive, no asset needed |
| Error line | SVG overlay | `canvas.moveTo()` + `canvas.lineTo()` + `ctx.stroke()` | Already using canvas; mixing SVG adds complexity |
| Score persistence across trials | Overriding jsPsych cleanup | Fixed-position `div` on `document.body` | Survives jsPsych's innerHTML cleanup naturally |
| CSV distance computation | Custom parser | PapaParse (already loaded) | Already handles NaN/null correctly in this project |
| True endpoint from live engine | Re-running simulation | Capture position at catch flag during animation loop | Already computed, just not currently stored |

**Key insight:** The catch zone is at a fixed y-coordinate (`CONFIG.CATCH_ZONE.y = 0.45`). All Ball B endpoints in this experiment land near that y. For scoring, only the x-distance matters (Ball B lands at the top zone, so y error is small/zero). But using full 2D distance is still correct and more general.

## Common Pitfalls

### Pitfall 1: full_paths.csv row count mismatch
**What goes wrong:** `csv-loader.js` validates row count against `CONFIG.NUM_FRAMES` (300). `full_paths.csv` has 120 rows (full simulation). A separate `loadFullPaths()` function must NOT reuse `loadPaths()` without adjusting the row count check, or it will warn on every experiment load.
**Why it happens:** `reduced_paths.csv` is padded to 300 rows with NaN; `full_paths.csv` has exactly as many rows as the simulation ran (120 by default in runner.py).
**How to avoid:** Write a dedicated `loadFullPaths(url)` that does not validate against `CONFIG.NUM_FRAMES`.

### Pitfall 2: True endpoint coordinate system
**What goes wrong:** `B_pos_final` in the Python batch data is in raw engine `[0, 1]` space. `full_paths.csv` stores the centered `[-0.5, 0.5]` space (runner.py line 548: `pos[0] - 0.5, pos[1] - 0.5` before writing to `full_paths.csv`). Mixing these up shifts the ghost ball by 0.5 units.
**How to avoid:** Always use the CSV data directly (already centered). Do not apply the `-0.5` offset again. Verified: `B_pos_final` centered = `[-0.119, 0.4375]` matches `last B_pos entry` from `full_paths.csv`.

### Pitfall 3: Function parameters in jsPsych timeline
**What goes wrong:** Writing `catch_x: jsPsych.data.get()...` as a static value — it evaluates at timeline-build time, before any trials have run, returning undefined.
**How to avoid:** Wrap in arrow function: `catch_x: () => jsPsych.data.get().filter({...}).last(1).values()[0]?.catch_x ?? 0`.

### Pitfall 4: jsPsych erases display_element between trials
**What goes wrong:** Score overlay placed inside `display_element` disappears between trials because jsPsych calls `getDisplayElement().innerHTML = ""` in `cleanupTrial()`.
**How to avoid:** Attach the score overlay to `document.body`, not `display_element`. Use `position: fixed` to keep it on screen regardless of scroll.

### Pitfall 5: Config toggles must not error when disabled
**What goes wrong:** If `CONFIG.FEEDBACK.enabled = false`, calling `updateScore()` or reading `true_endpoint_x` still runs. The feedback trial must not be inserted at all, not just skipped visually.
**How to avoid:** In `experiment.js`, gate `createFeedbackTrial()` insertions with `if (CONFIG.FEEDBACK.enabled)`. In `score-tracker.js`, check the config flag before creating the DOM node.

### Pitfall 6: Dual-endpoint data not in current full_paths.csv
**What goes wrong:** Assuming `full_paths.csv` contains `path{n}_objD_x` / `path{n}_objD_y` columns for the physics-aligned Ball B. It does not. Runner.py saves only `A_pos` (PV Ball A) and `B_pos` (PV Ball B) to `full_paths.csv`.
**How to avoid:** For dual-endpoint mode, a separate `full_paths_aligned.csv` (with C and D positions) must be generated, OR the full_paths.csv format must be extended. This only matters for debrief/training blocks. For now, dual-endpoint can be noted as requiring a second CSV file.

### Pitfall 7: Score overlay visible during non-trial screens
**What goes wrong:** The score overlay is visible during instruction screens, surveys, and fullscreen transitions since it is fixed on the body.
**How to avoid:** `score-tracker.js` exports `hideScore()` and `showScore()`. Call `hideScore()` before non-trial phases and `showScore()` before the main trial block. Alternatively, initialize as hidden and call `showScore()` only when the main block starts.

### Pitfall 8: jsPsych plugin trial() receives `display_element` which is `#jspsych-content`
**What goes wrong:** Code like `display_element.appendChild(scoreDiv)` places the score inside `#jspsych-content`, which gets cleared.
**How to avoid:** For the score overlay, use `document.body.appendChild(scoreDiv)` directly in `score-tracker.js`.

## Code Examples

### Ghost ball rendering (canvas 2D arc)
```javascript
// Source: MDN Canvas API / existing drawBall pattern in physics-trial.js
function drawGhostBall(ctx, normX, normY, radiusPx, color, lineWidth) {
  const { px, py } = normToPixel(normX, normY, cw, ch);
  ctx.beginPath();
  ctx.arc(px, py, radiusPx, 0, 2 * Math.PI);
  ctx.strokeStyle = color;
  ctx.lineWidth = lineWidth;
  ctx.stroke();
  // No ctx.fill() — outlined only
}
```

### Error line rendering
```javascript
// Source: MDN Canvas API
function drawErrorLine(ctx, fromNormX, fromNormY, toNormX, toNormY, color, lineWidth) {
  const from = normToPixel(fromNormX, fromNormY, cw, ch);
  const to   = normToPixel(toNormX, toNormY, cw, ch);
  ctx.beginPath();
  ctx.moveTo(from.px, from.py);
  ctx.lineTo(to.px, to.py);
  ctx.strokeStyle = color;
  ctx.lineWidth = lineWidth;
  ctx.stroke();
}
```

### Distance computation (height units)
```javascript
// Euclidean distance in height-unit space
function computeError(catchX, catchY, trueX, trueY) {
  const dx = catchX - trueX;
  const dy = catchY - trueY;
  return Math.sqrt(dx * dx + dy * dy);
}

// Score formula (user decision: max(0, 100 - error_scaled))
function computePoints(errorNorm, scale = 100) {
  return Math.max(0, Math.round(100 - errorNorm * scale));
}
```

### Lazy parameter reading from previous trial data
```javascript
// Source: jsPsych 8.x parameter function evaluation
function createFeedbackTrial(trialIndex, trueEndpoint) {
  return {
    type: FeedbackTrialPlugin,
    trial_index: trialIndex,
    // Evaluated at runtime, after physics trial has saved its data
    catch_x: () => {
      const trials = jsPsych.data.get()
        .filter({ trial_part: 'physics_trial', trial_index: trialIndex });
      return trials.last(1).values()[0]?.catch_x ?? 0;
    },
    catch_y: () => {
      const trials = jsPsych.data.get()
        .filter({ trial_part: 'physics_trial', trial_index: trialIndex });
      return trials.last(1).values()[0]?.catch_y ?? 0;
    },
    true_endpoint_x: trueEndpoint.x,
    true_endpoint_y: trueEndpoint.y,
    data: { trial_part: 'feedback', trial_index: trialIndex },
  };
}
```

### Loading full_paths.csv (dedicated loader, no row count validation)
```javascript
// In csv-loader.js — add this function alongside loadPaths()
export async function loadFullPaths(csvUrl) {
  const text = await fetchText(csvUrl);
  const result = Papa.parse(text, {
    header: true,
    dynamicTyping: true,
    skipEmptyLines: true,
  });
  if (!result.data || result.data.length === 0) {
    throw new Error(`CSV loader: empty full_paths.csv at "${csvUrl}"`);
  }
  // Do NOT validate against CONFIG.NUM_FRAMES — full_paths has 120 rows, not 300
  const fullPaths = {};
  for (let n = 0; n <= 80; n++) {
    fullPaths[n] = {
      ax: result.data.map(row => row[`path${n}_objA_x`]),
      ay: result.data.map(row => row[`path${n}_objA_y`]),
      bx: result.data.map(row => row[`path${n}_objB_x`]),
      by: result.data.map(row => row[`path${n}_objB_y`]),
    };
  }
  return fullPaths;
}

// Extract true endpoint (last non-NaN value)
export function extractTrueEndpoint(pathData) {
  const { bx, by } = pathData;
  for (let i = bx.length - 1; i >= 0; i--) {
    if (bx[i] !== null && !isNaN(bx[i])) {
      return { x: bx[i], y: by[i] };
    }
  }
  return { x: 0, y: 0 }; // fallback
}
```

### End-of-experiment summary (HTML keyboard response)
```javascript
// In experiment.js, before debrief survey
if (CONFIG.FEEDBACK.enabled) {
  timeline.push({
    type: jsPsychHtmlKeyboardResponse,
    stimulus: () => `
      <div style="text-align:center; padding:40px;">
        <h2>Your Score</h2>
        <p style="font-size:2em;">${getTotal()} points</p>
        <p>Across ${CONFIG.NUM_TRIALS} trials</p>
        <p>Press Space to continue.</p>
      </div>`,
    choices: [' '],
    data: { trial_part: 'score_summary' },
    on_start: () => hideScore(),  // hide corner overlay during summary
  });
}
```

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| jsPsych v6/v7 `on_finish` injection | jsPsych v8 trial lifecycle: `on_start`, `on_load`, `on_finish` | v8.0 | `on_load` fires after `trial()` sets up DOM; `on_finish` fires after `finishTrial` |
| `jsPsych.currentTrial()` | `jsPsych.data.get()` with filtering | v8.x | The v8 way to read previous trial data at runtime |

**Note on jsPsych v8 trial parameter functions:** In jsPsych 8.x, any trial parameter can be a function. jsPsych evaluates it just before calling `plugin.trial()`. This is the correct pattern for reading previous trial data into a subsequent trial's parameters.

## Open Questions

1. **Dual-endpoint PA data source**
   - What we know: `full_paths.csv` only contains PV (physics-violating) Ball B trajectory. The PA (physics-aligned) Ball D trajectory exists in `batch_data.npy` (`D_pos` key) but is not written to any CSV by the current runner.
   - What's unclear: Does a `full_paths_aligned.csv` need to be generated separately from `batch_data.npy`? Or should `runner.save_results()` be extended to write `objC`/`objD` columns?
   - Recommendation: For Phase 3, add a script or extend the runner to produce `full_paths_aligned.csv` with `path{n}_objD_x` / `path{n}_objD_y` columns. Dual-endpoint is gated to debrief/training so this only matters for that mode.

2. **Generating full_paths.csv for the existing trial set**
   - What we know: The Python runner can produce `full_paths.csv` from batch runs. The existing `reduced_paths.csv` was presumably generated from a batch run. The corresponding `batch_data.npy` or run configuration may or may not be available to regenerate.
   - What's unclear: Is there an existing batch run that produced `reduced_paths.csv` that can be re-run to get `full_paths.csv`?
   - Recommendation: Check if `batch_data.npy` or a config file exists elsewhere. If not, the run script needs to be identified and re-run. The planner should include a task: "Generate full_paths.csv from the same batch run that produced reduced_paths.csv and copy to jspsych/resources/".

3. **true_endpoint_y in precomputed mode**
   - What we know: All trials in the example data have `B_pos_final` with y ≈ 0.4375 (height units). This is very close to `CONFIG.CATCH_ZONE.y = 0.45`. The catch zone center is at y=0.45.
   - What's unclear: Whether there is meaningful y-variation in true endpoints across all 81 trials, or whether Ball B always lands at the same y (catch zone center). If y is constant, the ghost ball's x position carries all the meaningful information.
   - Recommendation: Check the first few rows of `full_paths.csv` once generated. This doesn't change the implementation — just affects whether the y-component of error distance matters for scoring.

4. **live mode true endpoint capture**
   - What we know: `physics-trial.js` currently discards the Ball B position at catch time. The animation loop transitions to PREDICTING when `liveEntities[1].collision_flag === 'catch'`, but does not store Ball B's last position.
   - Recommendation: Add `let trueBEndpointNorm = { x: null, y: null }` to the plugin state, capture it when transitioning to PREDICTING in live mode, and include it in `trialData` from `endTrial()`. The feedback trial then reads it from `jsPsych.data` via the lazy function parameter pattern.

## Sources

### Primary (HIGH confidence)
- Direct reading of `jspsych/src/plugins/physics-trial.js` — plugin structure, state machine, `endTrial` API, canvas coordinate system
- Direct reading of `jspsych/src/config.js` — coordinate constants, CATCH_ZONE definition
- Direct reading of `jspsych/src/experiment.js` — timeline assembly pattern, `createConfidenceSlider` pattern
- Direct reading of `jspsych/src/utils/coordinates.js` — `normToPixel`, coordinate system confirmed
- Direct reading of `jspsych/src/utils/csv-loader.js` — CSV loading pattern, PapaParse usage
- Direct reading of `jspsych/node_modules/jspsych/src/timeline/Trial.ts` — `executeTrial`, `cleanupTrial` (`display_element.innerHTML = ""`), `on_load`/`on_finish` lifecycle, parameter function evaluation
- Direct reading of `jspsych/node_modules/jspsych/src/JsPsych.ts` — DOM structure (`jspsych-display-element` → `jspsych-content-wrapper` → `jspsych-content`), `getDisplayElement()` vs `getDisplayContainerElement()`
- Direct reading of `physicsTask/experiment/runner.py` — `save_results()` confirms `full_paths.csv` format (columns `path{n}_objA_x` etc., centered `[-0.5,0.5]` space, 120 rows)
- Python inspection of `examples/example_batch_data.npy` — confirmed: `B_pos_final` centered = last entry of `B_pos` = catch frame position; `y ≈ 0.4375` height units

### Secondary (MEDIUM confidence)
- `jspsych/node_modules/jspsych/css/jspsych.css` inspection — `.jspsych-display-element` uses `display: flex`; `.jspsych-content` uses `text-align: center; margin: auto` — confirms `position: fixed` on body is the right approach for persistence

### Tertiary (LOW confidence)
- None

## Metadata

**Confidence breakdown:**
- True endpoint data: HIGH — verified by reading runner.py and inspecting example batch data directly
- full_paths.csv absence: HIGH — `find` confirmed no such file in jspsych/resources/
- Architecture (separate plugin): HIGH — based on reading Trial.ts `cleanupTrial()` which confirms display_element is cleared between trials
- Score overlay (fixed div on body): HIGH — confirmed by reading jsPsych DOM structure in JsPsych.ts
- Dual-endpoint PA data gap: HIGH — confirmed by reading runner.py `save_results()` which writes only A_pos and B_pos

**Research date:** 2026-03-28
**Valid until:** 2026-04-28 (stable jsPsych version, no fast-moving dependencies)
