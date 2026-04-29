# Phase 5: Feedback Bias Manipulation - Context

**Gathered:** 2026-04-29
**Status:** Ready for planning

<domain>
## Phase Boundary

Extend the existing Phase 3 feedback layer so the experimenter can manipulate how truthful the post-trial feedback is. Source physics-aligned (PA) endpoints alongside the existing stimulus-aligned (PV) endpoints, interpolate between them with a per-trial bias scalar, and let the reward formula target either the displayed feedback, PV, or PA. End-to-end verification (manual UAT) confirms feedback display + reward tally still work and the existing `fix-feedback-reward-distance` todo is resolved.

Out of scope: changing the JS or Python physics engines themselves, redesigning the survey flow, multi-object distractor work, deployment hosting setup.

</domain>

<decisions>
## Implementation Decisions

### PA endpoint source

- PA trajectories are generated in **Python** by a new pipeline script and shipped as a CSV alongside `full_paths.csv` at `jspsych/resources/full_paths_aligned.csv`.
- "Physics-aligned" = **re-simulate from initial conditions** with all manipulation flags disabled — full physics, end-to-end, not just the post-collision segment of Ball B.
- Payload = **full trajectory CSV** (one row per frame, ~120 frames per trial), matching the existing `full_paths.csv` schema. Endpoints alone would suffice for the bias math today, but the full trajectory keeps the door open for future visualisations (e.g., ghost-trajectory animation).
- Generator is a **new Python script** (e.g., `physicsTask/05_generate_aligned_paths.py`) that loads existing trial configs, runs `Engine` with manipulation disabled, and writes the CSV. Not a flag on an existing script — keeps the aligned generation path explicit and discoverable.

### Bias parameterization

- Bias is **per-trial**, supplied as a new column in `trial_metadata.csv` (e.g., `feedback_bias`). Bias travels with each trial config — version-controlled, reproducible, and supports within-subjects mixing of bias conditions.
- **Range: unrestricted real.** `bias = 0` ⇒ pure PV (stimulus-aligned), `bias = 1` ⇒ pure PA (physics-aligned), `bias < 0` exaggerates away from PA past PV, `bias > 1` overshoots PA. No clamping at the input layer.
- Interpolation formula: `feedback_endpoint = PV + bias × (PA - PV)`.
- **Default = 0** (PV) when the column is missing or blank. Backwards-compatible: existing experiments with no bias column behave exactly like Phase 3.
- The existing `CONFIG.FEEDBACK.endpoint_mode` ('pv'/'pa'/'custom') is superseded by the bias scalar. Planner should decide whether to keep `endpoint_mode` as a back-compat shim or migrate it to bias-equivalent values.

### Reward under bias

- **Reward target is configurable per study** via a new `CONFIG.FEEDBACK.reward_target` setting:
  - `'displayed'` — score = distance(prediction, displayed feedback endpoint). Strongest behavioural pressure toward the manipulated belief.
  - `'pv'` — score = distance(prediction, PV endpoint). Rewards predicting what they actually saw.
  - `'pa'` — score = distance(prediction, PA endpoint). Rewards correct physics intuition independent of what was shown.
- **Honest scoring**: the points number rendered on the feedback screen always equals what was actually scored. No two-track display where shown points differ from logged points.
- **Streak threshold follows the reward target**: streak bonus increments use distance to the same endpoint the score used. Keeps streak semantics consistent with score semantics.
- **Extreme bias does not change the formula**: when `bias` is outside [0,1], the reward formula is unchanged. The displayed ghost ball may be far from any "real" endpoint, but scoring stays consistent with the reward-target choice.

### Verification scope

- **Manual UAT checklist** (matches Phase 3 style — `human_verification` block in VERIFICATION.md).
- Scenarios that must pass:
  1. **Bias + reward sweep** — single trial replayed across `bias ∈ {0, 0.5, 1}` × `reward_target ∈ {displayed, pv, pa}`. Ghost ball moves smoothly along the PV→PA segment, scores differ predictably across reward targets.
  2. **Existing experiment regression** — with the new column blank and `reward_target` unset, behaviour matches the current Phase 3 implementation exactly. No regressions in the default config.
  3. **Extreme bias** — `bias = -0.5` and `bias = 1.5` render correctly (no NaN, no canvas overflow). Scoring still produces sensible numbers.
  4. **Distance todo resolution** — confirm the issue captured in `2026-04-05-fix-feedback-reward-distance.md` is no longer a concern under the new system. (Specifics unknown; planner investigates during phase research.)
- **Done state**: config knobs (`feedback_bias` column + `reward_target`) work, `trial_metadata.csv` column is read correctly, manual smoke test of `bias=0` and `bias=1` passes. Pragmatic bar — full UAT and deployment are not required to close the phase.

### Claude's Discretion

- Exact column name in `trial_metadata.csv` (e.g., `feedback_bias` vs `bias` vs `pa_bias`) — picker's call provided it's documented.
- Whether to keep `CONFIG.FEEDBACK.endpoint_mode` as a back-compat alias or migrate it cleanly to bias values.
- Default value of `CONFIG.FEEDBACK.reward_target` — `'displayed'` is the obvious match for current Phase 3 behaviour.
- Schema of `full_paths_aligned.csv` (column names, ordering) — should match `full_paths.csv` for a parallel loader.
- Specific fix for the `fix-feedback-reward-distance` todo — planner reads the current feedback code, identifies what's likely off, and proposes a fix.
- Where the regenerator script lives (`physicsTask/05_*.py` vs other naming) — pick whichever fits the project's pipeline naming convention.

</decisions>

<specifics>
## Specific Ideas

- The bias formula `endpoint = PV + bias × (PA - PV)` is the locked semantic — `0 = PV`, `1 = PA`, real-valued for super-bias and inversion.
- Reward target choice (`displayed` / `pv` / `pa`) is the experimentally important knob — different studies will use different targets, so this must be a clear config field, not buried.
- Existing Phase 3 plumbing is solid: `score-tracker.js`, `feedback-trial.js`, `extractTrueEndpoints` already work for PV. Phase 5 should mirror these patterns for PA (parallel loader, parallel endpoint extraction) rather than introducing new abstractions.

</specifics>

<deferred>
## Deferred Ideas

- Full ghost-trajectory animation (showing the PA path play out on screen, not just the endpoint) — full trajectory CSV enables this but it's not required for Phase 5.
- URL-parameter / between-subjects bias randomisation (e.g., Prolific `?bias=0.5`) — flagged during discussion as a possible alternative to per-trial CSV. Could be a future phase if the per-trial approach proves too rigid.
- Automated browser tests (Playwright/Puppeteer) for regression-proofing the bias math — explicitly deferred in favour of manual UAT for this phase.
- `endpoint_mode = 'custom'` static offset feature in Phase 3 — superseded by bias, but a clean migration vs back-compat shim decision is left to the planner.

</deferred>

---

*Phase: 05-feedback-bias-manipulation*
*Context gathered: 2026-04-29*
