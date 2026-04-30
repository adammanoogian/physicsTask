# Phase 5: Feedback Bias Manipulation - Research

**Researched:** 2026-04-30
**Domain:** PA-endpoint generation (Python pipeline) + bias-scalar feedback math (jsPsych) + reward target reconfiguration + manual UAT design
**Confidence:** HIGH (most findings are direct source reads of this repo)

## Summary

This phase has two distinct technical concerns and one manual-verification concern:

1. **PA endpoint generation (Python).** This is *almost a no-op*. The existing `ExperimentRunner.run_single_trial` (`physicsTask/experiment/runner.py` lines 465–509) already runs both a physics-violating simulation (cubeA/cubeB with `apply_physics_conditions` applied) AND a physics-aligned simulation (cubeC/cubeD = deep-copies of A/B *before* manipulations are applied), and stores both trajectories on every result dict (`A_pos`, `B_pos`, `C_pos`, `D_pos`, `D_pos_final`, etc.). The PA payload already exists in `batch_data.npy`. The current `save_results()` paths simply *don't write C/D to a CSV*. Phase 5's PA generator is therefore a thin write-only script that produces `full_paths_aligned.csv` from existing `batch_data.npy` (or that re-runs the experiment and writes both CSVs in one pass). No new physics, no new manipulation flags.

2. **Bias math + reward target (jsPsych).** The feedback plugin (`jspsych/src/plugins/feedback-trial.js`) already has the right shape: a `createFeedbackTrial` helper resolves the displayed endpoint *before* the trial runs. Phase 5 replaces the `endpoint_mode` switch with a `bias`-scalar interpolation (`feedback_endpoint = PV + bias * (PA - PV)`), adds a `paEndpoints` array fed by a parallel CSV loader (`loadAlignedFullPaths` mirroring `loadFullPaths`), and adds a `CONFIG.FEEDBACK.reward_target` field consumed by the score path so points are computed against a configurable endpoint (displayed/pv/pa) rather than always against the displayed one.

3. **Manual UAT.** Mirror Phase 3's `human_verification` style. The existing experiment timeline has no replay/dev harness, so verification is done by editing CONFIG and `trial_metadata.csv` between runs (or by adding a small dev override that reads URL params).

The "fix-feedback-reward-distance" todo most likely refers to the misleading `Distance: NN%` label in `feedback-trial.js` (line 188–189) — distance is in *height units*, not a percentage, but is rendered with a `%` suffix. The score formula itself (`score-tracker.js` lines 76–82) is internally consistent. Other smaller candidates: error label color on a frequently-used 0% case, and the fact that `streak_threshold = 0.15` is more permissive than `error_line_thresholds[0].max = 0.10` (close-color), so the streak fires before "green" does on borderline trials. Planner should confirm which the user actually meant; the safe bet is "drop the `%` from the label and re-label as `Distance: 0.123 (height units)` or normalise to 0-100 so the % is honest".

**Primary recommendation:** Split into 3 plans — (1) Python PA generator + `full_paths_aligned.csv`, (2) jsPsych bias loader + bias-math endpoint resolution + reward_target wiring + distance-todo fix, (3) Manual UAT VERIFICATION.md (no code).

## Standard Stack

No new dependencies. All work is in the existing stack.

### Core (already installed)
| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| jspsych | 8.2.3 | Trial lifecycle | already in project |
| papaparse | 5.5.3 | CSV parsing | already used by `csv-loader.js` |
| pandas | (project) | CSV writing in Python | already in `runner.py` |
| numpy | (project) | `batch_data.npy` IO | already in `runner.py` |

### Project utilities (already exist)
| Module | Path | Purpose |
|--------|------|---------|
| `loadFullPaths` | `jspsych/src/utils/csv-loader.js` (lines 204–232) | Template for `loadAlignedFullPaths` |
| `extractTrueEndpoints` | `jspsych/src/utils/csv-loader.js` (lines 247–270) | Reusable as-is for PA endpoints |
| `createFeedbackTrial` | `jspsych/src/plugins/feedback-trial.js` (lines 248–315) | Existing endpoint-resolution layer |
| `updateScore` | `jspsych/src/utils/score-tracker.js` (lines 76–104) | Existing scoring path |
| `ExperimentRunner` | `physicsTask/experiment/runner.py` | Already produces C/D PA trajectories |

### Alternatives Considered
| Instead of | Could Use | Tradeoff |
|------------|-----------|----------|
| New `05_generate_aligned_paths.py` script | Extend `runner.save_results()` / `run_from_config.py` to write `full_paths_aligned.csv` alongside `full_paths.csv` | Extending the existing path is cleaner (single batch run produces all CSVs in lockstep, guaranteed alignment between path indices); a separate script that re-loads `batch_data.npy` is more decoupled but requires the npy to exist. **Recommend the unified path.** CONTEXT.md mandates "new script" — interpret as "new entry point" rather than forbidding shared internals. |
| Separate `loadAlignedFullPaths` function | Generic `loadFullPaths(url)` called twice | Two callsites, two awaits, but no extra function. Trivial, planner's call. |
| Bias as URL parameter | Bias as CSV column | CONTEXT.md locked this to per-trial CSV column. Don't reconsider. |

**Installation:** none required.

## Architecture Patterns

### Recommended Project Structure (deltas only)

```
physicsTask/
├── scripts/
│   ├── run_from_config.py        # ← MODIFY: also write full_paths_aligned.csv
│   └── 05_generate_aligned_paths.py  # ← NEW: standalone npy → aligned csv
└── experiment/
    └── runner.py                 # ← MODIFY: extend save_results() with PA write

jspsych/
├── resources/
│   ├── full_paths.csv            # exists
│   ├── full_paths_aligned.csv    # ← NEW (generated by Python)
│   └── trial_metadata.csv        # ← MODIFY: add feedback_bias column
└── src/
    ├── config.js                 # ← MODIFY: extend CONFIG.FEEDBACK
    ├── experiment.js             # ← MODIFY: load PA paths, pass biases & paEndpoints
    └── plugins/
        └── feedback-trial.js     # ← MODIFY: bias-scalar resolution, reward_target

.planning/phases/05-feedback-bias-manipulation/
├── 05-CONTEXT.md                 # exists
├── 05-RESEARCH.md                # ← THIS FILE
├── 05-01-PLAN.md                 # NEW: Python PA generator
├── 05-02-PLAN.md                 # NEW: JS bias loader + math + reward_target + distance fix
├── 05-03-PLAN.md                 # NEW: Manual UAT scaffold (optional — could fold into VERIFICATION.md)
└── 05-VERIFICATION.md            # NEW: human_verification block
```

### Pattern 1: Python PA generator — leverage existing C/D simulation

**What:** `ExperimentRunner.run_single_trial` already runs the PA simulation in parallel (lines 465–509). C is a deepcopy of A *before* `apply_physics_conditions` is called; D is a deepcopy of B before manipulations. C and D run with a fresh `Boundary(restitution=0.95, name="control_space", catch_side="top")`. The result dict already contains `C_pos`, `D_pos`, `C_pos_final`, `D_pos_final`, etc. — these ARE the PA trajectories.

**Coordinate conventions match `full_paths.csv`:** Both PV (A_pos/B_pos) and PA (C_pos/D_pos) are translated to centered space `[pos[0] - 0.5, pos[1] - 0.5]` at runner.py lines 548–551 — same transform, same units. `full_paths_aligned.csv` should adopt the SAME schema as `full_paths.csv`:
- Columns: `path{n}_objA_x`, `path{n}_objA_y`, `path{n}_objB_x`, `path{n}_objB_y`
- Source: PA trajectories (C_pos for "objA", D_pos for "objB"). Naming PA columns as `objA`/`objB` (not `objC`/`objD`) keeps `loadFullPaths` reusable verbatim.
- Rows: 120 (matching `full_paths.csv`)
- Sequential `path{0..80}` numbering matching `full_paths.csv` index order

**Two-track save:** Modify `runner.save_results()` AND `run_from_config.py` (line 573–614, the `if output_config.get("save_full_paths", True)` block). When writing `full_paths.csv` from `A_pos`/`B_pos`, also write `full_paths_aligned.csv` from `C_pos`/`D_pos`. Same iteration loop, same `full_path_counter` sequence — guaranteed alignment.

**Optional standalone script `physicsTask/scripts/05_generate_aligned_paths.py`:** Loads `batch_data.npy`, extracts C_pos/D_pos for each trial, writes `full_paths_aligned.csv` matching the existing path-number sequence. Useful when a batch was run before this phase (the existing `examples/example_batch_data.npy` already has C_pos/D_pos — confirmed by `np.load`). Naming follows existing convention: scripts directory uses verb-noun naming (`generate_refs.py`, `run_batch.py`); CONTEXT.md's `05_generate_aligned_paths.py` numbering is unconventional for this project but acceptable as a one-off "phase 5 artifact" script. **Recommend keeping inside `physicsTask/scripts/` to match existing layout.**

**Example (skeleton):**
```python
# Source: physicsTask/experiment/runner.py save_results() lines 783-794
def write_aligned_paths_csv(results: list[dict], output_path: Path) -> None:
    """Write full_paths_aligned.csv from PA trajectories (C_pos/D_pos).

    Schema matches full_paths.csv: columns objA_x/objA_y/objB_x/objB_y, path{n} prefix.
    """
    aligned_data = {}
    for run in results:
        run_idx = run["run_index"]
        objC_full = run["C_pos"]   # PA trajectory of cubeA-equivalent
        objD_full = run["D_pos"]   # PA trajectory of cubeB-equivalent
        aligned_data[f"path{run_idx}_objA_x"] = [pos[0] for pos in objC_full]
        aligned_data[f"path{run_idx}_objA_y"] = [pos[1] for pos in objC_full]
        aligned_data[f"path{run_idx}_objB_x"] = [pos[0] for pos in objD_full]
        aligned_data[f"path{run_idx}_objB_y"] = [pos[1] for pos in objD_full]
    df = pd.DataFrame({k: pd.Series(v) for k, v in aligned_data.items()})
    df.to_csv(output_path / "full_paths_aligned.csv", index=False)
```

### Pattern 2: JS bias-scalar endpoint resolution

**What:** Replace the three-way `endpoint_mode` switch in `createFeedbackTrial` (feedback-trial.js lines 269–289) with a single linear interpolation:
```javascript
// feedback-trial.js — replacement for lines 269–289
const bias = (typeof biasOverride === 'number') ? biasOverride : 0;
const feedbackX = pvEndpointX + bias * (paEndpointX - pvEndpointX);
const feedbackY = pvEndpointY + bias * (paEndpointY - pvEndpointY);
```

**Where bias comes from:** New `feedback_bias` column in `trial_metadata.csv`, loaded by `loadMetadata` (csv-loader.js lines 120–165). The current loader has a hardcoded shape `{ cueSizeA, cueSizeB }` (lines 152–155). Extending to `{ cueSizeA, cueSizeB, feedbackBias }` is one new line. Default 0 when missing/blank: `row['feedback_bias'] ?? 0` (PapaParse with `dynamicTyping: true` returns `null` for missing values, which `?? 0` handles). The metadata-loader fan-out into `experiment.js` is then `metadata[i].feedbackBias` per trial.

**PA endpoint pre-extraction:** mirror the PV path verbatim:
```javascript
// experiment.js — alongside lines 91–104
let paEndpoints = null;
if (CONFIG.FEEDBACK.enabled) {
  try {
    const fullPathsPa = await loadFullPaths(CONFIG.FULL_PATHS_ALIGNED_CSV_URL);
    paEndpoints = extractTrueEndpoints(fullPathsPa, CONFIG.NUM_TRIALS);
  } catch (err) {
    console.warn('Feedback: PA paths unavailable; bias will collapse to PV.', err.message);
  }
}
```
`extractTrueEndpoints` (csv-loader.js lines 247–270) is *reusable verbatim* — it just finds the last non-NaN entry of `bx`/`by`, which is exactly the PA endpoint when the input is `full_paths_aligned.csv`.

**Lazy-vs-eager hazard:** When `trueEndpoints[trialIndex]` is undefined, `pvEndpointX` falls back to a function (lines 254–259). The current `endpoint_mode === 'custom'` branch handles this with a wrap (`feedbackX = () => pvEndpointX() + offset.x`, lines 280–284). The bias formula must do the same: if EITHER pvEndpoint or paEndpoint is a function, wrap the whole expression in a lazy closure. **Recommend keeping the eager path as the common case** (both CSVs loaded → both static numbers) and document the lazy fallback as a corner case. With `paEndpoints == null`, formula collapses to PV: `feedbackX = pvEndpointX + bias * (0)` — bias is silently ignored, which is the correct backwards-compatible behaviour.

**Key safeguard:** When `paEndpoints == null` (file missing/load failed), `feedbackX = pvEndpointX + bias * (paEndpointX - pvEndpointX)` would produce NaN if `paEndpointX` is undefined. The implementation must explicitly fall back to bias=0 when paEndpoints is unavailable, or substitute paEndpointX = pvEndpointX (mathematically equivalent). Recommend the latter for clarity.

### Pattern 3: Reward-target dispatch in score-tracker.js

**What:** `updateScore(errorDistanceNorm)` (score-tracker.js lines 76–104) currently takes a precomputed distance. The caller (feedback-trial.js line 174: `points = updateScore(errorDistance)`) passes the displayed-endpoint distance. Phase 5 needs to compute `errorDistance` against a chosen endpoint per `CONFIG.FEEDBACK.reward_target`.

**Recommended refactor:** Compute *one* `scoringDistance` in feedback-trial.js based on `reward_target`, pass that to `updateScore`. Keep `updateScore`'s signature unchanged (it already does the right scoring math). Two distances live side by side in feedback-trial.js: `displayedDistance` (for the rendered "Distance: X" label and for `error_line_thresholds` color logic) and `scoringDistance` (for `updateScore` and streak):
```javascript
// feedback-trial.js — after line 124 (errorDistance = displayedDistance)
const target = CONFIG.FEEDBACK.reward_target;  // 'displayed' | 'pv' | 'pa'
let scoringEndpointX, scoringEndpointY;
if (target === 'pv')      { scoringEndpointX = pvX; scoringEndpointY = pvY; }
else if (target === 'pa') { scoringEndpointX = paX; scoringEndpointY = paY; }
else                      { scoringEndpointX = trial.feedback_endpoint_x;
                            scoringEndpointY = trial.feedback_endpoint_y; }
const sdx = trial.catch_x - scoringEndpointX;
const sdy = trial.catch_y - scoringEndpointY;
const scoringDistance = Math.sqrt(sdx * sdx + sdy * sdy);
points = updateScore(scoringDistance);
```

**Interface implication:** the feedback plugin must accept `pv_endpoint_x/y` and `pa_endpoint_x/y` as plugin parameters (not just the resolved feedback endpoint), so it can compute alternate distances. This is a small parameter-list extension; createFeedbackTrial passes them through.

**CONTEXT.md guarantee:** "Honest scoring — points shown == points logged." That's already true today and stays true: `points` is computed once and is both rendered (line 184) and saved (line 209). Just make sure `streak_threshold` comparison (score-tracker.js line 85) is against the SAME `scoringDistance` (it is — `errorDistanceNorm` parameter). Streak semantics follow the reward target automatically.

### Pattern 4: CONFIG.FEEDBACK extension

```javascript
// jspsych/src/config.js — replace existing FEEDBACK block
FEEDBACK: {
  enabled: true,
  show_score: true,

  // ── Phase 5 additions ───────────────────────────────────────────────
  // Default per-trial bias (overridden by feedback_bias column in metadata).
  // 0 = PV (current Phase 3 default), 1 = PA, real-valued (no clamping).
  default_bias: 0,

  // Which endpoint distance is rewarded.
  // 'displayed' = score against rendered ghost ball (Phase 3 behavior)
  // 'pv'        = always score against PV endpoint
  // 'pa'        = always score against PA endpoint
  reward_target: 'displayed',

  // ── Phase 5 deprecation ────────────────────────────────────────────
  // endpoint_mode + custom_endpoint_offset are SUPERSEDED by default_bias.
  // Recommend deletion in this phase — neither is referenced outside the
  // feedback plugin. Migration is mechanical (mode 'pv' → bias 0;
  // mode 'pa' → bias 1; 'custom' is no longer supported and was unused
  // in production).
  // endpoint_mode: 'pv',                       // REMOVE
  // custom_endpoint_offset: { x: 0, y: 0 },    // REMOVE

  // ── unchanged from Phase 3 ─────────────────────────────────────────
  score_max_per_trial: 100,
  score_scale: 100,
  streak_threshold: 0.15,
  streak_bonus: 10,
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
FULL_PATHS_ALIGNED_CSV_URL: 'resources/full_paths_aligned.csv',  // ← NEW
```

**On the `endpoint_mode` shim question (Claude's discretion):** Recommend **clean migration, no shim**. Reasons:
- `endpoint_mode = 'custom'` is unused (no `trial_metadata.csv` row sets a custom offset; `custom_endpoint_offset = {0, 0}` makes it a no-op). Confirmed by reading config.js line 81.
- `endpoint_mode = 'pv'` is the only active value (config.js line 77).
- `endpoint_mode = 'pa'` falls back to PV today because no `paEndpoints` are loaded (feedback-trial.js line 272). It's effectively dead code.
- A shim doubles config surface area and creates two ways to express the same intent. The migration story is "remove endpoint_mode; default_bias=0 reproduces Phase 3 behaviour exactly".

### Anti-Patterns to Avoid

- **Hand-rolling a custom `loadAlignedFullPaths`.** `loadFullPaths` is generic (it just maps `path{n}_objA_x` etc.). Reuse it with the aligned URL.
- **Re-running the JS engine to compute PA endpoints in the browser.** PA must be authoritative (matches Python). Always source from CSV. The JS engine *would* produce identical PA paths since manipulations are off, but introducing that branch couples PA correctness to the JS engine's bit-identity guarantee, doubles the test surface, and is slower at trial-build time. Just ship the CSV.
- **Reading `trial_metadata.csv`'s `feedback_bias` per-row inside the plugin.** Do the read once at experiment.js startup (where metadata is already loaded), pass per-trial bias via plugin parameter. Same pattern as `cueSizeA`/`cueSizeB`.
- **Distinct codepaths for "bias=0" and "bias≠0".** Always use the formula. With paEndpoints == null, treat paEndpoint = pvEndpoint (formula collapses cleanly).
- **Validating bias range.** CONTEXT.md decision: "Range = unrestricted real". Don't clamp. Don't warn. Bias=-0.5 and bias=1.5 are valid experimental conditions.

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| PA simulation in Python | Add a "physics_aligned: true" flag and a separate Engine code path | Reuse existing `cubeC`/`cubeD` deepcopies in `run_single_trial` (already physics-aligned by construction — they never see `apply_physics_conditions`) | The runner already does this (lines 465–509). Just write the existing `C_pos`/`D_pos` arrays to a new CSV. |
| PA loader in JS | Custom CSV column-walking | Reuse `loadFullPaths` from `csv-loader.js` (lines 204–232) | Schema is identical; same parser works |
| PA endpoint extraction | Custom last-non-NaN search | Reuse `extractTrueEndpoints` (lines 247–270) | Function is endpoint-agnostic — give it any path object |
| Bias range validation | Min/max clamp + warning | Trust the CSV column | CONTEXT.md mandates unrestricted real values |
| Per-trial reward switch | A separate scoring module per `reward_target` | Single `scoringDistance` computed in feedback-trial.js, passed to existing `updateScore` | Keeps reward formula in one place |
| Manual UAT replay harness | URL-param dev mode for bias sweep | Edit `trial_metadata.csv` between runs (3 columns, 81 rows — fast) | This is a one-time validation, not a recurring tool |

**Key insight:** The Python pipeline has been computing PA trajectories every trial since Phase 2 — they're sitting in `batch_data.npy` unused. Phase 5 is mostly a serialization fix on the Python side and a bias-scalar refactor on the JS side. Don't reinvent the physics.

## Common Pitfalls

### Pitfall 1: full_paths_aligned.csv path-index drift
**What goes wrong:** `full_paths.csv` and `full_paths_aligned.csv` use *sequential* `path{n}_objX` numbering (run_from_config.py uses `full_path_counter` which increments only on successful trials, lines 576, 605). If the two CSVs are written from different result iterations or with different filtering, path 17 in PV could correspond to path 16 in PA. Endpoints would be silently mismatched — bias math would interpolate between PV-of-trial-17 and PA-of-trial-16.
**Why it happens:** The two CSV writes are independent loops in `run_from_config.py`. If a future change adds filtering to one but not the other, indices drift.
**How to avoid:** Write both CSVs in the SAME loop with a SHARED counter (preferred), OR add an integrity assertion at jsPsych load time: `paEndpoints.length === trueEndpoints.length`.
**Warning signs:** Bias=0 trials look slightly off-screen; bias=1 trials show the wrong ball.

### Pitfall 2: feedback_bias column type coercion
**What goes wrong:** PapaParse with `dynamicTyping: true` (csv-loader.js line 124) auto-coerces `0` to number, `""` to null, but `0.5` to number `0.5`. Any non-numeric content (e.g., a stray quote, a typo like `0,5`) becomes a string. `pv + "0.5" * (pa - pv)` returns NaN due to operator precedence (`"0.5" * (...)` is OK, but JS string concat with `+` is real after that — `pv + NaN === NaN`).
**Why it happens:** CSV editing in Excel mangles decimals (locale-dependent comma separators); PapaParse passes garbage through.
**How to avoid:** In the metadata loader, explicit `Number(row['feedback_bias']) ?? 0` and check `Number.isFinite(...)` before storing. Log a warning per malformed row.
**Warning signs:** First trial shows ghost ball at `(NaN, NaN)` — canvas falls back to (0,0) or fails to render.

### Pitfall 3: extreme-bias canvas overflow
**What goes wrong:** `bias = 5` could place the ghost ball at PV + 5*(PA-PV), well outside [-aspectRatio/2, +aspectRatio/2] in x. Canvas pixel coords go negative or exceed canvas width. Ball is silently invisible.
**Why it happens:** No bounds check. CONTEXT.md says "extreme bias may render off-screen — that's expected".
**How to avoid:** Don't fix; *test*. UAT should include `bias = -0.5` and `bias = 1.5` trials per CONTEXT.md. But also: render the **error line** even when ghost is off-screen — the dashed line still gives feedback that "your guess was way off".
**Warning signs:** No ghost ball visible on extreme-bias trials; user reports "feedback disappeared".

### Pitfall 4: distance-todo regression
**What goes wrong:** The `Distance: ${distPct}%` label (feedback-trial.js line 188-189) shows `(error * 100).toFixed(1) + '%'`. With `error = 0.15`, this displays `Distance: 15.0%`. But error is in *height units*, not a fraction — calling it a percentage is misleading. With `error = 0.5` (e.g., very wrong click), label says `50.0%`. With `error = 1.2` (extreme miss + extreme bias), label says `120.0%`.
**Why it happens:** Conflation of "0.15 height units" with "15% of something". A "%" suffix implies a normalised 0-100 quantity; the underlying metric is unbounded above.
**How to avoid:** Two viable fixes:
  - **Option A (relabel):** drop the `%`, render `Distance: 0.15` (3 decimals). Honest but unitless to the participant.
  - **Option B (normalise to a known max):** define `MAX_DISTANCE` (e.g., screen diagonal = `Math.hypot(aspectRatio, 1) ≈ 2.06` in height units), display `(error / MAX_DISTANCE * 100).toFixed(1) + '%'`. Now the % is honest.
  - Recommend Option B with `MAX_DISTANCE` computed from canvas dims at trial start.
**Warning signs:** User reports "the % seems wrong" — that's the report we already have.

### Pitfall 5: Reward-target distance inconsistency with displayed feedback
**What goes wrong:** With `reward_target = 'pa'` and `bias = 0`, the participant SEES the ghost ball at PV but is SCORED against PA. Their points might be high while the visible distance line (PV-based) is short, or vice-versa. The displayed "Distance: X" label could disagree with the points awarded.
**Why it happens:** Two endpoints in play: rendered ghost (bias-interpolated) and scoring endpoint (`reward_target`-driven).
**How to avoid:** When `reward_target !== 'displayed'`, render the distance label against the SCORING endpoint, not the displayed one. Specifically: `Distance: X` should reflect the same distance that determined points. The dashed line, however, should still go to the displayed ghost (the visual anchor). Document this UX choice clearly. CONTEXT.md says "honest scoring", which I read as: the `+N points` number must equal what's logged AND the visible `Distance:` label must equal the distance used for scoring. The error LINE colour can use displayed-distance or scoring-distance — call it out as a design micro-decision for the planner.
**Warning signs:** "I got 100 points but the line was long" — UX confusion.

### Pitfall 6: PA generator drift with future Engine changes
**What goes wrong:** If the Python engine is updated, `full_paths.csv` and `full_paths_aligned.csv` must be regenerated together or PV/PA endpoints will diverge from a different engine version.
**Why it happens:** Two CSVs from one batch run; users might re-run partial pipelines.
**How to avoid:** Both CSVs should be written by the same `run_from_config.py` invocation. Add a header comment or sidecar JSON `{"engine_version": "1.0.0", "generated": "..."}` — same convention as `tests/fixtures/reference_trajectories.json` (see `generate_refs.py` lines 408–409). At jsPsych load, log a warning if the two files have different generation timestamps.
**Warning signs:** Subtle bias-=0 regressions after a Python engine update.

### Pitfall 7: Live mode incompatibility
**What goes wrong:** With `CONFIG.PHYSICS_MODE = 'live'`, the JS engine runs the trial frame-by-frame in the browser (physics-trial.js lines 384–443). The PA endpoint cannot come from the live engine because the live engine runs the *manipulated* (PV) physics. So PA must always come from the static CSV — but that CSV was generated for a *specific* set of trial metadata. If live mode is used with different per-trial conditions than the CSV was generated for, PA endpoints become stale.
**Why it happens:** Live mode uses metadata for initial conditions but doesn't read manipulation flags from CSV. PV endpoints in `full_paths.csv` are also frozen, but the PV path in live mode might differ (PRNG, frame quantisation). Phase 2 validation guarantees JS == Python to 0.001, so it's fine in practice, but PA in particular can only come from CSV.
**How to avoid:** Document that PA endpoints are CSV-only. In live mode, `paEndpoints` still works (loaded from `full_paths_aligned.csv`); PV endpoints in live mode come from physics-trial.js's captured `true_endpoint_x/y` (existing fallback at feedback-trial.js lines 254–267). Bias math runs against (CSV PA, live PV). This is OK because the JS engine matches Python within 0.001 — bias formula is robust to that.
**Warning signs:** Bias=1 ghost ball visibly drifts from where it would be in precomputed mode (>0.001 height units off).

### Pitfall 8: trial_metadata.csv schema breakage
**What goes wrong:** Adding a new column at the wrong position. Excel-edited CSVs sometimes reorder columns silently. `loadMetadata` keys by column name (csv-loader.js lines 152–155), so order shouldn't matter — but downstream Python scripts (run_from_config.py, line 568–571) write metadata with a fixed column order. If users edit the CSV and it gets re-saved with a different order, no breakage in JS, but the Python regenerator might overwrite the user's edits.
**Why it happens:** The metadata CSV is a hand-edited config file, but it's also a generated artifact.
**How to avoid:** Document that `feedback_bias` is a USER-EDITED column, separate from auto-generated `cueSizeA/B`. Either:
  - Add `feedback_bias` to the writer in `run_from_config.py` (default 0) so regeneration preserves it, OR
  - Document that `feedback_bias` must be re-applied after any regen, OR
  - Move `feedback_bias` to a separate `feedback_bias.csv` file (one column, 81 rows). Less elegant but more robust to regen.
  - Recommend the first option: extend the writer to emit `feedback_bias` (default 0). Phase 5 plan should touch `run_from_config.py` lines 539–546 (`metadata.append({...})`).

## Code Examples

Verified patterns from this repository.

### PA endpoint write — minimal save_results extension (Python)
```python
# Source: physicsTask/experiment/runner.py save_results() lines 783-794
# Add this block after the existing full_paths.csv write:

aligned_data = {}
for run in self.results:
    run_idx = run["run_index"]
    objC_full = run["C_pos"]   # PA-aligned cubeA
    objD_full = run["D_pos"]   # PA-aligned cubeB
    aligned_data[f"path{run_idx}_objA_x"] = [pos[0] for pos in objC_full]
    aligned_data[f"path{run_idx}_objA_y"] = [pos[1] for pos in objC_full]
    aligned_data[f"path{run_idx}_objB_x"] = [pos[0] for pos in objD_full]
    aligned_data[f"path{run_idx}_objB_y"] = [pos[1] for pos in objD_full]

df_aligned = pd.DataFrame({k: pd.Series(v) for k, v in aligned_data.items()})
df_aligned.to_csv(output_path / "full_paths_aligned.csv", index=False)
```

### PA endpoint pre-extraction — JS bootstrap (parallel to existing PV)
```javascript
// Source: jspsych/src/experiment.js — alongside lines 91-104
let trueEndpoints = null;
let paEndpoints   = null;

if (CONFIG.FEEDBACK.enabled) {
  try {
    const fullPaths = await loadFullPaths(CONFIG.FULL_PATHS_CSV_URL);
    trueEndpoints = extractTrueEndpoints(fullPaths, CONFIG.NUM_TRIALS);
  } catch (err) {
    console.warn('Feedback: full_paths.csv unavailable; using live endpoints.', err.message);
  }
  try {
    const fullPathsPa = await loadFullPaths(CONFIG.FULL_PATHS_ALIGNED_CSV_URL);
    paEndpoints = extractTrueEndpoints(fullPathsPa, CONFIG.NUM_TRIALS);
  } catch (err) {
    console.warn('Feedback: full_paths_aligned.csv unavailable; bias collapses to PV.', err.message);
  }
}
```

### Metadata loader extension — feedback_bias column
```javascript
// Source: jspsych/src/utils/csv-loader.js loadMetadata, lines 145-155
for (const row of result.data) {
  const n = row['path_number'];
  if (n === null || n === undefined) {
    console.warn('CSV loader: metadata row missing path_number, skipping:', row);
    continue;
  }
  // ── Phase 5: parse feedback_bias with safe default ─────────────────
  const rawBias = row['feedback_bias'];
  const bias = (rawBias === null || rawBias === undefined || rawBias === '')
    ? CONFIG.FEEDBACK.default_bias
    : Number(rawBias);
  if (!Number.isFinite(bias)) {
    console.warn(`CSV loader: feedback_bias "${rawBias}" not numeric for path ${n}; defaulting to ${CONFIG.FEEDBACK.default_bias}`);
  }
  metadata[n] = {
    cueSizeA:     row['cueSizeA'],
    cueSizeB:     row['cueSizeB'],
    feedbackBias: Number.isFinite(bias) ? bias : CONFIG.FEEDBACK.default_bias,
  };
}
```

### Bias-scalar endpoint resolution (replacement for endpoint_mode switch)
```javascript
// Source: jspsych/src/plugins/feedback-trial.js createFeedbackTrial, replacement for lines 269-289
export function createFeedbackTrial(trialIndex, trueEndpoints, paEndpoints, biasOverride, jsPsychInstance) {
  const bias = (typeof biasOverride === 'number' && Number.isFinite(biasOverride))
    ? biasOverride
    : CONFIG.FEEDBACK.default_bias;

  // Resolve PV endpoint (existing logic — lines 252-267 unchanged)
  const pvX = trueEndpoints?.[trialIndex]?.x;
  const pvY = trueEndpoints?.[trialIndex]?.y;

  // Resolve PA endpoint (NEW — falls back to PV when aligned CSV is missing)
  const paX = paEndpoints?.[trialIndex]?.x ?? pvX;
  const paY = paEndpoints?.[trialIndex]?.y ?? pvY;

  // Linear interpolation: bias=0 → PV, bias=1 → PA, real-valued unrestricted
  const feedbackX = pvX + bias * (paX - pvX);
  const feedbackY = pvY + bias * (paY - pvY);

  return {
    type: FeedbackTrialPlugin,
    trial_index: trialIndex,
    catch_x: () => { /* unchanged from existing lines 294-299 */ },
    catch_y: () => { /* unchanged from existing lines 300-305 */ },
    feedback_endpoint_x: feedbackX,
    feedback_endpoint_y: feedbackY,
    pv_endpoint_x: pvX,                         // NEW — for reward_target
    pv_endpoint_y: pvY,                         //       distance computation
    pa_endpoint_x: paX,                         // NEW
    pa_endpoint_y: paY,                         // NEW
    feedback_bias: bias,                        // NEW — for trial logging
    canvas_width:  window.innerWidth,
    canvas_height: window.innerHeight,
    data: { trial_part: 'feedback', trial_index: trialIndex },
  };
}
```

### Reward-target dispatch (in plugin trial method)
```javascript
// Source: jspsych/src/plugins/feedback-trial.js trial(), insert after line 124 (errorDistance)
// Existing errorDistance is now "displayedDistance"
const displayedDistance = errorDistance;

// Compute scoring distance per CONFIG.FEEDBACK.reward_target
const target = CONFIG.FEEDBACK.reward_target;
let scoringEndpointX, scoringEndpointY;
if (target === 'pv') {
  scoringEndpointX = trial.pv_endpoint_x; scoringEndpointY = trial.pv_endpoint_y;
} else if (target === 'pa') {
  scoringEndpointX = trial.pa_endpoint_x; scoringEndpointY = trial.pa_endpoint_y;
} else {  // 'displayed' (default)
  scoringEndpointX = trial.feedback_endpoint_x; scoringEndpointY = trial.feedback_endpoint_y;
}
const sdx = trial.catch_x - scoringEndpointX;
const sdy = trial.catch_y - scoringEndpointY;
const scoringDistance = Math.sqrt(sdx * sdx + sdy * sdy);

// updateScore is called with scoringDistance, not displayedDistance.
// existing line 174: points = updateScore(errorDistance);
//   becomes:        points = updateScore(scoringDistance);

// In finishTrial data, log BOTH for transparency:
// existing line 207-215 trialData object:
this.jsPsych.finishTrial({
  trial_part:           'feedback',
  trial_index:          trial.trial_index,
  feedback_rt:          performance.now() - trialStartTime,
  points_earned:        points,
  displayed_distance:   displayedDistance,
  scoring_distance:     scoringDistance,
  reward_target:        target,
  feedback_bias:        trial.feedback_bias,
  catch_x:              trial.catch_x,
  catch_y:              trial.catch_y,
  feedback_endpoint_x:  trial.feedback_endpoint_x,
  feedback_endpoint_y:  trial.feedback_endpoint_y,
  pv_endpoint_x:        trial.pv_endpoint_x,
  pv_endpoint_y:        trial.pv_endpoint_y,
  pa_endpoint_x:        trial.pa_endpoint_x,
  pa_endpoint_y:        trial.pa_endpoint_y,
});
```

### Distance label fix (Pitfall 4 resolution)
```javascript
// Source: jspsych/src/plugins/feedback-trial.js trial(), lines 188-189
// CURRENT (misleading):
//   const distPct = (errorDistance * 100).toFixed(1);
//   ctx.fillText(`Distance: ${distPct}%`, cw / 2, ch / 2 + 10);

// REPLACEMENT — Option B (normalised to screen diagonal):
const aspectRatio = cw / ch;
const maxDistance = Math.hypot(aspectRatio, 1);  // furthest possible click→ghost
const distPct = (scoringDistance / maxDistance * 100).toFixed(1);
ctx.fillText(`Distance: ${distPct}%`, cw / 2, ch / 2 + 10);

// Note: uses scoringDistance (matches points awarded) per Pitfall 5 fix.
```

## Plan Boundaries (Recommended Split)

The downstream consumer (gsd-planner) should split this phase into 3 plans, each independently verifiable:

### Plan 05-01: Python PA generator
**Files modified:**
- `physicsTask/experiment/runner.py` (extend `save_results()` to write `full_paths_aligned.csv`)
- `physicsTask/scripts/run_from_config.py` (extend the save_full_paths block to also save aligned)
- `physicsTask/scripts/05_generate_aligned_paths.py` (NEW — standalone npy→csv converter for back-fill)

**Outputs:**
- `jspsych/resources/full_paths_aligned.csv` (committed, ~120 rows × ~324 cols)
- Optional: `jspsych/resources/full_paths.csv` regenerated for parity (timestamp-aligned)

**Verifiable independently:** Yes — run `python -m physicsTask.scripts.run_from_config <config> --output jspsych/resources/`, confirm both CSVs are byte-comparable in column shape (`head -1 | tr ',' '\n' | wc -l` matches), confirm path count matches `CONFIG.NUM_TRIALS`.

### Plan 05-02: jsPsych bias-scalar wiring + reward target + distance fix
**Files modified:**
- `jspsych/src/config.js` (extend FEEDBACK; add FULL_PATHS_ALIGNED_CSV_URL; remove `endpoint_mode` + `custom_endpoint_offset`)
- `jspsych/src/utils/csv-loader.js` (extend `loadMetadata` for `feedback_bias` column)
- `jspsych/src/plugins/feedback-trial.js` (replace `endpoint_mode` switch with bias formula; add reward-target dispatch; fix distance label)
- `jspsych/src/experiment.js` (load PA paths in parallel to PV; pass biasOverride and paEndpoints to createFeedbackTrial)
- `jspsych/resources/trial_metadata.csv` (add `feedback_bias` column with default 0; planner decides if this is in this plan or 05-01)

**Verifiable independently:** Yes — `bias=0, reward_target='displayed'` should reproduce Phase 3 behavior exactly. Check by diffing `trialData` payloads vs Phase 3 baseline (or by running side-by-side trials with the original config).

### Plan 05-03 (or fold into 05-VERIFICATION.md): Manual UAT
**Files created:**
- `.planning/phases/05-feedback-bias-manipulation/05-VERIFICATION.md` (human_verification block, mirrors `03-VERIFICATION.md`)

**No code changes.** Pure documentation: scenario list, expected behavior, sign-off checklist.

## Manual UAT plan sketch

Mirror Phase 3's `human_verification` block (`.planning/phases/03-feedback-reward/03-VERIFICATION.md` lines 14–26). Specific scenarios from CONTEXT.md:

| # | Scenario | Setup | Expected | Why Human |
|---|----------|-------|----------|-----------|
| 1 | Bias=0 regression | feedback_bias column blank, reward_target unset/`'displayed'` | Identical to current Phase 3 — ghost ball at PV, points formula unchanged | Visual equivalence to prior runs requires browser execution |
| 2 | Bias sweep | Trial replayed 3 times with bias ∈ {0, 0.5, 1}, fixed click position | Ghost ball moves smoothly along PV→PA segment; halfway between for bias=0.5 | Position rendering on canvas |
| 3 | Reward sweep | bias=0.5 fixed; reward_target ∈ {'displayed', 'pv', 'pa'} | Points differ predictably; 'displayed' rewards clicks near halfway, 'pv' rewards clicks near where ball was shown landing, 'pa' rewards correct physics | Score logic + UX feedback consistency |
| 4 | Extreme bias rendering | bias=-0.5 and bias=1.5 | Ghost ball renders (possibly off-screen); error line still visible; no NaN values in console; scoring still produces a sensible number | Canvas overflow + error handling |
| 5 | Distance todo resolution | Run any trial; observe `Distance: NN%` label | Label is internally consistent with `+N points` (Pitfall 4 + 5 fix); user reports "distance display is correct" | Subjective UX judgment |
| 6 | trial_metadata.csv robustness | Edit feedback_bias to invalid string ("abc") | Console warning; trial defaults to bias=0; no crash | Console + behavior observation |

**Replay harness:** None exists. Phase 5 doesn't need to build one — the iteration cycle is "edit `trial_metadata.csv` and `config.js`, reload page, run a few trials". Acceptable pragmatic bar per CONTEXT.md "Manual UAT checklist (matches Phase 3 style)".

**Optional dev affordance (Claude's discretion):** read URL params at startup to override CONFIG.FEEDBACK.reward_target and bias for a specific trial: e.g., `index.html?bias=0.5&reward=pv` — costs ~10 lines in `experiment.js`, makes UAT 10x faster. Recommend including but not requiring.

## Distance-todo investigation summary

**Location:** `.planning/todos/pending/2026-04-05-fix-feedback-reward-distance.md` (read 2026-04-30)
**Stated problem:** "feedback/reward system needs to be fixed for how far off the prediction was from the true endpoint... distance calculation or display may need correction."

**Code-level inspection findings:**

1. **`Distance: NN%` label is misleading** (feedback-trial.js lines 188–189). `errorDistance` is in *PsychoPy height units* (typically 0–1.5). Multiplying by 100 and labelling as `%` reads as a percentage but is just a unit shift. With wide-screen aspect ratio, max possible distance is `Math.hypot(aspectRatio, 1) ≈ 2.06`, so values up to 206% are possible. **Most likely root cause** of user complaint.

2. **Streak-vs-color threshold mismatch.** `streak_threshold = 0.15` (config.js line 88) — close enough for streak. `error_line_thresholds[0].max = 0.10` — close enough for green. So a click at error 0.12 fires the streak (counts as "close") but renders the line YELLOW (not "close"). User-facing inconsistency.

3. **Reward formula scaling.** `points = max(0, 100 - error * 100)`. With `error_max ≈ 2.06`, points can hit 0 well before clicking the worst possible spot. With `error_max ≈ 1.0` (catch-zone-bounded), score curve is OK.

4. **Distance computed against displayed endpoint, not PV** — was this the user's intent? Today, `feedback_endpoint = pv` (since `endpoint_mode = 'pv'`), so distance is against PV. After Phase 5, distance against displayed endpoint may not equal distance against PV. CONTEXT.md mandates "honest scoring" — Phase 5 fixes this by tying displayed distance to scoring distance via `reward_target`.

**Recommended Phase 5 fix:** Item (1) is a clear bug — fix it (Option B normalisation in Code Examples). Item (2) is a minor UX paper cut — call it out as a planner micro-decision. Item (4) is automatically resolved by reward_target plumbing. Item (3) is fine for now.

**Confidence:** MEDIUM. The original todo lacks a reproducer ("user reported during Phase 4 checkpoint review"). Plan should include a brief re-verification step where the user describes what they actually saw, BEFORE committing to a specific fix. The most likely intent is (1) — the `%` label is the only thing that *looks wrong* on the screen.

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| Three-mode endpoint_mode switch ('pv'/'pa'/'custom') | Bias-scalar interpolation `pv + bias*(pa-pv)` | Phase 5 | Single math expression covers PV, PA, and any extrapolation; cleaner config |
| Score against displayed endpoint always | Configurable `reward_target` | Phase 5 | Decouples display from scoring; supports PA-rewarding studies independent of PV-displayed feedback |
| `Distance: X%` (misleading units) | `Distance: X%` (normalised to screen diagonal) | Phase 5 | UX honesty |
| `dual_endpoint` flag (Phase 3 design) | Single endpoint at bias-interpolated point | commit `237a782` (2026-04-05) | Already happened; CONTEXT.md handles this |

**Deprecated/outdated as of Phase 5:**
- `CONFIG.FEEDBACK.endpoint_mode` — superseded by `default_bias` (recommend deletion, no shim)
- `CONFIG.FEEDBACK.custom_endpoint_offset` — was unused; expressible via bias if needed

## Open Questions

1. **trial_metadata.csv ownership: hand-edited config or auto-generated artifact?**
   - What we know: `trial_metadata.csv` is currently auto-generated by `run_from_config.py` (lines 568–571) but is also the natural place to put per-trial bias values (per CONTEXT.md decision).
   - What's unclear: How does the user re-apply bias values after a regen?
   - Recommendation: Either extend the generator to emit `feedback_bias` (default 0, preserving any user-set values across regens) OR keep bias in a separate file (`feedback_bias.csv`). Default to the former. Planner should pick after a quick chat with the user.

2. **Distance-todo precise intent.**
   - What we know: The todo says "distance calculation or display may need correction" — vague.
   - What's unclear: Whether the user objected to the unit (height units vs %), the formula, the displayed value, or something else entirely.
   - Recommendation: Plan 05-02 includes a 1-minute conversation with the user before implementing the fix. Default to fixing the `%` label (most defensible interpretation).

3. **Streak threshold semantics under reward_target.**
   - What we know: `streak_threshold = 0.15` is in height units. Same for any reward_target since all distances use the same metric.
   - What's unclear: Whether streak should fire at the *displayed* close-ness or the *scoring* close-ness when these differ.
   - Recommendation: Streak follows scoring distance (matches CONTEXT.md "streak threshold follows the reward target"). This is the implementation given in Code Examples.

4. **PA generator for `michotte_angle` and `two_random` block types.**
   - What we know: `apply_physics_conditions` (runner.py lines 213–243) is called *only on cubeA/cubeB* — cubeC/cubeD are pristine deepcopies. But `setup_initial_conditions` (lines 286–408) is called BEFORE the deepcopy; if it sets non-deterministic initial conditions (e.g., `random.choice([-75, -60, 60, 75])` for michotte_angle, line 341), then C/D have THE SAME random initial conditions — that's actually correct for our purposes.
   - What's unclear: Nothing — this is fine. PA = "what would have happened with no manipulation but the same initial conditions". cubeC/cubeD already encode that. Confirmed by direct read.
   - Recommendation: No special handling needed for non-Michotte block types.

5. **Should `experiment.js` validate alignment between `paEndpoints.length` and `trueEndpoints.length`?**
   - What we know: Both come from independent CSVs that should have parallel `path{n}` columns.
   - What's unclear: How loud should the failure mode be?
   - Recommendation: `console.warn` (not throw) on mismatch — graceful degradation lets the experiment run with bias=0 effective behavior. Planner's call.

## Sources

### Primary (HIGH confidence — direct source reads of this repo, 2026-04-30)
- `jspsych/src/plugins/feedback-trial.js` — current endpoint resolution, scoring, distance display
- `jspsych/src/utils/score-tracker.js` — point formula, streak logic
- `jspsych/src/utils/csv-loader.js` — `loadFullPaths`, `extractTrueEndpoints`, `loadMetadata`
- `jspsych/src/utils/coordinates.js` — height-unit ↔ pixel conversion
- `jspsych/src/config.js` — current CONFIG.FEEDBACK shape (no `dual_endpoint`)
- `jspsych/src/experiment.js` — timeline assembly, feedback wiring
- `physicsTask/experiment/runner.py` — `run_single_trial` (PA via cubeC/cubeD), `save_results` (writes full_paths.csv, NOT full_paths_aligned)
- `physicsTask/scripts/run_from_config.py` — full_paths.csv writer, metadata writer
- `physicsTask/scripts/generate_refs.py` — sidecar JSON convention
- `jspsych/resources/full_paths.csv` — schema confirmed (columns `path{n}_objA_x`, etc.)
- `jspsych/resources/trial_metadata.csv` — current schema (`path_number, original_trial, cueSizeA, cueSizeB`)
- `examples/example_batch_data.npy` — confirmed PA fields exist (`C_pos`, `D_pos`, etc.) via `np.load(..., allow_pickle=True)`
- `.planning/phases/03-feedback-reward/03-RESEARCH.md` — prior research (some content outdated by commit 237a782)
- `.planning/phases/03-feedback-reward/03-VERIFICATION.md` — Phase 3 UAT format reference
- `.planning/STATE.md` — project conventions, decisions
- `.planning/todos/pending/2026-04-05-fix-feedback-reward-distance.md` — todo content
- `.planning/REQUIREMENTS.md` — FDBK-* requirements

### Secondary (MEDIUM confidence)
- None for this phase — all findings are direct source reads.

### Tertiary (LOW confidence)
- None.

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH — no new dependencies; verified against package.json and existing imports
- Architecture (Python PA generator reuses cubeC/cubeD): HIGH — direct read of runner.py confirms parallel sim is already there
- Architecture (JS bias formula): HIGH — straightforward refactor of existing endpoint_mode switch
- Pitfalls: HIGH — most are derived from direct code reads of the existing implementation
- Distance-todo root cause: MEDIUM — best-guess interpretation; planner should confirm with user
- Open questions: HIGH — all are flagged as decisions not blockers

**Research date:** 2026-04-30
**Valid until:** 2026-05-30 (no fast-moving dependencies; valid until codebase changes)

## RESEARCH COMPLETE
