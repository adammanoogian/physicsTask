# Phase 1: Precomputed Paths - Research

**Researched:** 2026-03-27
**Domain:** jsPsych 7/8 canvas experiment replicating PsychoPy physics task
**Confidence:** HIGH (primary sources: PsychoPy source code, real participant CSV data, jsPsych official docs)

---

## Summary

This phase replicates a PsychoPy physics collision prediction experiment in jsPsych. The reference implementation lives at `C:\Users\aman0087\Documents\Github\physics_v4`. The experiment shows two balls (red objA, blue objB) colliding, then asks participants to click where they predict objB will land in a green catch zone, then rates confidence with a slider.

The PsychoPy experiment uses `height` units — coordinates normalized to screen height, origin at center, y-axis pointing up. All CSV path data is in this coordinate space. The jsPsych canvas plugin must implement the same coordinate system to replay paths faithfully.

The data schema is fully known from real participant CSVs. The analysis pipeline (`S01_01_extract_raw_data.py`) reads exactly these columns: `PhysicsBlock.thisTrialN`, `PhysicsBlock.thisN`, `path_number`, `mouse.x`, `mouse.y`, `mouse.leftButton`, `mouse.midButton`, `mouse.rightButton`, `mouse.time`, `mouse.clicked_name`, `slider.response`, `slider.rt`. All mouse arrays are JSON arrays with one entry per frame.

**Primary recommendation:** Use jsPsych 8 (latest: 8.2.3) with a custom canvas plugin for physics trials, `@jspsych/plugin-survey` for SurveyJS JSON surveys, and `@jspsych/plugin-html-slider-response` for post-trial confidence. Build a standalone `jspsych/` directory under the repo root.

---

## Standard Stack

### Core

| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| jspsych | 8.2.3 | Core experiment framework | Latest stable; plugin API compatible with v7 custom plugins after minor migration |
| @jspsych/plugin-survey | latest | SurveyJS JSON survey wrapper | Direct copy of existing PsychoPy .json survey files |
| @jspsych/plugin-html-slider-response | latest | Post-trial confidence slider | Built-in `require_movement`, min/max/start params |
| @jspsych/plugin-preload | latest | Preload ball PNGs before trials | Prevents image flash on first render |
| @jspsych/plugin-fullscreen | latest | Enter fullscreen on experiment start | Matches PsychoPy fullscreen behavior |
| @jspsych/plugin-html-keyboard-response | latest | Instruction screens, cue reminders | Standard text + keypress wait |
| papaparse | 5.x | Parse reduced_paths.csv in-browser | Robust CSV parsing, NaN-safe, widely used |

### Supporting

| Library | Version | Purpose | When to Use |
|---------|---------|---------|-------------|
| http-server (devDependency) | latest | Local development server | `npm run serve` for testing |
| @jspsych/plugin-survey-html-form | latest | Fallback if SurveyJS JSON fails | Should not be needed — JSON files are already SurveyJS format |

### Alternatives Considered

| Instead of | Could Use | Tradeoff |
|------------|-----------|----------|
| Custom canvas plugin | jspsych-psychophysics | jspsych-psychophysics is a contrib plugin with rAF sync built in, but adds dependency and may not give per-frame mouse recording in the exact PsychoPy format. Custom plugin is more explicit. |
| papaparse | fetch + manual CSV split | PapaParse handles edge cases (quoted fields, NaN values) reliably |
| jsPsych 8 | jsPsych 7.3 | v8 is current; migration is small (see State of the Art). Roadmap says "7.x" but 8.x is fully compatible for this use case |

**Installation:**
```bash
cd jspsych/
npm init -y
npm install jspsych @jspsych/plugin-survey @jspsych/plugin-html-slider-response @jspsych/plugin-preload @jspsych/plugin-fullscreen @jspsych/plugin-html-keyboard-response papaparse
npm install --save-dev http-server
```

---

## Architecture Patterns

### Recommended Project Structure

```
jspsych/
├── index.html              # Experiment entry point
├── package.json            # NPM dependencies
├── config.js               # Experiment config (trial count, cue positions, etc.)
├── experiment.js           # Main timeline assembly
├── plugins/
│   └── physics-trial.js    # Custom canvas plugin (TRIAL-01, TRIAL-02, TRIAL-03)
├── utils/
│   ├── coordinates.js      # normToPixel, pixelToNorm, normSizeToPixel
│   └── csv-loader.js       # Load + index reduced_paths.csv, trial_metadata.csv
├── surveys/                # SurveyJS JSON files (copied from physics_v4/scales/)
│   ├── participant_information_sheet.json
│   ├── consent_form.json
│   ├── demographics.json
│   ├── peters_delusion_inventory.json
│   ├── spq_bru.json
│   ├── cardiff_anomolous_perceptual_experiences.json
│   └── debrief.json
└── assets/
    ├── ball_red.png         # Copied from physics_v4/
    └── ball_blue.png        # Copied from physics_v4/
```

The CSV files live in the Python package (`physicsTask/`) and should be served from there, or copied to `jspsych/assets/` for standalone deployment.

### Pattern 1: Custom jsPsych Plugin (Class API)

**What:** A JavaScript class that implements a single trial. Required interface: constructor(jsPsych), trial(display_element, trial_params), static info property.

**When to use:** For the physics trial — canvas drawing, rAF animation, custom mouse tracking.

```javascript
// Source: https://www.jspsych.org/7.3/developers/plugin-development/
class PhysicsTrialPlugin {
  static info = {
    name: 'physics-trial',
    parameters: {
      path_ax: { type: jsPsych.ParameterType.OBJECT, default: [] },
      path_ay: { type: jsPsych.ParameterType.OBJECT, default: [] },
      path_bx: { type: jsPsych.ParameterType.OBJECT, default: [] },
      path_by: { type: jsPsych.ParameterType.OBJECT, default: [] },
      cue_size_a: { type: jsPsych.ParameterType.FLOAT, default: 0.125 },
      cue_size_b: { type: jsPsych.ParameterType.FLOAT, default: 0.125 },
      path_number: { type: jsPsych.ParameterType.INT, default: 0 },
    }
  };

  constructor(jsPsych) { this.jsPsych = jsPsych; }

  trial(display_element, trial) {
    // Build canvas, run rAF loop, collect mouse data
    // Call this.jsPsych.finishTrial(data) to end
  }
}
```

### Pattern 2: PsychoPy Height-Unit to Canvas Pixel Conversion

**What:** PsychoPy `height` units have origin at center, y+ up, scale = screen height. A value of 0.5 is half the screen height. Canvas has origin top-left, y+ down.

**Conversion formula (verified from PsychoPy docs and coordinate values in reduced_paths.csv):**
```javascript
// Source: https://www.psychopy.org/general/units.html + manual verification
// PsychoPy height unit range: x in [-aspectRatio/2, +aspectRatio/2], y in [-0.5, +0.5]
// Canvas pixel range: [0, canvasWidth] x [0, canvasHeight]
function normToPixel(normX, normY, canvasWidth, canvasHeight) {
  const px = (normX + (canvasWidth / canvasHeight) / 2) * canvasHeight;
  const py = (0.5 - normY) * canvasHeight;   // y-axis flipped
  return { px, py };
}

function pixelToNorm(px, py, canvasWidth, canvasHeight) {
  const normX = px / canvasHeight - (canvasWidth / canvasHeight) / 2;
  const normY = 0.5 - py / canvasHeight;
  return { normX, normY };
}

function normSizeToPixel(normSize, canvasHeight) {
  return normSize * canvasHeight;
}
```

**Verification:** From real participant data, catch_zone clicks fall at y~0.41 (height units). The catch zone is at pos=(0, 0.45) with height=0.2, so valid range is [0.35, 0.55]. This confirms y=0.41 is correctly inside the zone.

### Pattern 3: CSV Structure and Path Indexing

**What:** `reduced_paths.csv` has 300 data rows + 1 header. Each row is one animation frame. Columns are named `path{N}_objA_x`, `path{N}_objA_y`, `path{N}_objB_x`, `path{N}_objB_y` for N in 0..80 (81 trials).

**Key insight:** Each row is a single frame. A trial's animation data is one column of 300 floats read top-to-bottom. `0.0` at coordinates indicates the object is at the collision/start point; `NaN` (or blank) indicates occlusion (ball hidden during that frame).

```javascript
// Source: direct inspection of reduced_paths.csv
// Load and index paths
async function loadPaths(csvUrl) {
  const response = await fetch(csvUrl);
  const text = await response.text();
  const result = Papa.parse(text, { header: true, dynamicTyping: true });

  // Build per-trial arrays: paths[trialN] = { ax:[], ay:[], bx:[], by:[] }
  const paths = {};
  for (let n = 0; n <= 80; n++) {
    paths[n] = {
      ax: result.data.map(row => row[`path${n}_objA_x`]),
      ay: result.data.map(row => row[`path${n}_objA_y`]),
      bx: result.data.map(row => row[`path${n}_objB_x`]),
      by: result.data.map(row => row[`path${n}_objB_y`]),
    };
  }
  return paths;
}
```

**trial_metadata.csv** has columns: `path_number`, `original_trial`, `cueSizeA`, `cueSizeB`. All 81 trials have `cueSizeA = 0.125`, `cueSizeB = 0.125` (from inspection of real participant data showing `cueSizeA: 0.125, cueSizeB: 0.125` across all trials).

### Pattern 4: Trial Interaction State Machine

**What:** The PsychoPy trial has two phases separated by objA click. Before click: balls are frozen at initial position (frame 0). After click: animation advances frame by frame at 60fps. When frames run out: balls disappear (hidden), catch zone becomes clickable. Catch zone click records prediction and ends trial.

```javascript
// Source: physics_v4_lastrun.py lines 2143-2176
// State machine for trial
let routineTrigger = false;  // becomes true on objA click
let triggered_frameN = 0;    // animation frame counter

// Each rAF frame:
if (!routineTrigger) {
  // Hold at initial position (frame 0)
  drawBalls(paths[trialN].ax[0], paths[trialN].ay[0],
            paths[trialN].bx[0], paths[trialN].by[0]);
} else {
  try {
    const ax = paths[trialN].ax[triggered_frameN];
    const ay = paths[trialN].ay[triggered_frameN];
    const bx = paths[trialN].bx[triggered_frameN];
    const by = paths[trialN].by[triggered_frameN];
    drawBalls(ax, ay, bx, by);
    triggered_frameN++;
  } catch (e) {
    // Frame index exceeded — hide balls, catch zone clickable
    hideBalls();
  }
}
```

**Important:** `mouse.clicked_name` array in PsychoPy contains string names of objects under cursor each frame: `'objA'`, `'objB'`, `'catch_zone'`, `'slider'`, or `null`. The jsPsych plugin must perform hit-testing every frame to replicate this column.

### Pattern 5: Per-Frame Mouse Recording Format

**What:** PsychoPy records `mouse.x`, `mouse.y`, `mouse.leftButton`, `mouse.midButton`, `mouse.rightButton`, `mouse.time`, `mouse.clicked_name` as JSON arrays (one value per frame). Arrays run from trial start to catch zone click (inclusive).

From real data (trial 0): 248 frames at ~142fps monitor (variable). Mouse time starts at ~0.0002s and increments ~0.007-0.011s per frame. Prediction click is the last frame with `leftButton=1`.

```javascript
// Per-frame recording pattern
const mouseData = { x: [], y: [], leftButton: [], midButton: [],
                    rightButton: [], time: [], clicked_name: [] };
const startTime = performance.now();

// In rAF callback:
const pos = getMouseCanvasPosition(event);
const normPos = pixelToNorm(pos.px, pos.py, canvas.width, canvas.height);
mouseData.x.push(normPos.normX);
mouseData.y.push(normPos.normY);
mouseData.leftButton.push(isLeftDown ? 1 : 0);
mouseData.midButton.push(0);
mouseData.rightButton.push(0);
mouseData.time.push((performance.now() - startTime) / 1000);
mouseData.clicked_name.push(getClickedName(normPos));  // hit-test function
```

### Pattern 6: SurveyJS JSON Direct Use

**What:** Survey JSON files in `physics_v4/scales/` already use SurveyJS `pages` + `elements` format. Pass directly to `@jspsych/plugin-survey`'s `survey_json` parameter.

```javascript
// Source: https://www.jspsych.org/v7/plugins/survey/
import consentJson from './surveys/consent_form.json' assert { type: 'json' };

const consentTrial = {
  type: jsPsychSurvey,
  survey_json: consentJson,
  data: { trial_part: 'consent' }
};
```

**Survey output columns:** The jsPsych survey plugin produces `response` object with question names as keys. The PsychoPy CSVs show columns like `consent.block_1/consent_checkboxes`, `demographics.block_1/age`, `pdi.block_1/q1`, etc. The jsPsych survey output will use the SurveyJS `name` fields — match these to PsychoPy column naming in the data saving step.

### Pattern 7: Instruction Loop (up to 3 repetitions)

**What:** PsychoPy `ex_loop` runs up to 3 times. On "g" or space, `ex_loop.finished = True` exits early. On "r", loop continues. jsPsych equivalent uses `loop_function` with external counter.

```javascript
// Source: https://www.jspsych.org/7.0/overview/timeline/
// physics_v4_lastrun.py lines 1943-1946
let instructionAttempts = 0;
const maxAttempts = 3;

const instructionTimeline = {
  timeline: [exampleTrial1, exampleTrial2, exampleSlider, exitExample],
  loop_function(data) {
    const lastKey = data.last(1).values()[0].key_response;
    if (lastKey === 'g' || lastKey === ' ') return false;  // done
    instructionAttempts++;
    return instructionAttempts < maxAttempts;  // retry up to 3 total
  }
};
```

### Pattern 8: Cue Reminders

**What:** PsychoPy code shows reminders at `PhysicsBlock.thisN == 10`, `30`, `50`. The ROADMAP requirement adds `73`. The routine is conditionally shown (`continueRoutine = False` by default, set `True` only at trigger indices).

In jsPsych, implement as `conditional_function` on a cue reminder trial inserted at positions 10, 30, 50, 73 in the main timeline:

```javascript
// Source: physics_v4_lastrun.py lines 2429-2443
const CUE_REMINDER_MESSAGES = {
  10: "Remember to predict where the *blue* ball will land. Hit 'space' to continue.",
  30: "Remember to respond quickly after the balls disappear. Hit 'space' to continue.",
  50: "You're almost finished. Hit 'space' to continue.",
  73: "Almost done! Hit 'space' to continue.",  // added per ROADMAP
};

// Build main timeline: for each trial 0..80, push trial, post_trial,
// then optionally cue_reminder based on index
```

Note: The PsychoPy code only defines messages for trials 10, 30, 50. The ROADMAP requirement lists 73 as well. Trial 73's message is not defined in the reference implementation — use a similar message.

### Anti-Patterns to Avoid

- **Don't use jsPsych mouse-tracking extension for per-frame recording.** It is event-driven (mousemove), not frame-driven. PsychoPy records one entry per screen flip (frame), so the jsPsych plugin must push to mouse arrays inside the rAF callback, not in mousemove handlers.
- **Don't use `Date.now()` for frame timestamps.** Use `performance.now()` for sub-millisecond accuracy matching PsychoPy's clock precision.
- **Don't start rAF before page is fully loaded.** Preload images with the preload plugin before any trial starts.
- **Don't use `setInterval` for animation.** Use `requestAnimationFrame` to sync with display refresh.
- **Don't pass `cueSizeA`/`cueSizeB` as ball radius in pixels directly.** It is a height-normalized size. Apply `normSizeToPixel(cueSizeA, canvasHeight)` to get the pixel size.

---

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| CSV parsing | Custom split/parse | PapaParse | Handles quoted fields, type coercion, NaN values, stream parsing |
| SurveyJS surveys | Custom form HTML | @jspsych/plugin-survey | Already has SurveyJS bundled; JSON files are already in correct format |
| Fullscreen enter | document.requestFullscreen() directly | @jspsych/plugin-fullscreen | Handles browser differences, requires user gesture, provides participant instruction |
| Image preloading | new Image() loop | @jspsych/plugin-preload | Integrates with jsPsych timeline; shows progress indicator |

**Key insight:** The survey JSON files are already in SurveyJS format — don't re-implement them as HTML forms or jsPsych survey-likert trials. Direct copy + `survey_json` parameter is the correct path.

---

## Common Pitfalls

### Pitfall 1: jsPsych Version Mismatch (7 vs 8)
**What goes wrong:** The ROADMAP says "jsPsych 7.x" but the latest release is 8.2.3. Using 7.3.4 is fine but misses recent fixes. The plugin API is the same between 7 and 8 for this use case. The breaking changes (audio API, `abortExperiment` rename, `button_html` as function) do not affect custom canvas plugins.
**How to avoid:** Pin to 8.2.3 or use `jspsych: ^8` in package.json. Document the choice.

### Pitfall 2: Y-Axis Inversion
**What goes wrong:** PsychoPy height units have y+ pointing UP. HTML Canvas has y+ pointing DOWN. If you forget to invert, all balls appear mirrored vertically and the catch zone is at the wrong location.
**How to avoid:** Always use `(0.5 - normY) * canvasHeight` for canvas Y position.

### Pitfall 3: Mouse Coordinates in Wrong Coordinate Space
**What goes wrong:** Browser MouseEvent gives clientX/clientY or pageX/pageY. PsychoPy mouse.x/y is in height-normalized units. The catch zone click coordinates saved to `mouse.x`/`mouse.y` arrays must be in normalized units, not pixels.
**How to avoid:** Use `canvas.getBoundingClientRect()` to compute canvas-relative pixel coords, then `pixelToNorm()` to convert. Store normalized coords in mouse arrays.

### Pitfall 4: CSV NaN Values Become `null` or `NaN`
**What goes wrong:** PapaParse with `dynamicTyping: true` converts empty cells to `null`, and string "NaN" to `NaN`. Frames where a ball is occluded have no coordinate. If you try `canvas.drawImage(ballImg, NaN, NaN, ...)` the browser silently skips rendering with no error.
**How to avoid:** Check `isNaN(ax)` or `ax == null` before drawing each ball each frame. When occluded, simply don't draw that ball.

### Pitfall 5: path_number vs PhysicsBlock.thisN Column Naming
**What goes wrong:** The analysis script reads `PhysicsBlock.thisN` and `path_number` as separate columns. In PsychoPy, `path_number` comes from `trial_metadata.csv` (it's the `path_number` column), while `PhysicsBlock.thisN` is the loop iteration index (0..80). In the data, they happen to be equal (sequential), but they are semantically different columns and both must be present.
**How to avoid:** Store both in the jsPsych trial `data` property: `{ 'PhysicsBlock.thisN': trialIndex, 'path_number': pathNumber, 'PhysicsBlock.thisTrialN': trialIndex }`.

### Pitfall 6: mouse.clicked_name Array Length Mismatch
**What goes wrong:** PsychoPy's `mouse.clicked_name` is longer than `mouse.x` in the real data (311 vs 248 in trial 0 example). This is because PsychoPy accumulates clicked_name on every event, not just mouse updates. When the analysis script reads these as JSON arrays, different lengths can cause alignment issues in downstream processing.
**What to do:** Record `clicked_name` on every rAF frame (same cadence as x/y/time). Keep all arrays the same length.

### Pitfall 7: Slider require_movement Not Enforced
**What goes wrong:** PsychoPy's slider ends the routine when `getRating() is not None` — it requires any movement (the participant must click somewhere). `html-slider-response` has `require_movement: true` which prevents continue without moving. But if `slider_start` is set to a specific value and participant doesn't move, they could submit without intention.
**How to avoid:** Use `require_movement: true` and set `slider_start` to `null` or mid-range. The PsychoPy slider has `startValue=None` — replicate this with `slider_start: 50` (midpoint) + `require_movement: true`.

---

## Code Examples

### Complete Custom Plugin Skeleton

```javascript
// Source: https://www.jspsych.org/7.3/developers/plugin-development/
const jsPsychPhysicsTrial = (function (jspsych) {
  'use strict';

  const info = {
    name: 'physics-trial',
    parameters: {
      trial_index: { type: jspsych.ParameterType.INT, default: 0 },
      paths: { type: jspsych.ParameterType.OBJECT, default: null },
      metadata: { type: jspsych.ParameterType.OBJECT, default: null },
    },
  };

  class PhysicsTrialPlugin {
    constructor(jsPsych) { this.jsPsych = jsPsych; }

    trial(display_element, trial) {
      const canvasWidth = display_element.clientWidth;
      const canvasHeight = display_element.clientHeight;

      // Build canvas HTML
      display_element.innerHTML = `<canvas id="physics-canvas"
        width="${canvasWidth}" height="${canvasHeight}"></canvas>`;
      const canvas = document.getElementById('physics-canvas');
      const ctx = canvas.getContext('2d');

      // Mouse state
      const mouseData = { x:[], y:[], leftButton:[], midButton:[],
                          rightButton:[], time:[], clicked_name:[] };
      let isLeftDown = false;
      let mousePixelX = 0, mousePixelY = 0;

      canvas.addEventListener('mousedown', (e) => { isLeftDown = true; });
      canvas.addEventListener('mouseup', (e) => { isLeftDown = false; });
      canvas.addEventListener('mousemove', (e) => {
        const rect = canvas.getBoundingClientRect();
        mousePixelX = e.clientX - rect.left;
        mousePixelY = e.clientY - rect.top;
      });

      // Trial state
      let routineTrigger = false;
      let triggered_frameN = 0;
      const startTime = performance.now();
      const pathData = trial.paths[trial.trial_index];

      const animate = () => {
        const now = performance.now();
        // Record mouse
        const norm = pixelToNorm(mousePixelX, mousePixelY, canvasWidth, canvasHeight);
        mouseData.x.push(norm.normX);
        mouseData.y.push(norm.normY);
        mouseData.leftButton.push(isLeftDown ? 1 : 0);
        mouseData.midButton.push(0);
        mouseData.rightButton.push(0);
        mouseData.time.push((now - startTime) / 1000);

        // Determine clicked_name via hit-testing
        const clickedName = getClickedName(norm, routineTrigger, triggered_frameN >= pathData.ax.length);
        mouseData.clicked_name.push(clickedName);

        // Check trigger: objA click
        if (!routineTrigger && isLeftDown && clickedName === 'objA') {
          routineTrigger = true;
        }

        // Check end: catch_zone click after animation done
        if (routineTrigger && triggered_frameN >= pathData.ax.length
            && isLeftDown && clickedName === 'catch_zone') {
          // End trial
          this.jsPsych.finishTrial({
            'mouse.x': JSON.stringify(mouseData.x),
            'mouse.y': JSON.stringify(mouseData.y),
            'mouse.leftButton': JSON.stringify(mouseData.leftButton),
            'mouse.midButton': JSON.stringify(mouseData.midButton),
            'mouse.rightButton': JSON.stringify(mouseData.rightButton),
            'mouse.time': JSON.stringify(mouseData.time),
            'mouse.clicked_name': JSON.stringify(mouseData.clicked_name),
            'PhysicsBlock.thisN': trial.trial_index,
            'PhysicsBlock.thisTrialN': trial.trial_index,
            'path_number': trial.trial_index,
          });
          return;
        }

        // Draw frame
        ctx.clearRect(0, 0, canvasWidth, canvasHeight);
        drawCatchZone(ctx, canvasWidth, canvasHeight);

        if (!routineTrigger) {
          // Hold at frame 0
          drawBall(ctx, imgA, pathData.ax[0], pathData.ay[0],
                   trial.metadata.cueSizeA, canvasWidth, canvasHeight);
          drawBall(ctx, imgB, pathData.bx[0], pathData.by[0],
                   trial.metadata.cueSizeB, canvasWidth, canvasHeight);
        } else if (triggered_frameN < pathData.ax.length) {
          const ax = pathData.ax[triggered_frameN];
          const ay = pathData.ay[triggered_frameN];
          const bx = pathData.bx[triggered_frameN];
          const by = pathData.by[triggered_frameN];
          if (!isNaN(ax)) drawBall(ctx, imgA, ax, ay,
                                   trial.metadata.cueSizeA, canvasWidth, canvasHeight);
          if (!isNaN(bx)) drawBall(ctx, imgB, bx, by,
                                   trial.metadata.cueSizeB, canvasWidth, canvasHeight);
          triggered_frameN++;
        }
        // else: balls hidden, catch zone clickable

        requestAnimationFrame(animate);
      };

      requestAnimationFrame(animate);
    }
  }
  PhysicsTrialPlugin.info = info;
  return PhysicsTrialPlugin;
})(jsPsych);
```

### Coordinate Utilities

```javascript
// Source: PsychoPy height units spec + coordinate value verification from reduced_paths.csv
function normToPixel(normX, normY, canvasWidth, canvasHeight) {
  // PsychoPy height units: origin center, y+ up, scale = canvasHeight
  // Canvas: origin top-left, y+ down
  const aspectRatio = canvasWidth / canvasHeight;
  const px = (normX + aspectRatio / 2) * canvasHeight;
  const py = (0.5 - normY) * canvasHeight;
  return { px, py };
}

function pixelToNorm(px, py, canvasWidth, canvasHeight) {
  const aspectRatio = canvasWidth / canvasHeight;
  const normX = px / canvasHeight - aspectRatio / 2;
  const normY = 0.5 - py / canvasHeight;
  return { normX, normY };
}

function normSizeToPixel(normSize, canvasHeight) {
  return normSize * canvasHeight;
}

// Round-trip validation
function validateCoordinateRoundTrip(canvasWidth, canvasHeight) {
  const testPoints = [[0, 0], [0.3, 0.4], [-0.2, -0.3]];
  return testPoints.every(([nx, ny]) => {
    const { px, py } = normToPixel(nx, ny, canvasWidth, canvasHeight);
    const { normX, normY } = pixelToNorm(px, py, canvasWidth, canvasHeight);
    return Math.abs(normX - nx) < 1e-10 && Math.abs(normY - ny) < 1e-10;
  });
}
```

### Catch Zone and Hit Testing

```javascript
// Source: physics_v4_lastrun.py lines 681-687
// Catch zone: width=1.0 height_units, height=0.2 height_units, pos=(0, 0.45)
const CATCH_ZONE = { x: 0, y: 0.45, w: 1.0, h: 0.2 };  // in height units

function hitTestCatchZone(normX, normY) {
  return normX >= CATCH_ZONE.x - CATCH_ZONE.w / 2 &&
         normX <= CATCH_ZONE.x + CATCH_ZONE.w / 2 &&
         normY >= CATCH_ZONE.y - CATCH_ZONE.h / 2 &&
         normY <= CATCH_ZONE.y + CATCH_ZONE.h / 2;
}

function hitTestBall(normX, normY, ballNormX, ballNormY, ballNormSize) {
  const dx = normX - ballNormX;
  const dy = normY - ballNormY;
  const radius = ballNormSize / 2;
  return Math.sqrt(dx * dx + dy * dy) <= radius;
}

function getClickedName(norm, ballAx, ballAy, ballBx, ballBy, sizeA, sizeB) {
  if (hitTestCatchZone(norm.normX, norm.normY)) return 'catch_zone';
  if (hitTestBall(norm.normX, norm.normY, ballAx, ballAy, sizeA)) return 'objA';
  if (hitTestBall(norm.normX, norm.normY, ballBx, ballBy, sizeB)) return 'objB';
  return null;
}
```

### Survey Trial Assembly

```javascript
// Source: https://www.jspsych.org/v7/plugins/survey/
// Survey order from psyexp Flow: pis → consent → demographics → pdi → spu_bru → cape → debrief

function makeSurveyTrial(surveyJson, trialPartName) {
  return {
    type: jsPsychSurvey,
    survey_json: surveyJson,
    data: { trial_part: trialPartName }
  };
}

// Used in timeline:
const surveysBeforeTask = [
  makeSurveyTrial(pisJson, 'pis'),
  makeSurveyTrial(consentJson, 'consent'),
  makeSurveyTrial(demographicsJson, 'demographics'),
  makeSurveyTrial(pdiJson, 'pdi'),
  makeSurveyTrial(spqJson, 'spu_bru'),      // NOTE: column name is 'spu_bru' not 'spq_bru'
  makeSurveyTrial(capeJson, 'cape'),
];
```

### Post-Trial Confidence Slider

```javascript
// Source: physics_v4_lastrun.py lines 705-719
// PsychoPy slider: labels=["not at all","a little","maybe","probably","yes"],
//                  ticks=(1,2,3,4,5), granularity=0, startValue=None
// Ends when any rating is made (getRating() is not None)
// Slider appears at t=0.5s into post_trial routine

const confidenceSlider = {
  type: jsPsychHtmlSliderResponse,
  stimulus: '<p>Do you believe that the red ball caused the movement of the blue ball?</p>',
  labels: ['not at all', 'a little', 'maybe', 'probably', 'yes'],
  min: 1,
  max: 5,
  slider_start: 3,       // midpoint; PsychoPy startValue=None maps to mid
  step: 0.001,           // granularity=0 maps to continuous (near-0 step)
  require_movement: true,
  response_ends_trial: true,
  data: { trial_part: 'post_trial' }
};
// Output: response (numeric 1-5), rt (ms)
// Map to PsychoPy column names:
// slider.response = response
// slider.rt = rt / 1000  (PsychoPy is in seconds)
```

### Prolific / SONA URL Parameter Capture

```javascript
// Source: https://www.jspsych.org/v7/overview/prolific/
const jsPsych = initJsPsych({
  on_finish: function() {
    const prolificId = jsPsych.data.getURLVariable('PROLIFIC_PID');
    if (prolificId) {
      window.location = 'https://app.prolific.co/submissions/complete?cc=CS0L1TWE';
    }
  }
});

jsPsych.data.addProperties({
  PROLIFIC_PID: jsPsych.data.getURLVariable('PROLIFIC_PID'),
  STUDY_ID: jsPsych.data.getURLVariable('STUDY_ID'),
  SESSION_ID: jsPsych.data.getURLVariable('SESSION_ID'),
  sona_id: jsPsych.data.getURLVariable('sona_id'),
});
```

---

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| jsPsych 7.3 | jsPsych 8.2.3 | Jan 2025 | Breaking: `abortExperiment`, `evaluateTimelineVariable`, `button_html` as function. Non-breaking for custom canvas plugins. |
| SurveyJS 1.9 bundled in plugin-survey | SurveyJS 2.3.12 | 2024 | New `comment` fields on choices, `min_width` param. No breaking changes for existing JSON format. |
| getAudioBuffer() | getAudioPlayer() | jsPsych 8 | Audio only — not relevant here |
| jsPsych.endExperiment() | jsPsych.abortExperiment() | jsPsych 8 | Rename only |

**Deprecated/outdated:**
- jsPsych 6.x style: no longer supported; used string-based plugin names, not classes
- jsPsych v7 `jsPsych.timelineVariable()` inside functions: replaced with `jsPsych.evaluateTimelineVariable()` in v8 (not used in this phase)

---

## Open Questions

1. **Trial 73 cue reminder message**
   - What we know: PsychoPy code only defines messages for trials 10, 30, 50. The ROADMAP requires trial 73 as well.
   - What's unclear: What message to show at trial 73.
   - Recommendation: Use "Almost done! Hit 'space' to continue." as a placeholder; confirm with user before deployment.

2. **`mouse.clicked_name` length discrepancy**
   - What we know: In real PsychoPy data, `mouse.clicked_name` (311 entries) is longer than `mouse.x` (248 entries) for trial 0. This appears to be a PsychoPy accumulation artifact — it records on more events than just frame updates.
   - What's unclear: Whether the analysis pipeline depends on arrays being the same length.
   - Recommendation: Record all arrays at the same cadence (one per rAF frame). The analysis script only extracts the arrays as-is and doesn't check alignment.

3. **Canvas sizing strategy**
   - What we know: PsychoPy used `_winSize = [1536, 864]`, 16:9 aspect ratio, fullscreen. Browser viewport varies.
   - What's unclear: Whether canvas should be fixed 1536x864, fill viewport, or use CSS scaling.
   - Recommendation: Use `window.innerWidth / window.innerHeight` at experiment init to set canvas dimensions, then apply coordinate transform. This is Claude's discretion per CONTEXT.md.

4. **`slider.rt` units**
   - What we know: PsychoPy slider.rt is in seconds (value ~1.84 in sample data). jsPsych html-slider-response returns rt in milliseconds.
   - Recommendation: Divide jsPsych rt by 1000 before storing in data so the analysis pipeline's seconds-based expectations are met. Or store as-is and note the discrepancy.

---

## Sources

### Primary (HIGH confidence)
- `C:\Users\aman0087\Documents\Github\physics_v4\physics_v4_lastrun.py` — Complete PsychoPy experiment source; trial logic, mouse recording, cue reminders, slider config
- `C:\Users\aman0087\Documents\Github\physics_v4\data\*.csv` — Real participant data; confirmed exact column names, array formats, value ranges
- `C:\Users\aman0087\Documents\Github\physics_v4\resources\reduced_paths.csv` — Path CSV structure: 300 rows (frames), 81x4 columns (path{N}_{objA|objB}_{x|y})
- `C:\Users\aman0087\Documents\Github\physics_v4\resources\trial_metadata.csv` — path_number, original_trial, cueSizeA (0.125), cueSizeB (0.125)
- `C:\Users\aman0087\Documents\Github\physics_v4\scales\*.json` — All survey JSON files; confirmed SurveyJS `pages`/`elements` format
- `C:\Users\aman0087\Documents\Github\physics_dev\scripts\pipeline\S01_01_extract_raw_data.py` — Analysis pipeline; confirmed exact required column names
- https://www.jspsych.org/7.3/developers/plugin-development/ — jsPsych plugin API
- https://www.jspsych.org/v7/plugins/survey/ — SurveyJS integration
- https://www.jspsych.org/v7/plugins/html-slider-response/ — Slider parameters
- https://www.psychopy.org/general/units.html — PsychoPy height units definition

### Secondary (MEDIUM confidence)
- https://www.jspsych.org/v7/overview/prolific/ — Prolific/SONA URL parameter capture pattern
- https://www.jspsych.org/7.0/overview/timeline/ — Loop function for instruction retry
- https://github.com/jspsych/jsPsych/releases — Version 8.2.3 as latest

### Tertiary (LOW confidence)
- WebSearch results for jsPsych 8 migration guide — Used for version awareness, verified against official migration docs

---

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH — npm packages verified, versions from official releases
- Architecture patterns: HIGH — Derived directly from PsychoPy source code and real participant CSV data
- Coordinate system: HIGH — PsychoPy docs + verified against CSV values (catch zone y~0.41 matches expected range)
- Data schema: HIGH — Read from real participant CSV files, cross-referenced against analysis script
- Pitfalls: MEDIUM — Some derived from code inspection; y-axis and mouse coordinate issues are common and well-documented

**Research date:** 2026-03-27
**Valid until:** 2026-06-27 (stable libraries; PsychoPy source code is fixed)
