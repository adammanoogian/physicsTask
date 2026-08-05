# PhysicsTask - Modular Physics Simulation Package

A flexible, modular package for running physics-based collision experiments with configurable conditions and visualization.

## Package Structure

```
physicsTask/
├── core/
│   └── engine.py              # Physics engine (entities, boundaries, collision detection)
├── experiment/
│   ├── conditions.py          # Flexible condition configuration system
│   └── runner.py              # ExperimentRunner for executing trials
├── visualization/
│   └── display.py             # PyGame visualization
├── utils/
│   ├── analysis.py            # Trajectory analysis and data loading utilities
│   ├── coordinates.py         # Coordinate system calculations
│   └── plotting.py            # Matplotlib plotting helpers
├── scripts/
│   ├── run_single.py          # CLI: run a single trial
│   ├── run_batch.py           # CLI: run batch experiments (programmatic design)
│   ├── run_from_config.py     # CLI: run experiments from YAML/JSON config
│   ├── visualize.py           # CLI: PyGame playback of results
│   └── generate_gifs.py       # CLI: generate GIFs (--failures for failed trials)
├── config/                    # Versioned experiment configurations (v2-v5)
├── examples/
│   ├── example_batch_data.npy # Pre-computed 5-trial dataset (ready to visualize)
│   └── example_gifs/          # Pre-rendered GIFs (rectangular arena)
└── jspsych/                   # In-browser jsPsych experiment (circular disc arena)
    └── demos/gifs/            # Pre-rendered GIFs (disc arena trial types)
```

## Quick Start

```bash
# Quick demo: generate 5 trials with GIFs
python -m physicsTask.scripts.run_from_config --quick-demo --gifs

# Run a single trial with specific conditions and visualize
python -m physicsTask.scripts.run_single --egress 15.0 --mass 2.0 --visualize

# Run a batch experiment from YAML config
python -m physicsTask.scripts.run_from_config config/example_experiment_config.yaml --output data/my_experiment

# Run a programmatic batch with full factorial design
python -m physicsTask.scripts.run_batch --design full_factorial --egress-levels 5 --output results/

# Visualize batch results interactively
python -m physicsTask.scripts.visualize data/batch_data.npy --filter "egress > 15" --show-aligned

# Generate GIFs from batch data
python -m physicsTask.scripts.generate_gifs data/batch_data.npy --output gifs/
```

All CLI scripts support `--help` for full usage details.

## Examples

### Circular disc arena (current setup — jsPsych)

The current in-browser experiment uses a radial disc arena: a moving ball strikes a center ball, launching it toward the rim; participants predict the struck ball's rim exit. The dashed green path is the physics-aligned (egress = 0) reference; the orange marker is the displayed (possibly manipulated) exit. Trails turn dotted at occlusion onset — the epoch hidden from the participant — and the rim flips red→green as the go-cue.

**Near-head-on collision** — baseline, no manipulation (α = 3°, egress = 0°): displayed and physics-aligned exits coincide.

![Near-head-on disc collision](jspsych/demos/gifs/collision_near_headon.gif)

**False egress (+25°)** — the struck ball's launch direction is rotated 25° from the physics-aligned path, separating the displayed exit (−50.7°) from the physics-aligned exit (−75.7°):

![False egress disc trial](jspsych/demos/gifs/false_egress_plus25.gif)

**Miss (excluded)** — the moving ball passes without striking (α = 12°); no rim exit, so the trial is excluded under `collision_only`:

![Miss disc trial](jspsych/demos/gifs/miss_excluded.gif)

More trial types (glancing collisions, negative egress) in `jspsych/demos/gifs/`, with provenance and result numbers in `gifs/captions.txt`. Regenerate with `node jspsych/demos/simulate-demo-trials.mjs` followed by `python jspsych/demos/render_demo_gifs.py`.

### Rectangular arena (publication baseline — Python/PsychoPy pipeline)

Each trial shows side-by-side the full trajectory (left) and the occluded participant view (right). Conditions are labeled as O=overlap, E=egress angle, T=temporal delay, M=mass ratio, S=size ratio.

**Baseline** — physics-aligned collision (E:0°, no delay, equal mass):

![Baseline trial](examples/example_gifs/trial_000.gif)

**Egress deviation** — post-collision trajectory deviates 15° from the physics-aligned path:

![Egress deviation trial](examples/example_gifs/trial_001.gif)

**Temporal delay** — 3-frame gap between contact and launch, breaking causal continuity:

![Temporal delay trial](examples/example_gifs/trial_004.gif)

Generate your own with `python -m physicsTask.scripts.run_from_config --quick-demo --gifs`.

## Configuration

### YAML Configuration

```yaml
# example_config.yaml
conditions:
  egress:
    n_levels: 3
    range_min: -15
    range_max: 15
  mass:
    values: [0.5, 1.0, 2.0]
  overlap:
    values: [0.9, 1.0, 1.1]
  temporal:
    values: [0, 2, 4]

design_type: full_factorial
block_type: michotte
```

### Python API

```python
from physicsTask.experiment.conditions import ExperimentDesign, ConditionSet
from physicsTask.experiment.runner import ExperimentRunner

design = ExperimentDesign({
    'egress': ConditionSet('egress', None, n_levels=5, range_min=-20, range_max=20),
    'mass': [0.5, 1.0, 2.0],
    'overlap': [0.9, 1.0, 1.1],
    'temporal': [0, 2, 4],
})
design.generate_full_factorial(block_type='michotte')
design.add_control_trials(10)
design.randomize(seed=42)

runner = ExperimentRunner(experiment_design=design, frameN=120, max_retries=3)
results = runner.run_experiments()
runner.save_results('output_directory/')
```

## Physics Conditions

| Condition | Description | Typical values |
|-----------|-------------|---------------|
| **Egress** | Angle deviation from physics-aligned trajectory | -30° to +30° |
| **Mass** | Mass ratio (B/A) | 0.5, 1.0, 2.0 |
| **Overlap** | Spatial overlap between trajectories | 0.9, 1.0, 1.1 |
| **Temporal** | Frame delay between object movements | 0, 2, 4 frames |
| **Size** | Object size ratio | 1.0, 1.4 |

## Block Types

| Type | Description |
|------|-------------|
| `michotte` | Classic Michotte launching effect |
| `michotte_angle` | Angled collision variant |
| `two_random` | Two objects with random initial conditions |
| `psychophysics` | Specialized psychophysics configuration |

## Output Files

Batch experiments generate:

| File | Contents |
|------|----------|
| `experiment_design.xlsx` | Full experimental design with all conditions |
| `batch_data.npy` | Complete simulation data (positions, velocities, conditions) |
| `reduced_paths.csv` | Occluded trajectories for participant viewing |
| `full_paths.csv` | Complete trajectory data for analysis |

## Data Structure

Each trial result contains:

```python
{
    'run_index': int,              # Trial identifier
    'physics_conditions': dict,     # Experimental conditions
    'cutoff_index': int,           # Frame where occlusion starts

    # Physics-violating trajectory (A, B)
    'A_pos': array, 'B_pos': array,
    'A_pos_final': array, 'B_pos_final': array,
    'A_pos_reduced': array, 'B_pos_reduced': array,

    # Physics-aligned trajectory (C, D)
    'C_pos': array, 'D_pos': array,
    'C_pos_final': array, 'D_pos_final': array,
    'C_pos_reduced': array, 'D_pos_reduced': array,

    # Object diameters
    'A_diameter': float, 'B_diameter': float,
    'C_diameter': float, 'D_diameter': float,
}
```

## Visualization Controls

When using PyGame visualization: **Space** = Pause/Resume, **Left/Right** = Step frames, **Escape** = Exit.

## Related Projects

This package is part of a three-component research ecosystem for studying physics intuition and hallucination-proneness:

| Component | Description | Repository |
|-----------|-------------|------------|
| **physicsTask** (this repo) | Physics simulation engine | [GitHub](https://github.com/adammanoogian/physicsTask) |
| **physics_dev** | Analysis pipeline (S00-S10) | [GitHub](https://github.com/adammanoogian/physics_dev) |
| **physics_v4** | PsychoPy experiment (Pavlovia) | [Pavlovia](https://gitlab.pavlovia.org/amanoogian/physics_v4) |

**Data flow**: physicsTask generates stimuli → physics_v4 presents to participants → physics_dev analyzes responses.

## Versions

This repo has two reference snapshots — pick the one that matches your use case.

| Snapshot | Pin | What it is |
|----------|-----|------------|
| **Publication baseline** (Excel/CSV stimulus output) | `master` @ [`cecb50c`](https://github.com/adammanoogian/physicsTask/commit/cecb50c) | The state of physicsTask analysed in the publication. Generates Excel + CSV stimulus files consumed by **physics_v4** (PsychoPy) and downstream by **physics_dev**. No browser experiment. |
| **Current development** (jsPsych port) | `feature/jspsych-phases-3-4-5` @ `f69431f` | Adds an in-browser jsPsych experiment under `jspsych/`. Live JS physics engine bit-identical to the Python engine (validated to 0.0000e+0 error across 13 scenarios). Adds post-trial feedback with bias-scalar manipulation (`endpoint = PV + bias × (PA - PV)`), configurable reward target (`displayed`/`pv`/`pa`), and multi-object distractor support. Excel/CSV pipeline above is unchanged — the jsPsych port is additive. |

**Companion repo pin (publication):**

- `physics_dev` @ [`23dbb9d`](https://github.com/adammanoogian/physics_dev/commit/23dbb9d) — analysis pipeline matched to the publication-baseline output schema.

To run the publication-baseline pipeline only, check out `master`. To run the in-browser jsPsych experiment, check out the development branch and follow `jspsych/README.md` (if present) or open `jspsych/index.html`.

## Installation

```bash
pip install -e .                           # development mode (from cloned repo)
pip install git+https://github.com/adammanoogian/physicsTask.git  # from GitHub
```
