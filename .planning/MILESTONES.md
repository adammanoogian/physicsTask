# Milestones

## Current: v2.0 — Scenario-Generic Platform + Single-Body Tier

**Started:** 2026-07-15
**Goal:** Generalize the single Michotte task into a plug-in scenario architecture (jsPsych-first), then prove it with the three single-body scenarios (Bouncing, Projectile, Pendulum) + a cross-scenario analysis layer.
**Phases:** 8-12 (continues numbering from v1.0)
**Source spec:** ~/Downloads/physicsTask_scaling_design.md (Design spec v2)

## Completed

### v1.0 — jsPsych Web Experiment

**Started:** 2026-03-27
**Goal:** Port the physics experiment to jsPsych with a numerically-equivalent JS engine, feedback, bias manipulation, multi-object, radial-arena, and adaptive-susceptibility support.
**Phases:** 1-7 (grew beyond the original 1-4 scope via /gsd:add-phase for Phases 5-7)

- Phase 1: Precomputed Paths — complete 2026-03-27
- Phase 2: Live Physics Engine — complete 2026-03-28
- Phase 3: Feedback & Reward — complete 2026-03-28
- Phase 4: Multi-Object — complete 2026-04-05
- Phase 5: Feedback Bias Manipulation — complete 2026-04-30
- Phase 6: Radial Arena Configuration — 5/6 plans (06-06 timeline wiring + UAT outstanding at v2.0 kickoff)
- Phase 7: Adaptive Susceptibility (Staircase/PSE) — complete 2026-07-14

**Carryover into v2.0:** Phase 6's 06-06 (disc timeline wiring + manual UAT) remains the sole outstanding v1.0 plan. The v2.0 scenario abstraction (Phase 8) will touch the same config/generator/render surface that 06-06 wires, so 06-06 should be reconciled during Phase 8 planning rather than executed in isolation.
