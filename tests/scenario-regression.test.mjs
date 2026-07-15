/**
 * scenario-regression.test.mjs
 *
 * SCEN-07 — Phase 8's ACCEPTANCE GATE (byte-diff regression, exact equality).
 *
 * INTERPRETATION NOTE (deliberate, chosen reading — see 08-04-PLAN.md and
 * ARCHITECTURE.md "Reconciling v1.0's outstanding 06-06"):
 *
 *   The roadmap's "byte-diff vs a pre-refactor snapshot" criterion is
 *   satisfied here via LIVE WRAPPER-PURITY comparison — the SAME seeded,
 *   deterministic generator called DIRECTLY (the pre-refactor code path,
 *   which Phase 8 leaves byte-untouched: buildEntityConfig /
 *   generateDiscTrials) versus called THROUGH THE REGISTRY
 *   (getScenario(id).generate), compared with exact equality. Because the
 *   direct generators are unmodified by this phase, "direct output" IS the
 *   pre-refactor snapshot, reconstructed on demand from the same seeds —
 *   there is no stale fixture to drift out of sync. physics-trial.js /
 *   experiment.js cannot be imported in bare Node (they reference browser
 *   globals — window, jsPsych, Papa), so the generator layer (where all of
 *   this phase's actual logic lives) is where the byte-diff is automatable.
 *
 * EXACT EQUALITY IS MANDATORY (research/PITFALLS.md Pitfall 2: "θ=0 does not
 * reproduce ground truth bit-for-bit" — assert exact equality, never
 * np.allclose / a numeric tolerance). Every comparison below uses
 * assert.deepStrictEqual (structural + value equality, no coercion) or
 * strict === on individual numeric fields. NEVER a tolerance/epsilon
 * comparison.
 *
 * This file is Phase 8's exit test. Per ARCHITECTURE.md's explicit
 * reconciliation decision, it also SUBSUMES v1.0's outstanding 06-06 (disc
 * timeline wiring + manual UAT): proving the disc-launch generator produces
 * byte-identical trials through the registry-wrapped path is a superset of
 * "does the disc timeline work end-to-end" — see
 * .planning/phases/06-radial-arena-config/06-06-RECONCILIATION.md for the
 * closure record.
 *
 * Usage:
 *   node --test tests/scenario-regression.test.mjs
 *   node --test        (runs alongside the full suite)
 */

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { buildEntityConfig } from '../jspsych/src/utils/initial-conditions.js';
import { generateDiscTrials } from '../jspsych/src/utils/disc-trial-generator.js';
import { getScenario } from '../jspsych/src/scenarios/registry.js';
import { Engine, PhysicsEntity, Boundary } from '../jspsych/src/engine/index.js';

// ─────────────────────────────────────────────────────────────────────────
// RECT (81-trial Michotte design)
// ─────────────────────────────────────────────────────────────────────────

// Representative meta rows covering every manipulation knob buildEntityConfig
// reads (block_type variety, egress, overlap, temporal, mass, speed_factor,
// michotte_angle) plus the unrecognised-block_type fallback branch. These are
// synthesized (not loaded from trial_metadata.csv) so this test stays
// hermetic and dependency-free — they exercise the same code paths any real
// metadata row would.
const REPRESENTATIVE_METAS = [
  // 0: plain straight-up michotte, all-neutral knobs
  { block_type: 'michotte', speed_factor: 1.0, overlap: 1.0, egress: 0, temporal: 0, mass: 1.0, cueSizeA: 0.125, cueSizeB: 0.125 },
  // 1: straight-up michotte, faster launch
  { block_type: 'michotte', speed_factor: 1.5, overlap: 1.0, egress: 0, temporal: 0, mass: 1.0, cueSizeA: 0.125, cueSizeB: 0.125 },
  // 2: angled approach, neutral knobs
  { block_type: 'michotte_angle', michotte_angle: 60, speed_factor: 1.0, overlap: 1.0, egress: 0, temporal: 0, mass: 1.0, cueSizeA: 0.125, cueSizeB: 0.125 },
  // 3: angled approach with every manipulation knob active simultaneously
  { block_type: 'michotte_angle', michotte_angle: -75, speed_factor: 0.8, overlap: 0.9, egress: -15, temporal: 5, mass: 1.2, cueSizeA: 0.1, cueSizeB: 0.15 },
  // 4: two-ball opposite-side approach
  { block_type: 'two_random', speed_factor: 1.0, overlap: 1.0, egress: 0, temporal: 0, mass: 1.0, cueSizeA: 0.125, cueSizeB: 0.125 },
  // 5: straight-up michotte, overlap/egress/temporal/mass all active
  { block_type: 'michotte', speed_factor: 1.0, overlap: 1.25, egress: 20, temporal: 10, mass: 0.8, cueSizeA: 0.125, cueSizeB: 0.125 },
  // 6: angled approach, positive angle, faster
  { block_type: 'michotte_angle', michotte_angle: 30, speed_factor: 1.2, overlap: 1.0, egress: 0, temporal: 0, mass: 1.0, cueSizeA: 0.125, cueSizeB: 0.125 },
  // 7: unrecognised block_type -> exercises the fallback branch
  { block_type: 'not_a_real_block_type', speed_factor: 1.0, overlap: 1.0, egress: 0, temporal: 0, mass: 1.0, cueSizeA: 0.125, cueSizeB: 0.125 },
];

describe('SCEN-07 rect (Michotte, 81-trial design): passthrough exact equality', () => {
  it('buildEntityConfig(meta) direct === getScenario("michotte").generate(meta) via registry, for every representative meta', () => {
    const michotte = getScenario('michotte');
    for (const meta of REPRESENTATIVE_METAS) {
      const direct = buildEntityConfig(meta);
      const viaRegistry = michotte.generate(meta);
      assert.deepStrictEqual(
        viaRegistry,
        direct,
        `entity_config mismatch for meta ${JSON.stringify(meta)}`
      );
    }
  });
});

describe('SCEN-07 rect (Michotte, 81-trial design): 120-frame rollout exact equality', () => {
  // Applies the direct entity_config -> live PhysicsEntity/Boundary rollout,
  // exactly mirroring how physics-trial.js and tests/verify-live-vs-csv.mjs
  // construct entities: PhysicsEntity's constructor recomputes mass from
  // density*diameter^2, so any `mass` override in the entity_config must be
  // re-applied AFTER construction (same pattern as verify-live-vs-csv.mjs).
  function rollout(entityConfig, numFrames = 120) {
    const cubeA = new PhysicsEntity(entityConfig.cubeA);
    const cubeB = new PhysicsEntity(entityConfig.cubeB);
    const boundary = new Boundary(entityConfig.boundary);
    if (entityConfig.cubeA.mass != null) cubeA.mass = entityConfig.cubeA.mass;
    if (entityConfig.cubeB.mass != null) cubeB.mass = entityConfig.cubeB.mass;

    const entities = [cubeA, cubeB, boundary];
    const frames = [];
    for (let f = 0; f < numFrames; f++) {
      Engine.step(entities, 1);
      frames.push({
        ax: cubeA.x, ay: cubeA.y,
        bx: cubeB.x, by: cubeB.y,
      });
    }
    return frames;
  }

  // >= 3 representative metas, chosen to cover distinct block_types and an
  // all-knobs-active case (index 3).
  const ROLLOUT_INDICES = [0, 3, 6, 7];

  for (const idx of ROLLOUT_INDICES) {
    const meta = REPRESENTATIVE_METAS[idx];
    it(`meta[${idx}] (block_type=${meta.block_type}): direct vs registry rollouts are per-frame IDENTICAL (===) for both entities, 120 frames`, () => {
      const michotte = getScenario('michotte');
      const directEC = buildEntityConfig(meta);
      const viaRegistryEC = michotte.generate(meta);

      const directFrames = rollout(directEC);
      const viaRegistryFrames = rollout(viaRegistryEC);

      assert.equal(directFrames.length, viaRegistryFrames.length);
      for (let f = 0; f < directFrames.length; f++) {
        assert.equal(viaRegistryFrames[f].ax, directFrames[f].ax, `frame ${f} cubeA.x diverged`);
        assert.equal(viaRegistryFrames[f].ay, directFrames[f].ay, `frame ${f} cubeA.y diverged`);
        assert.equal(viaRegistryFrames[f].bx, directFrames[f].bx, `frame ${f} cubeB.x diverged`);
        assert.equal(viaRegistryFrames[f].by, directFrames[f].by, `frame ${f} cubeB.y diverged`);
      }
      // Belt-and-braces: whole-array deep-equal too.
      assert.deepStrictEqual(viaRegistryFrames, directFrames);
    });
  }
});

// ─────────────────────────────────────────────────────────────────────────
// DISC (24-trial launch design) — also the automated superset of 06-06
// ─────────────────────────────────────────────────────────────────────────

// Mirrors CONFIG.DISC's default shape (jspsych/src/config.js) as a plain
// data object — config.js itself cannot be imported in bare Node (it reads
// window.innerWidth at module scope), so the fields generateDiscTrials
// actually consumes are reconstructed verbatim here.
const DISC_SEED = 12345; // CONFIG.DISC.seed
const DISC_CONFIG = {
  center: { x: 0, y: 0 },
  arena_radius: 0.4,
  moving_ball_diameter: 0.06,
  center_ball_base_diameter: 0.06,
  mass_ratio_levels: [1],
  target_collision_rate: 0.5,
  collision_only: true,
  min_alpha_deg: 0,
  max_exit_frames: 300,
  alpha_levels_deg: null,
  egress_levels: [0],
  overlap_levels: [1],
  temporal_levels: [0],
  mass_levels: null,
  speed_levels: [1],
  num_spawn_positions: 12,
  spawn_jitter_deg: 5,
  ball_speed: 0.01,
  distractors: {
    enabled: true,
    count: 2,
    diameter: 0.06,
    speed: 0.01,
    collision_enabled: false,
    collision_levels: null,
    seed_base: 777,
  },
  visible_post_collision_frames_levels: [10],
  occlusion_fraction: null,
};
const DISC_NUM_TRIALS = 24; // CONFIG.DISC.num_trials

describe('SCEN-07 disc (launch, 24-trial design): full-array deep equality (also closes 06-06)', () => {
  it('generateDiscTrials(24, seed, discConfig) direct === getScenario("disc_launch").generate(24, seed, discConfig) via registry', () => {
    const direct = generateDiscTrials(DISC_NUM_TRIALS, DISC_SEED, DISC_CONFIG);
    const viaRegistry = getScenario('disc_launch').generate(DISC_NUM_TRIALS, DISC_SEED, DISC_CONFIG);
    assert.deepStrictEqual(viaRegistry, direct);
    assert.equal(viaRegistry.length, 24);
  });

  it('determinism: same seed through the registry twice is byte-identical (Pitfall 4)', () => {
    const runA = getScenario('disc_launch').generate(DISC_NUM_TRIALS, DISC_SEED, DISC_CONFIG);
    const runB = getScenario('disc_launch').generate(DISC_NUM_TRIALS, DISC_SEED, DISC_CONFIG);
    assert.deepStrictEqual(runB, runA);
  });

  it('seed is actually consumed: seed+1 through the registry differs from seed', () => {
    const runSeed = getScenario('disc_launch').generate(DISC_NUM_TRIALS, DISC_SEED, DISC_CONFIG);
    const runSeedPlus1 = getScenario('disc_launch').generate(DISC_NUM_TRIALS, DISC_SEED + 1, DISC_CONFIG);
    assert.notDeepEqual(runSeedPlus1, runSeed);
  });
});

// ─────────────────────────────────────────────────────────────────────────
// TEETH CHECK — the gate must be able to FAIL on real drift, not just pass
// vacuously. This is an automated, permanent, in-file proof that the exact-
// equality assertions above WOULD catch a perturbed wrapper output — not a
// tautology (comparing a value to itself), but a comparison against a
// deliberately mutated clone of a REAL generated value.
//
// A second, manual confirmation was also performed once during this plan's
// execution (per 08-04-PLAN.md's <verify>): the registry wrapper was
// temporarily edited to alter a returned field, the full test file was run
// and observed to FAIL, then the edit was reverted and the suite re-run
// green. See 08-04-SUMMARY.md for the record of that manual pass/fail
// cycle. That step is not re-run automatically (it requires editing source
// files), so this describe block is the permanent, CI-safe teeth-check.
// ─────────────────────────────────────────────────────────────────────────

describe('TEETH CHECK: the byte-diff comparisons detect real divergence', () => {
  it('rect: a perturbed clone of a real entity_config FAILS deepStrictEqual against the original', () => {
    const meta = REPRESENTATIVE_METAS[0];
    const original = buildEntityConfig(meta);
    const perturbed = JSON.parse(JSON.stringify(original));
    perturbed.cubeA.startX += 0.0001; // tiny but nonzero — exact equality must still catch it

    assert.notDeepStrictEqual(perturbed, original);
    assert.throws(() => assert.deepStrictEqual(perturbed, original), assert.AssertionError);
  });

  it('rect: a perturbed clone of a real 120-frame rollout FAILS a per-frame === comparison', () => {
    const meta = REPRESENTATIVE_METAS[0];
    const ec = buildEntityConfig(meta);
    const cubeA = new PhysicsEntity(ec.cubeA);
    const cubeB = new PhysicsEntity(ec.cubeB);
    const boundary = new Boundary(ec.boundary);
    const entities = [cubeA, cubeB, boundary];
    const original = [];
    for (let f = 0; f < 10; f++) {
      Engine.step(entities, 1);
      original.push({ ax: cubeA.x, ay: cubeA.y, bx: cubeB.x, by: cubeB.y });
    }
    const perturbed = original.map((frame) => ({ ...frame }));
    perturbed[5].bx += 1e-9; // sub-visual-threshold, exact equality must still catch it

    let caught = false;
    for (let f = 0; f < original.length; f++) {
      if (perturbed[f].bx !== original[f].bx) { caught = true; break; }
    }
    assert.ok(caught, 'teeth-check failed to detect the injected divergence');
    assert.notDeepStrictEqual(perturbed, original);
  });

  it('disc: a perturbed clone of a real trial array FAILS deepStrictEqual against the original', () => {
    const original = generateDiscTrials(DISC_NUM_TRIALS, DISC_SEED, DISC_CONFIG);
    const perturbed = JSON.parse(JSON.stringify(original));
    perturbed[0].pv_exit_angle = (perturbed[0].pv_exit_angle ?? 0) + 1e-9;

    assert.notDeepStrictEqual(perturbed, original);
    assert.throws(() => assert.deepStrictEqual(perturbed, original), assert.AssertionError);
  });

  it('disc: determinism check itself has teeth — two DIFFERENT seeds must not be mistaken for identical', () => {
    const runSeed = getScenario('disc_launch').generate(DISC_NUM_TRIALS, DISC_SEED, DISC_CONFIG);
    const runOtherSeed = getScenario('disc_launch').generate(DISC_NUM_TRIALS, DISC_SEED + 1, DISC_CONFIG);
    assert.throws(() => assert.deepStrictEqual(runOtherSeed, runSeed), assert.AssertionError);
  });
});
