---
phase: 03-feedback-reward
verified: 2026-03-28T21:38:37Z
status: passed
score: 4/4 must-haves verified
re_verification:
  previous_status: gaps_found
  previous_score: 1/4
  gaps_closed:
    - Ghost ball at true endpoint with color-coded error line (green/yellow/red by distance)
    - Running score visible and updating with streak bonuses for consecutive close predictions
    - trial_index stored in physics trial data node -- catch_x/catch_y lookup now resolves correctly
  gaps_remaining: []
  regressions: []
human_verification:
  - test: Score overlay visibility and position
    expected: Fixed overlay at top-right showing Score 0 appears when main trials begin, updates after each feedback screen, and disappears at score summary screen
    why_human: CSS position:fixed rendering and z-index behavior require browser execution
  - test: Ghost ball and error line color accuracy
    expected: After a close prediction (distance <= 0.10) the dashed line is green; moderate (0.10-0.25) is yellow; far (>0.25) is red
    why_human: Canvas draw call output and color rendering require browser execution
  - test: Streak indicator in score overlay
    expected: After two or more consecutive close predictions the overlay appends a streak count indicator
    why_human: Live state accumulation across trials requires runtime execution
---

# Phase 3: Feedback and Reward Verification Report

**Phase Goal:** After each trial, participants see visual feedback on their prediction accuracy and accumulate a score
**Verified:** 2026-03-28T21:38:37Z
**Status:** passed
**Re-verification:** Yes -- after gap closure (commit edf32c2). Previous score 1/4, now 4/4.

## Goal Achievement

### Observable Truths

| # | Truth | Status | Evidence |
|---|-------|--------|----------|
| 1 | Ghost ball at true endpoint with color-coded error line (green/yellow/red) | VERIFIED | errorColor() in feedback-trial.js lines 132-138 iterates CONFIG.FEEDBACK.error_line_thresholds; green <= 0.10, yellow <= 0.25, red beyond (error_line_color_far #ff4444 in config.js line 89). Error distance computed lines 127-129, passed to errorColor() at line 142. |
| 2 | Running score visible and updating with streak bonuses for consecutive close predictions | VERIFIED | currentStreak state in score-tracker.js line 22. Increments when errorDistanceNorm <= streak_threshold (line 85), resets on miss (line 91). Bonus = streak_bonus * (currentStreak - 1) when streak >= 2 (lines 87-89). Overlay text appends streak indicator (lines 99-100). |
| 3 | Feedback and reward toggleable in config, clean disable | VERIFIED (unchanged) | CONFIG.FEEDBACK.enabled=false gates all feedback trials (lines 184, 301-303), score overlay creation (line 106), full_paths.csv loading (line 91), score summary screen (line 311). No feedback DOM or network activity when disabled. |
| 4 | Dual-endpoint mode infrastructure ready; gracefully deferred pending PA data file | VERIFIED | Plugin renders two labeled ghost balls (PV+PA) when pa_endpoint_x is non-null (feedback-trial.js lines 181-200). pa_endpoint_x/y are null (lines 332-333) with clear comment documenting that full_paths_aligned.csv is required. Single-ball fallback is current behavior. |

**Score:** 4/4 truths verified

### Required Artifacts

| Artifact | Expected | Status | Details |
|----------|----------|--------|---------|
| jspsych/src/config.js | FEEDBACK block with thresholds and streak config | VERIFIED | Lines 69-93: error_line_thresholds array (green/yellow), error_line_color_far (red), streak_threshold: 0.15, streak_bonus: 10 |
| jspsych/src/utils/score-tracker.js | Score overlay with streak tracking | VERIFIED | 143 lines. currentStreak state (line 22), streak increment/reset in updateScore() (lines 85-92), bonus points formula (lines 87-89), streak text in overlay (lines 99-100) |
| jspsych/src/plugins/feedback-trial.js | Ghost ball, color-coded error line, dual-endpoint support | VERIFIED | 342 lines. errorColor() distance-threshold function (lines 132-138), dashed line with errorColor(errorDistance) at line 142, dual ghost balls with PV/PA labels (lines 156-200), createFeedbackTrial helper with lazy catch_x/catch_y lookup (lines 279-341) |
| jspsych/src/experiment.js | trial_index in physics trial data node | VERIFIED | Line 276: data node includes trial_part and trial_index: i -- the key that createFeedbackTrial lazy lookup filters on |
| jspsych/src/utils/csv-loader.js | loadFullPaths and extractTrueEndpoints | VERIFIED (unchanged) | Both functions present; called when FEEDBACK.enabled in experiment.js lines 93-94 |

### Key Link Verification

| From | To | Via | Status | Details |
|------|----|-----|--------|---------|
| experiment.js | feedback-trial.js | createFeedbackTrial(i, trueEndpoints, jsPsych) | WIRED | Called for example trial (line 184) and all 81 main trials when FEEDBACK.enabled (line 302) |
| experiment.js | score-tracker.js | initScoreOverlay, showScore, hideScore, getTotal, getTrialCount | WIRED | All 5 functions imported line 38, called at correct lifecycle points |
| feedback-trial.js | physics trial data | jsPsych.data.get().filter({ trial_part, trial_index }) | WIRED | Filter key trial_index now present in physics trial data node (experiment.js line 276); lookup returns correct row |
| feedback-trial.js | score-tracker.js | updateScore(errorDistance) | WIRED | Called when CONFIG.FEEDBACK.show_score (feedback-trial.js line 220) |
| feedback-trial.js | error line color logic | errorColor(errorDistance) | WIRED | Distance computed lines 127-129, errorColor() invoked at line 142, result set as strokeStyle |
| config.js | score-tracker.js | streak_threshold, streak_bonus | WIRED | score-tracker.js reads both keys from CONFIG.FEEDBACK at lines 85 and 88 |

### Requirements Coverage

| Requirement | Status | Blocking Issue |
|-------------|--------|----------------|
| FDBK-01: True endpoint available from full_paths.csv or live engine | SATISFIED | loadFullPaths / extractTrueEndpoints wired in experiment.js; live fallback reads from physics-trial.js data |
| FDBK-02: Feedback renderer shows ghost ball with color-coded error | SATISFIED | errorColor() applies green/yellow/red thresholds; ghost ball rendered at true endpoint |
| FDBK-03: Reward system tracks points, streaks, cumulative score | SATISFIED | Linear scoring + streak bonus in updateScore(); currentStreak state; overlay updated each trial |
| FDBK-04: Feedback and reward toggleable in config (clean disable) | SATISFIED | FEEDBACK.enabled=false gates all feedback and score elements |
| FDBK-05: Physics-aligned vs physics-violating dual-endpoint display | INFRASTRUCTURE READY | Plugin supports dual rendering; deferral to full_paths_aligned.csv documented in code comments |
| TRIAL-06: Feedback trial plugin shows ghost ball and error line | SATISFIED | Ghost ball, color-coded dashed error line, crosshair, catch zone, press-any-key all rendered |

### Anti-Patterns Found

| File | Line | Pattern | Severity | Impact |
|------|------|---------|----------|--------|
| jspsych/src/plugins/feedback-trial.js | 332-333 | pa_endpoint_x: null hardcoded | Info | Intentional deferral pending full_paths_aligned.csv; single-ball fallback works correctly |

No blocker or warning-level anti-patterns found. The null PA endpoint is by design with a clear code comment documenting the deferral.

### Human Verification Required

#### 1. Score Overlay Visibility and Position

**Test:** Run the experiment with CONFIG.FEEDBACK.enabled=true and show_score=true. Proceed past the example trial into the main trial block.
**Expected:** A fixed overlay at top-right showing Score 0 appears at the start of the first main trial, updates after each feedback screen, and disappears when the score summary screen appears.
**Why human:** CSS position:fixed rendering, z-index layering above canvas, and DOM text updates require browser execution.

#### 2. Ghost Ball and Error Line Color Accuracy

**Test:** Complete three physics trial click sequences -- one close, one moderate, one far from the true endpoint.
**Expected:** Close prediction (distance <= 0.10): dashed line is green. Moderate (0.10-0.25): yellow. Far (> 0.25): red.
**Why human:** Canvas strokeStyle and draw call output require browser rendering to verify.

#### 3. Streak Indicator in Score Overlay

**Test:** Make two or more consecutive close predictions (distance <= 0.15 in height units).
**Expected:** After the second consecutive close prediction the overlay appends a streak count indicator. After a miss the streak indicator disappears.
**Why human:** Live streak state accumulation across trials requires runtime execution.

### Gaps Summary

All three gaps from the initial verification are confirmed closed.

**Gap 1 (trial_index data key) -- closed.** experiment.js line 276 now writes trial_index: i into the physics trial data node alongside trial_part. The createFeedbackTrial lazy lookup filters on both keys and now resolves to the correct row, giving accurate catch_x/catch_y values.

**Gap 2 (color-coded error line) -- closed.** CONFIG.FEEDBACK.error_line_thresholds array in config.js defines green (<= 0.10) and yellow (<= 0.25) bands. error_line_color_far (#ff4444) handles the red far case. The errorColor(dist) function in feedback-trial.js iterates the array and returns the matching color, which is applied as strokeStyle for the dashed error line.

**Gap 3 (streak bonuses) -- closed.** score-tracker.js tracks currentStreak state, increments it for errorDistanceNorm <= streak_threshold, awards streak_bonus * (currentStreak - 1) bonus points when streak >= 2, resets to 0 on a miss, and appends a streak indicator to the overlay text.

**Gap 4 (dual-endpoint) -- intentionally deferred, infrastructure verified.** Plugin renders two labeled ghost balls correctly when pa_endpoint_x is non-null. Current behavior is single-ball mode (pa values null) pending full_paths_aligned.csv.

---

_Verified: 2026-03-28T21:38:37Z_
_Verifier: Claude (gsd-verifier)_
