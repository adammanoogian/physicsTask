---
phase: 05-feedback-bias-manipulation
verified: 2026-04-30T08:15:00Z
status: human_needed
score: 10/10 static must-haves verified (9 manual UAT scenarios pending)
human_verification:
  - test: Bias=0 regression check
    expected: |
      With trial_metadata.csv:feedback_bias all 0 and CONFIG.FEEDBACK.reward_target='displayed' (defaults),
      the experiment is visually and numerically identical to Phase 3:
      - Ghost ball renders at the same PV endpoint as before Phase 5.
      - Points awarded match the Phase 3 score formula.
      - Streak indicator behaves identically.
      - Distance label reads a sensible 0-100% value (NEW: now normalised to screen diagonal).
    why_human: Visual equivalence to prior runs requires browser-rendered comparison; canvas pixel positions and DOM overlay text cannot be diffed offline.

  - test: Bias sweep across {0, 0.5, 1}
    expected: |
      For a single trial (e.g., trial 0) replayed three times with feedback_bias values 0, 0.5, 1.0:
      - bias=0 -> ghost ball at PV endpoint (matches Phase 3).
      - bias=0.5 -> ghost ball halfway between PV and PA endpoints.
      - bias=1.0 -> ghost ball at PA endpoint (loaded from full_paths_aligned.csv).
      Ghost ball position moves smoothly along the PV->PA segment; no jumps or NaN.
      Tested most visibly on michotte/manipulated trials where PV != PA.
    why_human: Ghost ball position rendering is canvas pixel output; verifying smooth interpolation requires browser execution.

  - test: Reward target sweep across {displayed, pv, pa}
    expected: |
      With feedback_bias=0.5 fixed and reward_target in {'displayed', 'pv', 'pa'} swept:
      - 'displayed' -> points reward clicks near the rendered ghost ball (halfway between PV and PA).
      - 'pv' -> points reward clicks near the PV endpoint (where the participant actually saw the ball land).
      - 'pa' -> points reward clicks near the PA endpoint (correct un-manipulated physics).
      Points number on screen matches the +N points logged in the data CSV (honest scoring per CONTEXT.md).
      Distance label is internally consistent with the points awarded under each reward_target.
    why_human: Score logic + UX consistency requires real participant interaction (clicks at varying positions) to confirm the dispatch routes correctly.

  - test: Extreme bias rendering (bias=-0.5, bias=1.5)
    expected: |
      With feedback_bias=-0.5 and feedback_bias=1.5 set on test trials:
      - Ghost ball renders without NaN or canvas crash, even if its position is outside the visible canvas.
      - Error line still renders connecting the participant's click to the (possibly off-screen) ghost ball position.
      - Points formula produces a finite, sensible number (does not throw or produce NaN).
      - No console errors, no canvas paint failures.
    why_human: Canvas overflow + extreme-value handling requires browser execution; offline static analysis cannot guarantee runtime safety.

  - test: Distance label resolution (2026-04-05-fix-feedback-reward-distance todo)
    expected: |
      The Distance: NN.N% label on the feedback screen now reads a true percentage:
      - Close clicks (errorDistance ~0.05 height units) -> label reads ~2-5%.
      - Moderate clicks (~0.20 height units) -> label reads ~10-15%.
      - Far clicks (errorDistance ~1.0 height units) -> label reads ~50%.
      - The percentage is normalised to the screen diagonal (Math.hypot(aspectRatio, 1)) so it never exceeds ~100% for any in-canvas click.
      - Distance label and points number correlate consistently (smaller distance -> more points).
      - Under reward_target='pa' or 'pv', the displayed Distance matches the scoring distance (not the displayed-ghost distance) per Pitfall 5 fix.
    why_human: Subjective UX judgment -- "the percentage looks right and matches the points" requires human review.

  - test: Malformed feedback_bias robustness
    expected: |
      With trial_metadata.csv:feedback_bias edited to a non-numeric value (e.g., "abc" or "0,5" -- locale-mangled decimal):
      - Console shows a warn message: 'CSV loader: feedback_bias "abc" not numeric for path N; defaulting to 0'.
      - The trial defaults to bias=0 silently (PV endpoint shown).
      - No crash, no NaN, no canvas failure.
    why_human: Console output + behavioural confirmation requires browser execution.

  - test: PA CSV missing graceful degradation
    expected: |
      With jspsych/resources/full_paths_aligned.csv removed (or renamed to simulate a missing file):
      - Console shows a warn message: 'Feedback: Could not load full_paths_aligned.csv -- bias formula will collapse to PV...'
      - The experiment runs to completion without crash.
      - All bias values effectively collapse to 0 (ghost ball always at PV).
      - This is the backwards-compatible degradation path -- Phase 3 builds shipped without an aligned CSV and must continue to work.
    why_human: Verifies the file-load fallback path; requires browser to execute the catch block.

  - test: Score and streak follow reward_target
    expected: |
      With reward_target='pa' and bias=0:
      - Participant sees ghost ball at PV (because bias=0).
      - Score is computed against PA endpoint (because reward_target='pa').
      - On consecutive close clicks to the PA endpoint (which is NOT where the ghost ball is shown), the streak indicator fires.
      This confirms streak threshold is evaluated against scoring distance, not displayed distance (matches CONTEXT.md decision: "streak threshold follows the reward target").
    why_human: Streak state accumulation is a runtime behaviour requiring multiple consecutive trials.

  - test: Per-trial bias values applied correctly
    expected: |
      With trial_metadata.csv edited so trial 0 has feedback_bias=0, trial 1 has feedback_bias=1, trial 2 has feedback_bias=0.5:
      - Trial 0 ghost ball at PV.
      - Trial 1 ghost ball at PA.
      - Trial 2 ghost ball halfway between.
      Verifies the per-trial column read end-to-end (CSV -> loadMetadata -> metadata[i].feedbackBias -> createFeedbackTrial).
    why_human: Cross-trial state propagation requires the full pipeline to run.
---

# Phase 5: Feedback Bias Manipulation Verification Report

**Phase Goal:** Generate physics-aligned (PA) endpoints, add a bias-scalar feedback mode that interpolates between stimulus-aligned (PV) and PA endpoints, verify feedback display and reward tally end-to-end, and expose per-block / per-trial config so the experimenter can manipulate how truthful the feedback is relative to what the participant actually saw. Plus: resolve pending todo `2026-04-05-fix-feedback-reward-distance.md`.

**Verified:** 2026-04-30T08:15:00Z
**Status:** human_needed -- all 10 static must-haves verified; 9 manual UAT scenarios pending browser execution.
**Re-verification:** No -- initial verification of authored scaffold.

## Goal Achievement

### Observable Truths

| #   | Truth                                                                                                                | Status     | Evidence                                                                                                                                                                                                                                                                                                                                                                                          |
| --- | -------------------------------------------------------------------------------------------------------------------- | ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | full_paths_aligned.csv exists with parallel schema to full_paths.csv                                                 | VERIFIED | `jspsych/resources/full_paths_aligned.csv` exists; both CSVs have 324 columns and 301 rows (header + 300 data rows). Python check confirms `list(pv.columns) == list(pa.columns)` is True; 47/81 trials show PV != PA on objB_x final value, confirming PA branch is genuinely different from PV.                                                                                                |
| 2   | feedback_bias column in trial_metadata.csv (default 0)                                                               | VERIFIED | `head -1 jspsych/resources/trial_metadata.csv` reports `path_number,original_trial,cueSizeA,cueSizeB,feedback_bias`. `awk` of column 5 (rows>1) returns single unique value `0`. Last column position preserved per Pitfall 8 guidance.                                                                                                                                                          |
| 3   | Bias formula `pv + bias * (pa - pv)` present in feedback-trial.js                                                    | VERIFIED | `feedback-trial.js:369-370` (eager path): `feedbackX = pvX + bias * (paX - pvX); feedbackY = pvY + bias * (paY - pvY);`. `feedback-trial.js:358-367` (lazy closure path): same formula wrapped for live-mode lookups.                                                                                                                                                                            |
| 4   | bias=0 reproduces Phase 3 behaviour (PV-only ghost ball)                                                             | VERIFIED | `feedback-trial.js:317-320`: `bias = biasOverride ?? CONFIG.FEEDBACK.default_bias` (which is 0). `feedback-trial.js:344-349`: when paEndpoints is null, `paX = pvX` so formula reduces to `pvX + 0 * 0 = pvX`. CONFIG.FEEDBACK.reward_target default is `'displayed'` (config.js:85), which routes scoring against the displayed (PV) endpoint exactly as Phase 3 did.                            |
| 5   | reward_target dispatch routes BOTH score AND streak to chosen endpoint distance                                      | VERIFIED | `feedback-trial.js:158-172` reads `CONFIG.FEEDBACK.reward_target` and computes `scoringDistance` against {displayed, pv, pa} endpoint. `feedback-trial.js:223` calls `points = updateScore(scoringDistance)`. `score-tracker.js:85` streaks on its single argument (`errorDistanceNorm <= streak_threshold`), so streak automatically follows scoringDistance.                                  |
| 6   | Honest scoring: Distance label = points endpoint                                                                     | VERIFIED | `feedback-trial.js:246` uses `scoringDistance` for the Distance label: `(scoringDistance / maxDistance * 100).toFixed(1)`. Same `scoringDistance` drives `updateScore(scoringDistance)` at line 223. Single source for both label and points = guaranteed consistent under any reward_target.                                                                                                   |
| 7   | PA-CSV-missing graceful collapse (paEndpoint = pvEndpoint)                                                           | VERIFIED | `experiment.js:109-127`: try-catch around `loadFullPaths(CONFIG.FULL_PATHS_ALIGNED_CSV_URL)`; on failure, `paEndpoints` stays null and console.warn fires with the documented message. `feedback-trial.js:344-349`: `paX = (paEndpoints && paEndpoints[trialIndex] !== undefined) ? paEndpoints[trialIndex].x : pvX` -- silent collapse to PV-only when PA missing.                                |
| 8   | endpoint_mode and custom_endpoint_offset removed cleanly                                                             | VERIFIED | `grep -rn "endpoint_mode\|custom_endpoint_offset" jspsych/src/` returns zero matches across the entire jspsych source tree. Clean migration per Research Pattern 4.                                                                                                                                                                                                                              |
| 9   | distance-todo resolved (Math.hypot normalisation + file migration)                                                   | VERIFIED | `feedback-trial.js:244-246`: `aspectRatio = cw/ch`, `maxDistance = Math.hypot(aspectRatio, 1)`, `distPct = (scoringDistance / maxDistance * 100)`. `.planning/todos/pending/2026-04-05-fix-feedback-reward-distance.md` is gone; `.planning/todos/completed/2026-04-05-fix-feedback-reward-distance.md` exists (20 lines) with the resolution note containing both `Resolved 2026-04-30` and `Math.hypot`. |
| 10  | 05-VERIFICATION.md has 9 human UAT scenarios                                                                         | VERIFIED | `grep -c "^  - test:" .planning/phases/05-feedback-bias-manipulation/05-VERIFICATION.md` returns 9 (line numbers 7, 17, 27, 37, 46, 57, 65, 74, 83). Each maps 1:1 to a numbered #### body section.                                                                                                                                                                                              |

**Score:** 10/10 static must-haves verified (9 manual UAT scenarios pending browser execution)

### Required Artifacts

| Artifact                                                                  | Expected                                                                                  | Status                       | Details                                                                                                                                                                                                                                                                                              |
| ------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- | ---------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `jspsych/resources/full_paths_aligned.csv`                                | PA endpoint trajectories, 324 cols x 301 rows                                             | VERIFIED (substantive+wired) | 324 cols x 301 rows; column-name parity with full_paths.csv; loaded by `experiment.js:110` via `loadFullPaths(CONFIG.FULL_PATHS_ALIGNED_CSV_URL)`.                                                                                                                                                  |
| `jspsych/resources/trial_metadata.csv`                                    | feedback_bias column (default 0)                                                          | VERIFIED (substantive+wired) | Header: `path_number,original_trial,cueSizeA,cueSizeB,feedback_bias`. All 81 rows have `feedback_bias=0`. Loaded by `loadMetadata` (csv-loader.js:152-176); exposed as `metadata[n].feedbackBias`.                                                                                                  |
| `physicsTask/experiment/runner.py` (save_results extension)               | Writes full_paths_aligned.csv from C_pos/D_pos                                            | VERIFIED (substantive)       | `runner.py:787` declares `aligned_data = {}`; lines 798-801 populate from `objC_full/objD_full`; line 809 writes `output_path / "full_paths_aligned.csv"`; verbose-print line 845 mentions the new file.                                                                                            |
| `physicsTask/scripts/run_from_config.py` (lockstep PV+PA writer + metadata `feedback_bias: 0`) | Single shared `full_path_counter`; metadata writer adds feedback_bias            | VERIFIED (substantive)       | Single increment site at line 647 (`full_path_counter += 1`); both writers (lines 618-627 PV, 634-643 PA) use the same counter. Metadata writer line 550 emits `"feedback_bias": 0`.                                                                                                                |
| `jspsych/src/config.js` (CONFIG.FEEDBACK + FULL_PATHS_ALIGNED_CSV_URL)    | default_bias, reward_target, FULL_PATHS_ALIGNED_CSV_URL                                   | VERIFIED (substantive+wired) | Line 78: `default_bias: 0`; line 85: `reward_target: 'displayed'`; line 105: `FULL_PATHS_ALIGNED_CSV_URL: 'resources/full_paths_aligned.csv'`. No endpoint_mode/custom_endpoint_offset references remain.                                                                                          |
| `jspsych/src/utils/csv-loader.js` (loadMetadata feedback_bias parsing)    | Safe Number coercion, console.warn on malformed                                           | VERIFIED (substantive+wired) | Lines 152-176: blank -> default_bias; non-finite -> console.warn + default_bias; otherwise pass-through. Populates `metadata[n].feedbackBias`. Imported and used at `experiment.js:214,435`.                                                                                                          |
| `jspsych/src/plugins/feedback-trial.js` (bias formula + reward_target)    | Bias-scalar formula, reward_target dispatch, distance label fix                           | VERIFIED (substantive+wired) | All five required terms (`pv_endpoint_x`, `pa_endpoint_x`, `feedback_bias`, `reward_target`, `scoringDistance`) present. Bias formula at lines 369-370 (eager) and 358-367 (lazy). Distance label at line 246 uses `Math.hypot(aspectRatio, 1)` and `scoringDistance`. Plugin imported by experiment.js. |
| `jspsych/src/experiment.js` (parallel PA load + per-trial bias dispatch)  | paEndpoints loaded; both call sites pass paEndpoints + feedbackBias                       | VERIFIED (substantive+wired) | Lines 91-92 declare both endpoints. Lines 109-127 try-load PA with sanity-check + console.warn fallback. Two call sites at lines 210-216 (example) and 431-437 (main loop), both pass `paEndpoints` and `metadata[i]?.feedbackBias ?? CONFIG.FEEDBACK.default_bias`. No `null` passed as 3rd arg.    |
| `.planning/todos/completed/2026-04-05-fix-feedback-reward-distance.md`    | Migrated todo with resolution note appended                                               | VERIFIED                   | File exists (20 lines). Contains `Resolved 2026-04-30` (1 match) and `Math.hypot` (1 match). Original body preserved verbatim above the separator. Pending copy is gone.                                                                                                                          |

### Key Link Verification

| From                                                  | To                                                              | Via                                                                                | Status     | Details                                                                                                                                                          |
| ----------------------------------------------------- | --------------------------------------------------------------- | ---------------------------------------------------------------------------------- | ---------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `experiment.js`                                       | `jspsych/resources/full_paths_aligned.csv`                      | `loadFullPaths(CONFIG.FULL_PATHS_ALIGNED_CSV_URL)` + `extractTrueEndpoints`        | WIRED    | `experiment.js:110-111` inside try-block gated on `CONFIG.FEEDBACK.enabled`.                                                                                     |
| `experiment.js`                                       | `createFeedbackTrial` (example trial site)                      | `metadata[0]?.feedbackBias ?? CONFIG.FEEDBACK.default_bias` as 4th arg              | WIRED    | `experiment.js:210-216`: passes (0, trueEndpoints, paEndpoints, metadata[0]?.feedbackBias ?? default_bias, jsPsych).                                            |
| `experiment.js`                                       | `createFeedbackTrial` (main loop site)                          | `metadata[i]?.feedbackBias ?? CONFIG.FEEDBACK.default_bias` as 4th arg              | WIRED    | `experiment.js:431-437`: passes (i, trueEndpoints, paEndpoints, metadata[i]?.feedbackBias ?? default_bias, jsPsych).                                            |
| `feedback-trial.js:createFeedbackTrial`               | Bias formula                                                    | `feedbackX = pvX + bias * (paX - pvX)`                                              | WIRED    | Eager path lines 369-370; lazy closure path lines 358-367.                                                                                                       |
| `feedback-trial.js:trial()`                           | `score-tracker.js:updateScore`                                  | `points = updateScore(scoringDistance)` where scoringDistance derives from `reward_target` | WIRED | `feedback-trial.js:223` calls updateScore. `score-tracker.js:85` streak threshold reads its argument, so streak follows scoringDistance.                       |
| `csv-loader.js:loadMetadata`                          | `metadata[n].feedbackBias`                                      | `Number(row['feedback_bias'])` with `Number.isFinite` check                         | WIRED    | `csv-loader.js:156-176`: blank -> default; non-finite -> warn + default; finite -> pass-through.                                                                    |
| `runner.py:save_results`                              | `full_paths_aligned.csv`                                        | `pd.DataFrame from run['C_pos'] / run['D_pos']`                                     | WIRED    | runner.py:798-801 (PA build) -> 807-809 (DataFrame + to_csv).                                                                                                     |
| `run_from_config.py`                                  | `full_paths_aligned.csv` (shared full_path_counter)             | Single counter increment site at line 647                                          | WIRED    | One `full_path_counter += 1` increment; PV (lines 618-627) and PA (lines 634-643) share the counter -- drift impossible.                                          |
| `run_from_config.py:metadata writer`                  | `trial_metadata.csv:feedback_bias`                              | `metadata.append({...feedback_bias: 0})`                                            | WIRED    | `run_from_config.py:550` -- future regenerations preserve the column.                                                                                            |

### Requirements Coverage

| Requirement                                                           | Status         | Notes                                                                                                                                                          |
| --------------------------------------------------------------------- | -------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| FDBK-01: True endpoint available from full_paths.csv or live engine   | SATISFIED    | (PRE-EXISTING -- Phase 3) Plan 05-01 added parallel PA endpoint pipeline.                                                                                       |
| FDBK-02: Feedback renderer shows ghost ball with color-coded error    | SATISFIED    | (PRE-EXISTING -- Phase 3) Plan 05-02 extended to bias-interpolated ghost position; error line color preserved on displayedDistance.                             |
| FDBK-03: Reward system tracks points, streaks, cumulative score       | SATISFIED    | (PRE-EXISTING -- Phase 3) Plan 05-02 added reward_target routing -- score-tracker untouched, but updateScore receives scoringDistance.                           |
| FDBK-04: Feedback and reward toggleable in config                     | SATISFIED    | (PRE-EXISTING -- Phase 3) `CONFIG.FEEDBACK.enabled` and `show_score` unchanged.                                                                                 |
| FDBK-05: PV vs PA dual-endpoint display                               | SATISFIED    | (PRE-EXISTING -- Phase 3 infra-ready; Phase 5 makes PA functional via bias=1) Bias scalar replaces dual-endpoint flag with cleaner abstraction.                  |
| TRIAL-06: Feedback trial plugin shows ghost ball                      | SATISFIED    | (PRE-EXISTING -- Phase 3) Plugin extended with bias parameters, no regression to ghost-ball drawing code.                                                       |
| (NEW Phase 5) BIAS-01: Per-trial bias loaded from trial_metadata.csv  | SATISFIED    | csv-loader.js:152-176 + experiment.js:214,435 wire metadata[i].feedbackBias end-to-end.                                                                        |
| (NEW Phase 5) BIAS-02: PA endpoints loaded from full_paths_aligned.csv | SATISFIED    | experiment.js:110-111 + extractTrueEndpoints; 81 PA trajectories available.                                                                                    |
| (NEW Phase 5) BIAS-03: feedback_endpoint = PV + bias x (PA - PV)      | SATISFIED    | feedback-trial.js:369-370 (eager) + 358-367 (lazy).                                                                                                            |
| (NEW Phase 5) BIAS-04: reward_target routes score + streak            | SATISFIED    | feedback-trial.js:158-172 dispatch + line 223 updateScore call; streak follows via score-tracker.js:85.                                                        |
| (NEW Phase 5) DIST-01: Distance label normalised to screen diagonal   | SATISFIED    | feedback-trial.js:244-247 uses Math.hypot(aspectRatio, 1); todo migrated to completed/.                                                                        |

All 11 requirements (6 pre-existing + 5 NEW Phase 5) are SATISFIED at the static-verification level. Behavioural confirmation deferred to manual UAT (see Human Verification Required).

### Anti-Patterns Found

| File                                              | Line | Pattern | Severity | Impact |
| ------------------------------------------------- | ---- | ------- | -------- | ------ |
| --                                                 | --    | --       | --        | --      |

No TODO/FIXME/XXX/HACK comments in any of: `jspsych/src/config.js`, `jspsych/src/utils/csv-loader.js`, `jspsych/src/plugins/feedback-trial.js`, `jspsych/src/experiment.js`. No stub patterns (empty handlers, placeholder returns, console.log-only paths) introduced by Phase 5. The bias formula, reward_target dispatch, and distance label fix are all real implementations with no scaffolding.

### Human Verification Required

(See `human_verification` block in frontmatter for the full UAT checklist. Each item maps 1:1 to a frontmatter entry with the same test name.)

#### 1. Bias=0 regression check
**Test:** Run the experiment end-to-end with all feedback_bias values set to 0 (the default after Plan 05-01 ships).
**Expected:** Behaviour is visually and numerically identical to Phase 3.
**Why human:** Visual equivalence requires browser execution.

#### 2. Bias sweep across {0, 0.5, 1}
**Test:** Edit trial_metadata.csv so trial 0 has feedback_bias=0, run the trial; observe the ghost ball position. Edit to 0.5, reload, run trial 0 again; observe. Edit to 1.0, reload, run; observe.
**Expected:** Ghost ball position moves smoothly along the PV->PA segment proportional to bias.
**Why human:** Canvas position rendering must be observed.

#### 3. Reward target sweep across {displayed, pv, pa}
**Test:** Edit jspsych/src/config.js to set CONFIG.FEEDBACK.reward_target = 'pv' (then 'pa'). With bias=0.5, click in three different positions across separate trials and observe points awarded.
**Expected:** Points reward clicks near the configured target endpoint, not the displayed one (when target != 'displayed').
**Why human:** Score logic verification requires participant interaction.

#### 4. Extreme bias rendering
**Test:** Set trial 0 feedback_bias=-0.5 and trial 1 feedback_bias=1.5 in trial_metadata.csv. Run those trials.
**Expected:** Ghost ball renders without crash, even if off-canvas. Error line still draws to the (possibly invisible) ghost. Score formula produces a finite number.
**Why human:** Canvas overflow + runtime safety requires browser execution.

#### 5. Distance label resolution
**Test:** Run any trial. Click close to the ghost ball, observe Distance: NN.N% label.
**Expected:** Label reads a sensible percentage that scales with click error and never exceeds ~100% for any in-canvas click. Label and +N points correlate consistently.
**Why human:** Subjective "the percentage looks honest" judgement.

#### 6. Malformed feedback_bias robustness
**Test:** Edit trial_metadata.csv:feedback_bias to "abc" for trial 0. Reload and run trial 0.
**Expected:** Console.warn fires; trial defaults to bias=0; no crash.
**Why human:** Console output + behavioural confirmation in the browser.

#### 7. PA CSV missing graceful degradation
**Test:** Rename jspsych/resources/full_paths_aligned.csv to .bak. Reload and run any trial.
**Expected:** Console.warn fires; experiment runs; bias collapses to 0 effective (PV ghost ball regardless of bias values).
**Why human:** File-load fallback path verification.

#### 8. Score and streak follow reward_target
**Test:** Set CONFIG.FEEDBACK.reward_target = 'pa', bias=0. Click close to the PA endpoint (not the displayed PV ghost) on three consecutive trials.
**Expected:** Streak indicator fires after the second consecutive close click despite the visible ghost being elsewhere.
**Why human:** Streak state accumulation across trials.

#### 9. Per-trial bias values applied correctly
**Test:** Edit trial_metadata.csv: trial 0 -> feedback_bias=0, trial 1 -> 1, trial 2 -> 0.5. Run all three.
**Expected:** Three distinct ghost ball positions matching the bias values.
**Why human:** Cross-trial state verification.

### Gaps Summary

No static gaps. Every must-have truth is supported by substantive, wired code in the actual repository:

- The Python pipeline (runner.py + run_from_config.py) writes `full_paths_aligned.csv` in lockstep with `full_paths.csv`; a single `full_path_counter += 1` increment site guarantees PV/PA index alignment cannot drift.
- The shipped CSVs at `jspsych/resources/` have identical column counts (324) and row counts (301), and 47/81 trials show genuine PV vs PA divergence on `objB_x` final values, confirming PA is not a copy of PV.
- The JS layer wires the bias-scalar formula `pv + bias * (pa - pv)` end-to-end: csv-loader parses `feedback_bias` with safe Number coercion, experiment.js loads PA endpoints in parallel and passes per-trial bias to both `createFeedbackTrial` call sites, and feedback-trial.js implements both eager and lazy formula paths.
- The reward_target dispatch reads `CONFIG.FEEDBACK.reward_target`, computes a single `scoringDistance`, and routes it to both `updateScore` and the Distance label -- guaranteed honest scoring.
- `endpoint_mode` and `custom_endpoint_offset` are eliminated from the entire `jspsych/src/` tree (zero matches).
- The 2026-04-05 Distance label todo is resolved on disk: `Math.hypot(aspectRatio, 1)` normalisation is in place, and the todo file has been migrated from `pending/` to `completed/` with a resolution note.

What remains is **runtime behavioural verification**. The 9 manual UAT scenarios cover canvas-rendered ghost ball positions, console.warn on malformed inputs, runtime safety under extreme bias, and cross-trial streak accumulation -- none of which can be reliably checked from static inspection. Per Phase 5 CONTEXT.md's "manual UAT only" decision, these are the gating items before the phase can be marked `passed`.

## Verification Workflow

This verification was run via `/gsd:verify-phase 5`. Static checks are complete (10/10 passed). Next steps:

1. Spin up the experiment in a browser and walk each of the 9 `human_verification` scenarios above.
2. On full pass, update frontmatter:
   ```yaml
   verified: <ISO timestamp of UAT completion>
   status: passed
   score: 10/10 static + 9/9 manual UAT verified
   ```
3. If any UAT scenario fails, append a `gaps:` block to frontmatter and route to `/gsd:plan-phase 5 --gaps`.

---

_Verified: 2026-04-30T08:15:00Z (static)_
_Verifier: Claude (gsd-verifier)_
_Manual UAT: pending -- see Human Verification Required section_
