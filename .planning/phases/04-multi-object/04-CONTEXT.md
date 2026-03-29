# Phase 4: Multi-Object - Context

**Gathered:** 2026-03-29
**Status:** Ready for planning

<domain>
## Phase Boundary

Add configurable distractor balls to the existing Ball A / Ball B collision prediction paradigm. The core task stays the same (participant predicts where Ball B lands), but trials can now include grey distractor balls that physically interact with the scene. This is NOT chain reactions — it's distractors added to the existing 2-ball paradigm.

</domain>

<decisions>
## Implementation Decisions

### Distractor ball behavior
- Ball A and Ball B remain colored as before — they are the primary entities
- Distractor balls are grey/neutral tone — visually distinct from A and B
- Variable number of distractors per trial (1, 2, 3, etc.) — specified in trial config
- Distractors launch at the same time as Ball A (not pre-moving)
- Distractor-to-A/B collision is **configurable per trial** (on or off) — some trials have physically interacting distractors, others have pass-through distractors
- Distractor-to-distractor and distractor-to-wall collisions always active
- Full physics simulation at all times — no freezing during occlusion

### Distractor physics parameters
- Configurable and can be independent per distractor, but default to identical mass/size/speed
- Only starting position and direction vary by default
- Support both Python-generated configs (from CSV/config file, reproducible) and JS runtime seeded random generation
- Python-generated takes priority if provided; JS random as fallback

### Occlusion
- All balls occlude together using the same occlusion window as Ball A/B (from trial metadata)
- Physics continues running invisibly during occlusion for all balls including distractors
- Collisions between distractors and Ball B CAN happen during occlusion — adds genuine uncertainty to prediction

### Trial mixing
- Configurable whether multi-object trials are a separate block or mixed into the standard 81-trial block
- Config toggle controls block structure

### Participant experience
- Same catch zone as current trials (bottom of screen)
- Same prediction target: Ball B's landing position
- Explicit instruction screen added explaining grey balls are distractors, task is still to predict Ball B
- At least one multi-object practice trial included in the instruction/example loop
- Feedback system (Phase 3) works identically in multi-object trials — same ghost ball, error line, and scoring

### Claude's Discretion
- Exact grey tone for distractor balls
- Distractor starting position generation algorithm (when using JS random)
- Seeded random implementation details
- Skip criteria logic for invalid distractor configurations

</decisions>

<specifics>
## Specific Ideas

- "Always keep balls A and B colored, there should be a configurable number of uncolored distractor balls that are bouncing around and interacting physically"
- Distractor collision with A/B as a toggleable condition — enables within-subjects comparison of "interacting distractors" vs "pass-through distractors"
- The number of distractors is a condition variable (like occlusion or manipulation type in current design)

</specifics>

<deferred>
## Deferred Ideas

None — discussion stayed within phase scope

</deferred>

---

*Phase: 04-multi-object*
*Context gathered: 2026-03-29*
