# Phase 2: Live Physics Engine - Context

**Gathered:** 2026-03-27
**Status:** Ready for planning

<domain>
## Phase Boundary

Port the Python physics engine (PhysicsEntity, Boundary, CollisionDetector, solver, Engine) to JavaScript as ES modules in jspsych/src/engine/. Validate numerical equivalence against Python output to ±0.001 normalized units per frame. Add a dual-mode toggle so the experiment can run precomputed paths (Phase 1) or live simulation interchangeably.

</domain>

<decisions>
## Implementation Decisions

### Overarching Principle
- **Direct port of Python code.** The Python engine.py is the authoritative spec. JS must match it class-for-class, method-for-method, constant-for-constant. No redesign, no optimization that changes output.

### Python-JS Parity (Long-Term Sync)
- **Shared test suite with reference trajectories.** Python generates canonical reference trajectories as JSON. JS validation suite checks against them. When Python changes → regenerate references → JS tests fail until JS is updated to match.
- **Reference data location:** `tests/fixtures/` at repo root. Both Python and JS tests read from the same directory — single source of truth.
- **Auto-generate script:** A Python CLI command (e.g., `physicstask-generate-refs`) runs canonical scenarios and writes `tests/fixtures/reference_trajectories.json`. This is run whenever the Python engine changes.
- **Scenario coverage:** Claude's discretion on which scenarios to include — should cover all code paths (baseline, egress variants, overlap, temporal, mass, size, boundary bounces, catch zone, combined conditions).

### Validation & Dual-Mode
- Claude's discretion on validation approach (tolerance checking, per-frame comparison, reporting format)
- Claude's discretion on dual-mode toggle implementation (config flag, same plugin with mode param, or two plugins)

### Claude's Discretion
- JS module structure within jspsych/src/engine/
- Validation suite implementation details
- Dual-mode toggle mechanism
- How to handle floating-point edge cases between Python and JS
- Which specific reference scenarios to generate (should cover all manipulation types and code paths)

</decisions>

<specifics>
## Specific Ideas

- The coding plan (CODING_PLAN.md in Downloads) has detailed specs for each engine class port and a validation threshold of ±0.001 normalized units
- Python engine classes: PhysicsEntity, Boundary, CollisionDetector, OnBounce, solver, Engine — all in physicsTask/core/engine.py
- Constants must compute to identical values (e.g., TV terminal velocity)
- The egress angle rotation in solver.resolve_circle is the most physics-critical code to port exactly

</specifics>

<deferred>
## Deferred Ideas

None — discussion stayed within phase scope

</deferred>

---

*Phase: 02-live-physics-engine*
*Context gathered: 2026-03-27*
