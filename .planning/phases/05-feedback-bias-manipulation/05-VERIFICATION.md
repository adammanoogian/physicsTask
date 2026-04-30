---
phase: 05-feedback-bias-manipulation
verified: pending
status: pending
score: 0/9 must-haves verified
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

**Phase Goal:** Generate physics-aligned (PA) endpoints, add a bias-scalar feedback mode that interpolates between stimulus-aligned (PV) and PA endpoints, verify feedback display and reward tally end-to-end, and expose per-block / per-trial config so the experimenter can manipulate how truthful the feedback is relative to what the participant actually saw.

**Verified:** pending
**Status:** pending — awaiting `/gsd:verify-phase 5` run.

## Goal Achievement (to be filled by verifier)

### Observable Truths
(Verifier fills in; rubric is the union of must-haves from 05-01-PLAN and 05-02-PLAN.)

### Required Artifacts
(Verifier fills in; rubric is the union of must-haves.artifacts from 05-01-PLAN and 05-02-PLAN.)

### Key Link Verification
(Verifier fills in; rubric is the union of must-haves.key_links from 05-01-PLAN and 05-02-PLAN.)

### Requirements Coverage

| Requirement | Status | Notes |
|-------------|--------|-------|
| FDBK-01: True endpoint available from full_paths.csv or live engine | (PRE-EXISTING — Phase 3) | Plan 05-01 adds parallel PA endpoint pipeline |
| FDBK-02: Feedback renderer shows ghost ball with color-coded error | (PRE-EXISTING — Phase 3) | Plan 05-02 extends to bias-interpolated ghost position |
| FDBK-03: Reward system tracks points, streaks, cumulative score | (PRE-EXISTING — Phase 3) | Plan 05-02 adds reward_target routing |
| FDBK-04: Feedback and reward toggleable in config | (PRE-EXISTING — Phase 3) | Unchanged |
| FDBK-05: PV vs PA dual-endpoint display | (PRE-EXISTING — Phase 3 infrastructure-ready, Phase 5 makes PA functional via bias=1) | Bias scalar replaces dual-endpoint flag with cleaner abstraction |
| TRIAL-06: Feedback trial plugin shows ghost ball | (PRE-EXISTING — Phase 3) | Plugin extended with bias parameters |
| (NEW Phase 5) BIAS-01: Per-trial bias loaded from trial_metadata.csv | TBD | Verifier checks loadMetadata + createFeedbackTrial wiring |
| (NEW Phase 5) BIAS-02: PA endpoints loaded from full_paths_aligned.csv | TBD | Verifier checks experiment.js parallel load |
| (NEW Phase 5) BIAS-03: feedback_endpoint = PV + bias × (PA - PV) | TBD | Verifier checks formula in createFeedbackTrial |
| (NEW Phase 5) BIAS-04: reward_target routes score + streak | TBD | Verifier checks reward_target dispatch in feedback-trial.js |
| (NEW Phase 5) DIST-01: Distance label normalised to screen diagonal | TBD | Verifier checks Math.hypot usage; resolves 2026-04-05 todo |

### Anti-Patterns Found
(Verifier fills in.)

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

## Verification Workflow

To run this verification:
1. Ensure Phase 5 plans 05-01 and 05-02 are complete (check their SUMMARYs in the same directory).
2. Run `/gsd:verify-phase 5`. The verifier will:
   - Read the must-haves from 05-01-PLAN.md and 05-02-PLAN.md frontmatter.
   - Run static checks (file existence, grep for required patterns).
   - Mark must-haves with truth-by-truth status.
   - Surface any gaps in a `gaps_found` block (route to `/gsd:plan-phase 5 --gaps` if so).
3. After static verification passes, execute the `human_verification` block in this file by spinning up the experiment in a browser and walking each scenario.
4. On full pass, update frontmatter:
   ```yaml
   verified: <ISO timestamp>
   status: passed
   score: 9/9 must-haves verified
   ```
5. Move `.planning/todos/pending/2026-04-05-fix-feedback-reward-distance.md` to `.planning/todos/completed/` after verifying scenario 5.

---

_Pending verification — to be run via `/gsd:verify-phase 5`._
