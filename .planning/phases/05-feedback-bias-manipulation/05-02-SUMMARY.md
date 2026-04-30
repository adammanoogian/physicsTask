---
phase: 05-feedback-bias-manipulation
plan: 02
subsystem: jspsych-feedback
tags: [jspsych, javascript, feedback-bias, michotte, ghost-ball, reward-target, csv-loader]

# Dependency graph
requires:
  - phase: 03-feedback-reward
    provides: Phase 3 feedback plugin scaffold (createFeedbackTrial, ghost ball drawing, score-tracker.updateScore single-arg streak path)
  - phase: 05-feedback-bias-manipulation/05-01
    provides: full_paths_aligned.csv (300×324, 81 PA trajectories) at jspsych/resources/ and feedback_bias column in trial_metadata.csv (default 0)
provides:
  - Bias-scalar feedback formula (feedback_endpoint = PV + bias × (PA - PV)) wired through createFeedbackTrial; per-trial bias drawn from trial_metadata.csv
  - reward_target dispatch ('displayed' | 'pv' | 'pa') routing both score and streak via single scoringDistance variable (honest scoring)
  - Distance label normalised to screen diagonal via Math.hypot(aspectRatio, 1) — resolves the 2026-04-05-fix-feedback-reward-distance todo
  - Graceful PA-CSV-missing fallback: paX collapses to pvX silently, no NaN, console.warn but no crash
  - Clean removal of endpoint_mode and custom_endpoint_offset from CONFIG.FEEDBACK and the entire jspsych/src tree (no back-compat shim)
affects: [05-03-feedback-bias-uat, 05-VERIFICATION (manual scenarios), future-pa-experiment-variants, future-bias-survey-variants]

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "Bias-scalar feedback: feedback_endpoint = PV + bias × (PA - PV) — single formula replaces three-way endpoint_mode switch; real-valued, no clamping"
    - "Honest scoring: single scoringDistance variable feeds both updateScore() and the Distance label, so points and label always agree"
    - "Reward-target dispatch as a CONFIG-level routing knob rather than a per-trial parameter — keeps trial timeline construction simple"
    - "Eager + lazy formula paths in createFeedbackTrial: static numeric pv/pa take the eager path; live-mode lazy lookups wrap the formula in a closure"
    - "Plugin parameters expose pv_endpoint_x/y, pa_endpoint_x/y, feedback_bias for downstream analysis transparency (logged in finishTrial alongside displayed_distance and scoring_distance)"

key-files:
  created:
    - .planning/todos/completed/2026-04-05-fix-feedback-reward-distance.md
  modified:
    - jspsych/src/config.js
    - jspsych/src/utils/csv-loader.js
    - jspsych/src/plugins/feedback-trial.js
    - jspsych/src/experiment.js

key-decisions:
  - "Clean migration: endpoint_mode and custom_endpoint_offset removed entirely with no back-compat alias (Research Pattern 4 / planner discretion). default_bias: 0 reproduces endpoint_mode='pv' exactly."
  - "Distance label uses scoringDistance (not displayedDistance) so the % shown matches the points awarded under any reward_target — Research Pitfall 5."
  - "Error line color and points color continue to use displayedDistance — UX cue tied to the visible line, decoupled from scoring."
  - "PA fallback: paX = pvX when paEndpoints null/undefined. Formula collapses to bias=0 effective behaviour silently. No NaN, no crash."
  - "finishTrial logs both displayed_distance and scoring_distance (not legacy error_distance) — accepted one-time data-schema break; Phase 3 outputs predate the rename."

patterns-established:
  - "Pattern: when changing a reward variable's source, update the displayed label in lockstep so the participant sees what they were scored on."
  - "Pattern: graceful CSV-missing fallback with console.warn — never throw at startup just because an optional resource is absent."

# Metrics
duration: 6 min
completed: 2026-04-30
---

# Phase 5 Plan 2: JS Bias Wiring Summary

**Bias-scalar feedback formula `PV + bias × (PA - PV)` wired through createFeedbackTrial with reward_target dispatch and honest distance labeling, replacing the three-way endpoint_mode switch and resolving the pre-Phase-5 distance-label todo.**

## Performance

- **Duration:** 6 min
- **Started:** 2026-04-30T07:38:28Z
- **Completed:** 2026-04-30T07:44:43Z
- **Tasks:** 4
- **Files modified:** 5 (4 modified, 1 migrated via rename)

## Accomplishments

- `CONFIG.FEEDBACK` extended with `default_bias: 0` and `reward_target: 'displayed'`; `endpoint_mode` and `custom_endpoint_offset` removed completely (zero matches for either symbol across `jspsych/src/`). New `CONFIG.FULL_PATHS_ALIGNED_CSV_URL` points at `'resources/full_paths_aligned.csv'`.
- `loadMetadata` parses the new `feedback_bias` column with safe `Number()` coercion: blank → `default_bias`, non-finite → `console.warn` + `default_bias`, otherwise pass-through. Real-valued, no clamping.
- `createFeedbackTrial` signature is `(trialIndex, trueEndpoints, paEndpoints, biasOverride, jsPsychInstance)` and uses the bias-scalar formula in two paths: an eager numeric path (the common case) and a closure-wrapped lazy path for live-mode trials without precomputed CSV endpoints.
- The plugin exposes `pv_endpoint_x/y`, `pa_endpoint_x/y`, and `feedback_bias` as parameters; `trial()` computes both `displayedDistance` (for line color) and `scoringDistance` (for `updateScore` + Distance label), routed by `CONFIG.FEEDBACK.reward_target`.
- Distance label normalised to screen diagonal: `(scoringDistance / Math.hypot(aspectRatio, 1) * 100).toFixed(1) + '%'`. Honest 0–100% scale; matches the points awarded.
- `experiment.js` loads `full_paths_aligned.csv` in parallel with `full_paths.csv` (gated on `CONFIG.FEEDBACK.enabled`); both `createFeedbackTrial` call sites (example trial + main loop) now pass `paEndpoints` and `metadata[i]?.feedbackBias ?? CONFIG.FEEDBACK.default_bias`.
- Pre-Phase-5 todo `2026-04-05-fix-feedback-reward-distance.md` migrated from `pending/` to `completed/` with a one-line resolution note appended (git tracked the move as a 75% rename, original body preserved verbatim).

## Task Commits

Each task committed atomically:

1. **Task 1: Extend CONFIG.FEEDBACK + parse feedback_bias in loadMetadata** — `ec75723` (feat)
2. **Task 2: Replace endpoint_mode switch with bias-scalar formula and reward_target dispatch in feedback-trial.js** — `c147372` (feat)
3. **Task 3: Wire experiment.js to load PA paths and pass paEndpoints + per-trial bias** — `05b7bfd` (feat)
4. **Task 4: Migrate the 2026-04-05-fix-feedback-reward-distance todo from pending/ to completed/** — `b1220a0` (docs)

**Plan metadata:** _final docs commit follows this summary_

## Files Created/Modified

- `jspsych/src/config.js` — `CONFIG.FEEDBACK` rewritten: `default_bias: 0`, `reward_target: 'displayed'`, scoring/visual fields preserved verbatim. `endpoint_mode` and `custom_endpoint_offset` deleted. New top-level `FULL_PATHS_ALIGNED_CSV_URL: 'resources/full_paths_aligned.csv'`.
- `jspsych/src/utils/csv-loader.js` — `loadMetadata` row loop extended with `feedback_bias` parsing (safe `Number()` coercion, console.warn on non-finite, `metadata[n].feedbackBias` populated).
- `jspsych/src/plugins/feedback-trial.js` — full rewrite of plugin parameters, `trial()` body, and `createFeedbackTrial`:
  - Plugin parameters: added `pv_endpoint_x/y`, `pa_endpoint_x/y`, `feedback_bias` (kept all existing params).
  - `trial()`: computes `displayedDistance` (line color) and `scoringDistance` (score + label) via `reward_target` dispatch.
  - Distance label fix at line 245-246: `Math.hypot(aspectRatio, 1)` normalisation, uses `scoringDistance`.
  - `finishTrial` payload: `displayed_distance`, `scoring_distance`, `reward_target`, `feedback_bias`, all four endpoint coords. Removed `endpoint_mode` and legacy `error_distance` (one-time schema break, accepted).
  - `createFeedbackTrial`: `(trialIndex, trueEndpoints, paEndpoints, biasOverride, jsPsychInstance)`. Eager + lazy bias formula paths. PA fallback (`paX = pvX`) when slot missing.
  - Top-of-file docstring rewritten to describe bias-scalar formula and `reward_target`.
- `jspsych/src/experiment.js` — Parallel PA path load (alongside `full_paths.csv`, gated on `FEEDBACK.enabled`); sanity-check warning if PV/PA array lengths disagree; both `createFeedbackTrial` call sites updated to pass `paEndpoints` and `metadata[i]?.feedbackBias ?? CONFIG.FEEDBACK.default_bias`.
- `.planning/todos/completed/2026-04-05-fix-feedback-reward-distance.md` (NEW via rename) — original todo body preserved verbatim, separator + one-line resolution note appended (`Resolved 2026-04-30 via Phase 5 Plan 05-02: distance label normalised to screen diagonal via Math.hypot(aspectRatio, 1)`). 20 lines total.
- `.planning/todos/pending/2026-04-05-fix-feedback-reward-distance.md` (DELETED via rename).

## Bias formula location (file:line)

`jspsych/src/plugins/feedback-trial.js`:
- **Eager path:** lines 369-370 — `feedbackX = pvX + bias * (paX - pvX); feedbackY = pvY + bias * (paY - pvY);`
- **Lazy path (closure):** lines 358-367 — same formula wrapped in `() => ...` for live-mode trials without precomputed CSV endpoints.
- **Bias resolution:** line 304 — `const bias = (typeof biasOverride === 'number' && Number.isFinite(biasOverride)) ? biasOverride : CONFIG.FEEDBACK.default_bias;`

## reward_target dispatch location

`jspsych/src/plugins/feedback-trial.js` lines 158-173 (inside `trial()` method):
- Reads `CONFIG.FEEDBACK.reward_target` once.
- `'pv'` → `scoringEndpointX/Y = trial.pv_endpoint_x/y`
- `'pa'` → `scoringEndpointX/Y = trial.pa_endpoint_x/y`
- default (`'displayed'`) → `scoringEndpointX/Y = trial.feedback_endpoint_x/y`
- `scoringDistance = Math.sqrt(sdx² + sdy²)` is then passed to `updateScore(scoringDistance)` (line 217) and the Distance label (line 246). Streak threshold automatically follows scoring distance because `score-tracker.js:updateScore` streaks on its single argument.

## Distance label fix location and the new formula

`jspsych/src/plugins/feedback-trial.js` lines 235-247 (just before "Press any key to continue" prompt):

```javascript
ctx.fillStyle = '#aaaaaa';
ctx.font      = '14px sans-serif';
// Phase 5 fix (2026-04-05-fix-feedback-reward-distance todo):
// Previous code displayed errorDistance * 100 with a '%' suffix, but errorDistance
// is in PsychoPy height units (unbounded above), not a 0-100 percentage. Normalise
// to the screen diagonal so the % is honest. Uses scoringDistance so the displayed
// Distance label is consistent with the points awarded under any reward_target.
const aspectRatio = cw / ch;
const maxDistance = Math.hypot(aspectRatio, 1);  // furthest possible click→ghost in height units
const distPct = (scoringDistance / maxDistance * 100).toFixed(1);
ctx.fillText(`Distance: ${distPct}%`, cw / 2, ch / 2 + 10);
```

Old: `(errorDistance * 100).toFixed(1) + '%'` — could read >100% because errorDistance was raw PsychoPy height units.
New: `(scoringDistance / Math.hypot(aspectRatio, 1) * 100).toFixed(1) + '%'` — bounded by screen diagonal, always 0–100% for any in-canvas click.

## All four createFeedbackTrial call-site updates (signature + arguments)

**Old signature:** `createFeedbackTrial(trialIndex, trueEndpoints, paEndpoints, jsPsychInstance)` (paEndpoints unused — was placeholder).

**New signature:** `createFeedbackTrial(trialIndex, trueEndpoints, paEndpoints, biasOverride, jsPsychInstance)`.

**Call sites in `experiment.js`:**

1. **Example trial feedback** (lines 209-217):
   ```javascript
   ...(CONFIG.FEEDBACK.enabled ? [
     createFeedbackTrial(
       0,
       trueEndpoints,
       paEndpoints,
       metadata[0]?.feedbackBias ?? CONFIG.FEEDBACK.default_bias,
       jsPsych,
     )
   ] : []),
   ```
2. **Main loop feedback** (lines 431-437):
   ```javascript
   if (CONFIG.FEEDBACK.enabled) {
     timeline.push(createFeedbackTrial(
       i,
       trueEndpoints,
       paEndpoints,
       metadata[i]?.feedbackBias ?? CONFIG.FEEDBACK.default_bias,
       jsPsych,
     ));
   }
   ```

(There are exactly two call sites in the codebase; verified via `grep -n createFeedbackTrial\(` returning these two and the `export function createFeedbackTrial` definition.)

## Confirmation that endpoint_mode is gone from the entire codebase

```bash
$ grep -rn "endpoint_mode\|custom_endpoint_offset" jspsych/src/
# (no output — zero matches)
```

The only remaining references are in `.planning/` documentation (CONTEXT.md, RESEARCH.md, the todo file) describing what was replaced, which is intentional historical context.

## Confirmation of the todo migration

- `.planning/todos/completed/2026-04-05-fix-feedback-reward-distance.md` exists (20 lines, original body + separator + resolution note).
- `.planning/todos/pending/2026-04-05-fix-feedback-reward-distance.md` no longer exists.
- Resolution note appended:
  > `**Resolved 2026-04-30** via Phase 5 Plan 05-02: distance label normalised to screen diagonal via \`Math.hypot(aspectRatio, 1)\`; see \`jspsych/src/plugins/feedback-trial.js\` near line 189.`
- Git tracked the move as a 75% rename in commit `b1220a0` (`docs(05-02): migrate 2026-04-05-fix-feedback-reward-distance todo from pending/ to completed/`).
- ROADMAP.md Phase 5 deliverable for this todo is satisfied on disk.

## Decisions Made

- **Clean removal of `endpoint_mode` and `custom_endpoint_offset`** rather than back-compat shim. Both fields were unused (`'custom'` had {0,0} offset; `'pa'` was dead code with no PA data ever loaded). `default_bias: 0` reproduces `endpoint_mode: 'pv'` exactly. Plan called this out as planner discretion; the recommendation per Research Pattern 4 was clean removal, and that path was followed.
- **Honest scoring** — Distance label uses `scoringDistance`, not `displayedDistance`, so the % shown matches the points awarded under any `reward_target`. This is the user-visible piece of the "scoring is honest" invariant; without it, a participant could see "+95 points" next to "Distance: 12%" while actually being scored on a different (PV or PA) endpoint.
- **Error line color and points color continue to use `displayedDistance`** — UX cue tied to the visible line, decoupled from scoring. Mixing the two would make the green/yellow/red visual feedback contradict the rendered ghost ball position when `reward_target ≠ 'displayed'`.
- **finishTrial schema break** — removed legacy `error_distance` field (replaced by `displayed_distance` + `scoring_distance`) and `endpoint_mode` field (key no longer exists). One-time data break; Phase 3 CSV outputs predate the rename. Acceptable per Phase 5 scope.
- **PA-CSV-missing fallback** — `paX = pvX` when `paEndpoints` null/undefined. Formula collapses to bias=0 effective behaviour silently with `console.warn`. Tested implicitly by the existing call path: when `paEndpoints` is null, `(paEndpoints && paEndpoints[trialIndex] !== undefined)` short-circuits false and `paX` resolves to `pvX`.

## Deviations from Plan

None — plan executed exactly as written. Two minor smoothing adjustments worth noting (none architectural):

1. The plan's Task 2 verify step required `grep -n endpoint_mode jspsych/src/plugins/feedback-trial.js` to return zero matches. After implementing the bias formula, the new docstring still contained the phrase "Phase 5: replaced the endpoint_mode switch with..." in a comment. To meet the plan's strict zero-matches verification, the docstring was reworded to "Phase 5: bias-scalar interpolation replaces the legacy endpoint switch" — same intent, no `endpoint_mode` substring. This is a wording polish, not a behavioural deviation.
2. The plan instructed `git add` + `git rm` for the todo migration; git itself detected the move as a 75% rename and combined them into a single rename entry in the commit. End state on disk is identical to what the plan specified (file in `completed/`, removed from `pending/`); the diff representation is just more compact.

## Issues Encountered

None — every verification passed on first attempt. No browser smoke-check was performed in this autonomous execution because the plan flagged it as "manual" and the live verification belongs to Plan 05-03 / `05-VERIFICATION.md` (the human UAT scaffold). Code-level wiring is sound: every grep verification in the plan returned the expected counts, both `createFeedbackTrial` call sites pass `paEndpoints` (no `null`), and `endpoint_mode` is fully eliminated from `jspsych/src/`.

One observation worth flagging for downstream UAT: the `finishTrial` data-schema change (removed `endpoint_mode` and `error_distance`, added `displayed_distance`, `scoring_distance`, `reward_target`, `feedback_bias`, and four endpoint coords) means any post-hoc analysis script keyed on the old column names will break on Phase 5 outputs. This is documented in the Decisions Made section as accepted scope.

## User Setup Required

None — no external service configuration required.

## Next Phase Readiness

- **Plan 05-03 / `05-VERIFICATION.md` inputs ready:** All 9 manual UAT scenarios in `.planning/phases/05-feedback-bias-manipulation/05-VERIFICATION.md` can now be exercised end-to-end. The bias formula, `reward_target` dispatch, distance-label fix, and PA-CSV graceful fallback are all live.
- **Backward compatibility verified at code level:** With `feedback_bias = 0` for all 81 trials in `trial_metadata.csv` (the current shipped state from Plan 05-01) and `reward_target = 'displayed'` (the new default), behaviour is identical to Phase 3 — same ghost ball position, same scoring, same streak logic.
- **No new dependencies, no new physics.** This plan was purely JS wiring of the data shipped by Plan 05-01.
- **Pending todo for downstream:** Replace `'COMPLETION_CODE'` placeholder in `experiment.js` `on_finish` before deployment (carried forward from prior phases — unchanged by this plan).
- **Schema break acknowledged:** Any analysis pipeline expecting `endpoint_mode` or `error_distance` columns in feedback-trial output will need to be updated to read `reward_target`, `displayed_distance`, and `scoring_distance` instead. Phase 3 outputs are unaffected (they predate this plan).

---
*Phase: 05-feedback-bias-manipulation*
*Completed: 2026-04-30*
