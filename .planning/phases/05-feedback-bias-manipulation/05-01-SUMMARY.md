---
phase: 05-feedback-bias-manipulation
plan: 01
subsystem: physics-pipeline
tags: [python, pandas, numpy, csv, physics-aligned, michotte, feedback-bias, parallel-simulation]

# Dependency graph
requires:
  - phase: 02-live-physics-engine
    provides: cubeC/cubeD parallel simulation already runs every trial; results dict already exposes C_pos/D_pos as physics-aligned trajectories
  - phase: 03-feedback-reward
    provides: full_paths.csv schema (path{n}_objA/B_x/y) and feedback ghost-ball lookup pattern that the new aligned CSV mirrors verbatim
provides:
  - PA endpoint trajectories shipped at jspsych/resources/full_paths_aligned.csv (300 rows × 324 cols, 81 trials)
  - feedback_bias column in trial_metadata.csv (default 0) so per-trial bias values travel with each trial config and survive future regenerations
  - runner.save_results() and run_from_config.py both emit the aligned CSV in lockstep with PV via a single shared counter
affects: [05-02-load-aligned-and-bias-metadata, 05-03-feedback-bias-interpolation, future-pa-experiment-variants]

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "Shared full_path_counter increments once per trial — PV and PA writers must never have separate increment sites or indices silently drift"
    - "PA columns named objA/objB (not objC/objD) so the JS loadFullPaths loader is reusable verbatim across both CSVs"
    - "feedback_bias appended last in trial_metadata.csv so hand-edited values survive Excel column-reorder surprises"

key-files:
  created:
    - jspsych/resources/full_paths_aligned.csv
  modified:
    - physicsTask/experiment/runner.py
    - physicsTask/scripts/run_from_config.py
    - jspsych/resources/trial_metadata.csv

key-decisions:
  - "Used the fallback path for shipping full_paths_aligned.csv: generated standalone from physics_dev/data/task_v5/batch_data.npy (the verified source of the shipped full_paths.csv) rather than regenerating PV from scratch. Preserves the participant-tested PV reference."
  - "PA columns named objA/objB (not objC/objD) — keeps loader code reusable on the JS side"
  - "feedback_bias defaulted to 0 in metadata writer — Phase 3 behaviour preserved exactly when bias column is unset"
  - "Single full_path_counter increment site in run_from_config.py — guarantees PV/PA cannot drift index"

patterns-established:
  - "Pattern: PA serialization without re-simulation. cubeC/cubeD outputs already exist in run dicts since Phase 2 — Plan 05-01 just adds the CSV write."
  - "Pattern: defensive warning if C_pos/D_pos missing — loud failure mode beats silent index drift."

# Metrics
duration: 9 min
completed: 2026-04-30
---

# Phase 5 Plan 1: Python PA Generator Summary

**Physics-aligned (PA) endpoint trajectories serialized from the existing cubeC/cubeD parallel simulation into jspsych/resources/full_paths_aligned.csv, plus feedback_bias column added to trial_metadata.csv (default 0).**

## Performance

- **Duration:** 9 min
- **Started:** 2026-04-30T07:24:17Z
- **Completed:** 2026-04-30T07:33:15Z
- **Tasks:** 2
- **Files modified:** 4 (3 modified, 1 created)

## Accomplishments

- `runner.save_results()` and `run_from_config.py` both emit `full_paths_aligned.csv` alongside `full_paths.csv` in a single shared loop. Single `full_path_counter` increment site in `run_from_config.py` guarantees PV and PA share the same `path{n}` index for the same trial — no drift possible.
- `jspsych/resources/full_paths_aligned.csv` shipped: 300 rows × 324 cols (81 trials × 4 cols, schema parallel to `full_paths.csv`). Generated standalone from the verified source `batch_data.npy` (see Decisions Made).
- `jspsych/resources/trial_metadata.csv` extended with `feedback_bias` column (last position, all values 0). Future regen via `run_from_config.py` preserves the column because the metadata writer now emits `feedback_bias: 0`.
- PA columns named `objA`/`objB` (not `objC`/`objD`) so the JS `loadFullPaths` loader is reusable verbatim against both CSVs.

## Task Commits

Each task committed atomically:

1. **Task 1: Extend runner.save_results and run_from_config full_paths writer to also produce full_paths_aligned.csv** — `842184d` (feat)
2. **Task 2: Add feedback_bias column to trial_metadata.csv writer and ship aligned CSV + metadata to jspsych/resources/** — `3b1e7a0` (feat)

**Plan metadata:** _final docs commit_

## Files Created/Modified

- `physicsTask/experiment/runner.py` — `save_results` builds an `aligned_data` dict from `run["C_pos"]/run["D_pos"]` in the same loop as `full_data`, writes `full_paths_aligned.csv` to `output_path`. Verbose-print block updated.
- `physicsTask/scripts/run_from_config.py` — full_paths writer extended to populate `aligned_data` keyed by the same `full_path_counter` as `full_data`; metadata writer adds `feedback_bias: 0` field.
- `jspsych/resources/full_paths_aligned.csv` (NEW) — PA endpoint trajectories, schema parallel to `full_paths.csv`.
- `jspsych/resources/trial_metadata.csv` — `feedback_bias` column appended (all 0).

## Schema of full_paths_aligned.csv

- **Shape:** 300 rows × 324 cols (matches `full_paths.csv` exactly)
- **Columns:** `path{n}_objA_x`, `path{n}_objA_y`, `path{n}_objB_x`, `path{n}_objB_y` for `n` in `[0, 80]`
- **NUM_TRIALS:** 81
- **Frame count per path:** ≤ 300 (trailing NaNs for trials with shorter trajectories, mirrors `full_paths.csv` behaviour)
- **Column-name parity with `full_paths.csv`:** identical (`list(pa.columns) == list(pv.columns)` evaluates True)

## How `full_path_counter` is shared

In `run_from_config.py` lines ~574-654 (after this plan), there is exactly **one** increment site:

```python
full_path_counter = 0  # declared once
for idx, run in enumerate(results):
    ...
    full_data[f"path{full_path_counter}_objA_x"] = ...   # PV write
    full_data[f"path{full_path_counter}_objA_y"] = ...
    full_data[f"path{full_path_counter}_objB_x"] = ...
    full_data[f"path{full_path_counter}_objB_y"] = ...
    if objC_full and objD_full:
        aligned_data[f"path{full_path_counter}_objA_x"] = ...   # PA write — same key
        aligned_data[f"path{full_path_counter}_objA_y"] = ...
        aligned_data[f"path{full_path_counter}_objB_x"] = ...
        aligned_data[f"path{full_path_counter}_objB_y"] = ...
    full_path_counter += 1   # single increment site for both
```

Verified by source-grep: `src.count('full_path_counter += 1') == 1`. If a future change adds filtering to one writer but not the other and the counter is duplicated, indices drift and PV/PA become silently mismatched. One increment site = guaranteed lockstep alignment.

In `runner.save_results()`, both writers key by `run["run_index"]` directly, so drift is impossible by construction (same source dict, same key).

## Generation path: standalone vs lockstep

**Path chosen: standalone** (from existing `batch_data.npy`).

The shipped `jspsych/resources/full_paths.csv` was authored in commit `96e8bf6` (`fix(03)`) by copying from `physics_dev/data/task_v5/full_paths.csv` — an external repository at `C:\Users\aman0087\Documents\Github\physics_dev\data\task_v5\`. The config file that produced it (`config_v5.json`) is not in this repo, and the only YAML config present (`physicsTask/config/example_experiment_config.yaml`) generates ~162 trials at `frameN=120`, which does not match the shipped 81 trials × 300 frames.

The matching `batch_data.npy` was located at `physics_dev/data/task_v5/batch_data.npy` (81 trials, 300 frames each, with `C_pos`/`D_pos` populated). Its trajectories were verified to match the shipped `full_paths.csv` byte-for-byte on path0 (degenerate `x=0` test) and path2 (`A_pos[20] = [0.054267..., -0.093994...]`), confirming this is the exact source.

Per Plan Task 2 fallback guidance: "If the existing config used to generate the shipped CSVs cannot be located, do NOT regenerate `full_paths.csv` from scratch (you'd lose the existing PV trajectories that participants have already been seeing in testing). Instead: ... Generate `full_paths_aligned.csv` separately using the existing `batch_data.npy` if available." — that path was followed.

This means PV (shipped from Phase 3) and PA (shipped from Plan 05-01) come from the same engine version and the same trial-order seed (Pitfall 6 in research). `full_paths.csv` was NOT modified by this plan (verified: `git diff HEAD~2 HEAD -- jspsych/resources/full_paths.csv` is empty).

## Spot-check evidence: PV ≠ PA on manipulated trials

47 of 81 trials show `path{n}_objB_x.dropna().iloc[-1]` differing between PV and PA by more than 1e-6, confirming the manipulation lives in PA and PA is genuinely the natural-physics target:

| path | PV objB_x final | PA objB_x final | diff |
|------|-----------------|-----------------|------|
| 7 | 0.2275 | 0.2500 | 0.0225 |
| 8 | -0.1195 | -0.2540 | 0.1345 |
| 11 | 0.0000 | 0.1179 | 0.1179 |
| 12 | 0.2691 | 0.2823 | 0.0132 |

Sanity-check on the example demo (5 trials, frame 50 of trial 1 / `egress +15`): `B_pos[50] = [-0.0621, 0.2318]` vs `D_pos[50] = [0.0, 0.2400]` — PA does NOT have the +15° egress deviation, exactly as expected.

## Decisions Made

- **Generation path: standalone from existing batch_data.npy** rather than full PV regen. Preserves the participant-tested PV reference; the matching source `.npy` was located in `physics_dev/data/task_v5/` and verified to be the exact origin of the shipped `full_paths.csv`.
- **PA column names: `objA`/`objB` (not `objC`/`objD`).** Keeps the JS `loadFullPaths` loader reusable verbatim across PV and PA.
- **`feedback_bias` default value: 0.** Phase 3 PV-feedback behaviour preserved exactly. No clamping or validation per CONTEXT.md ("unrestricted real").
- **`feedback_bias` column position: last.** Survives Excel column-reorder surprises if an experimenter hand-edits the CSV (Pitfall 8 in research).
- **Single `full_path_counter` increment site in `run_from_config.py`.** One increment site = guaranteed PV/PA lockstep. If future filtering is added to one writer, both are affected the same way.

## Deviations from Plan

None — plan executed exactly as written. The Task 2 "Part B" fallback path was the documented expected behaviour when the original config cannot be located (the plan anticipated this case and provided explicit instructions). I followed those instructions verbatim and the source `batch_data.npy` was identified via the `fix(03)` commit message referencing `physics_dev/data/task_v5`.

## Issues Encountered

None — verification passed on every step.

One observation worth flagging for the next plan: `path{n}_objB_y.dropna().iloc[-1]` is NOT a robust PV/PA divergence indicator in this dataset because both PV and PA `objB` end at the catch-zone `y = 0.4375` regardless of the manipulation (objB always reaches the top boundary). The robust indicator is `path{n}_objB_x.dropna().iloc[-1]` (47 of 81 trials differ) or any mid-trajectory frame (45 of 81 trials show divergence at frame 50). Plan 05-02's `extractTrueEndpoints` will need to capture the catch-zone hit position from the trajectory, not the final array element, for both PV and PA. This is the same constraint that already applies to PV in Phase 3 (`B_catch_pos` is in `batch_data.npy` but not in the shipped CSV).

## User Setup Required

None — no external service configuration required.

## Next Phase Readiness

- **Plan 05-02 inputs ready:** `jspsych/resources/full_paths_aligned.csv` is loadable via `await loadFullPaths('resources/full_paths_aligned.csv')` and returns 81 PA trajectories with the same schema as PV. `jspsych/resources/trial_metadata.csv` exposes `feedback_bias` per-trial.
- **No JS changes in this plan.** Plan 05-02 will extend `loadMetadata` to surface `feedbackBias` and call `loadFullPaths` for the aligned CSV.
- **No new dependencies, no new physics, no new manipulation flags.** This plan was purely serialization + metadata schema extension.
- **Phase 3 regression preserved:** `full_paths.csv` byte-unchanged across this plan. With `feedback_bias = 0` for all trials, the PV-feedback Phase 3 behaviour is exactly preserved.

---
*Phase: 05-feedback-bias-manipulation*
*Completed: 2026-04-30*
