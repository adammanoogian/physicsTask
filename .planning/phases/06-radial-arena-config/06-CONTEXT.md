# Phase 6: Radial Arena Configuration - Context

**Gathered:** 2026-07-09
**Status:** Ready for planning

<domain>
## Phase Boundary

Add a config-selectable **`disc` arena** to the jsPsych experiment so the collision-prediction task can run inside a circle with the moving ball's **exit point on the circumference** as the response. Strictly additive: `CONFIG.ARENA_MODE = 'rect' | 'disc'`, default `'rect'`. Every currently-validated rectangular trial type must be byte-for-byte unaffected when the toggle is off.

Follows the psychophysics paradigm of **Long et al. (2026)** ("Dynamic resource allocation orchestrates physical simulation in the human brain", bioRxiv, local PDF `YVALZWAD`) for geometry and response, plus **Eicke-Kanani et al. (2026)** ("Predictive visual uncertainty around moving trajectories…", i-Perception) for anti-adaptation jitter and degrees-of-visual-angle rigor.

Building the arena, stimulus generation, response, and feedback is in scope. NOT in scope: replacing the rectangular mode, MEG/fMRI reporting variants, or an fMRI-style categorical (which-half) response.

</domain>

<decisions>
## Implementation Decisions

### Physics implementation (biggest decision — LOCKED)
- **JS/jsPsych-only.** Do NOT port disc physics (circular boundary, gravity-off/frictionless plane) to the Python engine.
- The "JS engine numerically identical to Python" core-value invariant is **explicitly waived for disc mode** — it was a rectangular+gravity guarantee and does not apply to this new paradigm. Rectangular mode keeps its parity guarantee untouched.
- Consequence for planning: no Python reference trajectories / validation-suite parity requirement for disc trials. Correctness is judged against the JS engine's own Newtonian output, not a Python cross-check.

### Motion & spawn geometry
- **Long paradigm:** moving ball spawns ON the circumference, travels **inward**, collides with a stationary center ball, then **exits at another point on the circumference**. "Motion outward toward the circumference" refers to the exit/response being on the rim, not a center-out launch.
- Response variable = the exit point (converted to a world-coordinate angle).
- **12 fixed spawn positions** at 30° intervals (Long) **plus a small per-trial random angular jitter** around each base position (Eicke-Kanani anti-adaptation) — prevents fixed retinal locations while preserving the discrete-position factorial.
- **Stationary center (target) ball** whose **size scales with the mass-ratio manipulation** (see below).
- Frictionless, gravity-off plane: motion is ballistic/constant-speed, not gravity-driven.

### Response modality
- **Click the rim** directly at the predicted exit point (Long). Click position → exit angle.
- **Timed go-cue:** after occlusion, the **disc edge changes color** (e.g. red→green) to signal "respond now," separating internal simulation from motor response (Long).
- **Keep the per-trial confidence slider** after each prediction, same as the current rectangular task — keeps the two arena modes' data schemas aligned.

### Stimulus manipulations in scope
- **Mass ratio k — build it, config-driven levels.** The mechanism (k scales the center-ball size) is in scope, but the level list is a **config value**, not hardcoded to Long's (3.375, 1, 0.422). Default may mirror Long but must be retunable without code changes.
- **50%-collision calibration — build it, config-driven target rate.** Implement α (relative-angle) sampling from a Gaussian, with the **target collision rate exposed as config (default ~50%)** rather than hardcoded.
- **Trial generation: JS at runtime, seeded.** Disc trials are generated in JS at experiment start from a seed (reuse the mulberry32 PRNG pattern from Phase 4). No Python, no offline CSV dependency for disc trials.

### Units & feedback metric
- **Add DVA scaling now.** Collect **viewing distance + physical screen size** and add a utility to convert height units ↔ **degrees of visual angle**, sizing the disc in true visual angle (Long used 14.5°). This introduces new participant/session metadata the experiment does not currently collect — planning must account for capturing it.
- **Circular (angular) error** metric for scoring disc trials — angular distance between predicted and true exit angle (von Mises-appropriate). New code in `feedback-trial.js`; the rectangular Euclidean/screen-diagonal metric is untouched.
- **Keep the Phase 5 bias machinery**, adapted to **angular endpoints**: `feedback_endpoint = PV + bias × (PA − PV)` and the `reward_target` dispatch carry into disc mode, operating on exit angles instead of xy endpoints. Consistent feedback capability across arena modes.

### Claude's Discretion
- Exact circular-error formula (pure angular vs arc-length; the requirement is a rim-based circular metric).
- Disc / center-ball / moving-ball rendering details, colors, edge-thickness, go-cue color pair.
- How the α-Gaussian calibration is computed (analytic vs sampling) as long as the target rate is config-driven.
- Jitter magnitude/distribution around the 12 base spawn positions.
- Exact new data-schema column names (concept fixed: predicted exit angle, ground-truth exit angle, circular error, relative angle α, mass ratio k, spawn index, jitter).
- Whether DVA scaling reuses/extends existing coordinate utils or adds a new module.

</decisions>

<specifics>
## Specific Ideas

- Primary reference for geometry, response, go-cue, mass-ratio, and 50%-collision design: **Long et al. (2026)**, local PDF `G:\My Drive\Zotero\storage\YVALZWAD\`. Disc subtends ~14.5° visual angle; 12 equidistant spawn positions; occlusion ~0.87 s after onset (before collision ~1.01 s); invisible epoch ~2.5 s; 1-minute full-trajectory preview precedes the main block.
- Anti-adaptation jitter + DVA discipline reference: **Eicke-Kanani et al. (2026)**, i-Perception (the SagePub link) — launch positions jittered around an invisible circle, all geometry in degrees of visual angle.
- Design principle throughout: **strictly additive, config-gated** — `ARENA_MODE='rect'` reproduces existing validated behavior exactly.

</specifics>

<deferred>
## Deferred Ideas

- **Occlusion/timing tuning to Long's exact values** (0.87 s visible, 2.5 s invisible epoch, 1-min preview) — mechanism in scope, but matching Long's precise timings is a tuning task that can follow once geometry works.
- **fMRI/MEG-style reporting variants** (which-half categorical response, arrow-cued button mapping) — out of scope; behavioral click-the-rim only.
- **Center-out launch geometry** (ball from center outward, with/without obstacle) — considered and rejected in favor of the Long inward-collide-exit paradigm.
- **Adjustment-marker drag response** (Eicke-Kanani) — considered and rejected in favor of click-the-rim; could be an alternative response mode later.
- **Full hardcoded Long factorial** (exactly 432 trials, exact k levels) — this phase builds config-driven mechanisms; reproducing Long's exact stimulus set 1:1 is a later calibration/validation task.

</deferred>

---

*Phase: 06-radial-arena-config*
*Context gathered: 2026-07-09*
