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
│   └── example_gifs/          # Pre-rendered GIFs of example trials
└── tests/                     # (placeholder)
```

## Quick Start

### Quick Demo (fastest way to see it work)

```bash
# Generate 5 example trials and create GIFs in one step
python -m physicsTask.scripts.run_from_config --quick-demo --gifs

# Or just generate simulation data (no GIFs)
python -m physicsTask.scripts.run_from_config --quick-demo

# Or use the pre-bundled example data (no simulation needed)
python -m physicsTask.scripts.generate_gifs physicsTask/examples/example_batch_data.npy
python -m physicsTask.scripts.visualize physicsTask/examples/example_batch_data.npy
```

The demo generates 5 trials covering baseline, egress (+/-15 degrees), overlap (0.8), and temporal delay (3 frames).

### Running a Single Trial

```bash
# Basic single trial with default conditions
python -m physicsTask.scripts.run_single

# Specify conditions
python -m physicsTask.scripts.run_single --overlap 1.0 --egress 15.0 --mass 2.0

# With visualization
python -m physicsTask.scripts.run_single --egress 30.0 --visualize

# From config file
python -m physicsTask.scripts.run_single --config config.yaml --visualize

# Save results
python -m physicsTask.scripts.run_single --overlap 0.9 --save results.json
```

### Running Batch Experiments

```bash
# Full factorial design (default)
python -m physicsTask.scripts.run_batch --design full_factorial --output results/

# From Excel file (backward compatibility)
python -m physicsTask.scripts.run_batch --excel trial_design.xlsx --output data/

# From YAML configuration
python -m physicsTask.scripts.run_batch --conditions config.yaml --output results/

# Random sampling
python -m physicsTask.scripts.run_batch --design random --n-trials 100 --output results/

# Quick test with minimal conditions
python -m physicsTask.scripts.run_batch --quick-test --output test/

# Custom conditions programmatically
python -m physicsTask.scripts.run_batch \
    --design full_factorial \
    --egress-levels 5 \
    --egress-range -20 20 \
    --mass-values 0.5 1.0 2.0 \
    --temporal-values 0 2 4 \
    --output results/
```

### Visualizing Results

```bash
# View all runs from batch data
python -m physicsTask.scripts.visualize data/batch_data.npy

# View specific run
python -m physicsTask.scripts.visualize data/batch_data.npy --run-index 10

# Filter by condition
python -m physicsTask.scripts.visualize data/batch_data.npy --filter "egress > 15"

# Show both violating and aligned trajectories
python -m physicsTask.scripts.visualize data/batch_data.npy --show-aligned

# Change playback speed
python -m physicsTask.scripts.visualize data/batch_data.npy --fps 5

# View specific range
python -m physicsTask.scripts.visualize data/batch_data.npy --start 5 --end 10

# List runs without displaying
python -m physicsTask.scripts.visualize data/batch_data.npy --list-only --stats
```

### Running from Config File

```bash
# Run experiment from YAML/JSON configuration
python -m physicsTask.scripts.run_from_config config/example_experiment_config.yaml

# Override output directory
python -m physicsTask.scripts.run_from_config config.yaml --output data/my_experiment

# Dry run - generate design without running simulations
python -m physicsTask.scripts.run_from_config config.yaml --dry-run
```

### Generating GIFs

```bash
# Generate GIFs for all trials in a batch
python -m physicsTask.scripts.generate_gifs data/task_v3/batch_data.npy

# Specify output directory
python -m physicsTask.scripts.generate_gifs data/task_v3/batch_data.npy --output gifs/

# Generate GIFs for failed trials (re-simulates without quality checks)
python -m physicsTask.scripts.generate_gifs data/task_v3/failed_trials_log.json --failures

# Limit to first N failures
python -m physicsTask.scripts.generate_gifs data/task_v3/failed_trials_log.json --failures --max-trials 10
```

## Configuration System

### YAML Configuration

Create a YAML file specifying experimental conditions:

```yaml
# example_config.yaml
conditions:
  # Egress angle manipulation (degrees)
  egress:
    n_levels: 3
    range_min: -15
    range_max: 15

  # Mass ratio manipulation
  mass:
    values: [0.5, 1.0, 2.0]

  # Overlap manipulation
  overlap:
    values: [0.9, 1.0, 1.1]

  # Temporal delay (frames)
  temporal:
    values: [0, 2, 4]

  # Size ratio manipulation
  size:
    values: [1.0, 1.4]

# Design type: full_factorial, random, latin_square
design_type: full_factorial

# For random sampling
n_trials: 100

# Block type
block_type: michotte
```

### Programmatic Configuration

Use the Python API directly:

```python
from physicsTask.experiment.conditions import ExperimentDesign, ConditionSet
from physicsTask.experiment.runner import ExperimentRunner

# Define conditions
conditions = {
    'egress': ConditionSet('egress', None, n_levels=5, range_min=-20, range_max=20),
    'mass': [0.5, 1.0, 2.0],
    'overlap': [0.9, 1.0, 1.1],
    'temporal': [0, 2, 4]
}

# Create design
design = ExperimentDesign(conditions)
design.generate_full_factorial(block_type='michotte')

# Add control trials
design.add_control_trials(10)

# Randomize order
design.randomize(seed=42)

# Run experiments
runner = ExperimentRunner(
    experiment_design=design,
    frameN=120,
    max_retries=3
)
results = runner.run_experiments()

# Save results
runner.save_results('output_directory/')
```

### Excel Configuration (Backward Compatibility)

The package still supports loading designs from Excel files:

```python
from physicsTask.experiment.conditions import ExperimentDesign

design = ExperimentDesign.from_excel('trial_design.xlsx')
```

## Physics Conditions

### Egress Angle
- **Description**: Angle deviation from physics-aligned trajectory (degrees)
- **Range**: Typically -30° to +30°
- **Effect**: Controls violation magnitude

### Mass Ratio
- **Description**: Ratio of object masses (mass_B / mass_A)
- **Values**: Typically 0.5 (lighter), 1.0 (equal), 2.0 (heavier)
- **Effect**: Influences collision dynamics

### Overlap
- **Description**: Spatial overlap between trajectories
- **Values**: <1.0 (separated), 1.0 (touching), >1.0 (overlapping)
- **Effect**: Controls contact timing

### Temporal Delay
- **Description**: Frame delay between object movements
- **Values**: 0 (simultaneous), 2, 4, etc. (frames)
- **Effect**: Creates temporal asynchrony

### Size Ratio
- **Description**: Ratio of object sizes
- **Values**: 1.0 (equal), 1.4 (larger), etc.
- **Effect**: Visual size manipulation

## Block Types

- **michotte**: Classic Michotte launching effect setup
- **michotte_angle**: Angled collision variant
- **two_random**: Two objects with random initial conditions
- **psychophysics**: Specialized psychophysics configuration

## Output Files

Batch experiments generate the following files:

- **experiment_design.xlsx**: Full experimental design with all conditions
- **batch_data.npy**: Complete simulation data (positions, velocities, conditions)
- **reduced_paths.csv**: Occluded trajectories for participant viewing
- **full_paths.csv**: Complete trajectory data for analysis

## Data Structure

Each trial result contains:

```python
{
    'run_index': int,              # Trial identifier
    'physics_conditions': dict,     # Experimental conditions
    'cutoff_index': int,           # Frame where occlusion starts

    # Physics-violating trajectory
    'A_pos': array,                # Object A positions (violating)
    'B_pos': array,                # Object B positions (violating)
    'A_pos_final': array,          # Final position A
    'B_pos_final': array,          # Final position B
    'A_pos_reduced': array,        # Occluded A positions
    'B_pos_reduced': array,        # Occluded B positions

    # Physics-aligned trajectory
    'C_pos': array,                # Object C positions (aligned)
    'D_pos': array,                # Object D positions (aligned)
    'C_pos_final': array,          # Final position C
    'D_pos_final': array,          # Final position D
    'C_pos_reduced': array,        # Occluded C positions
    'D_pos_reduced': array,        # Occluded D positions

    # Object properties
    'A_diameter': float,
    'B_diameter': float,
    'C_diameter': float,
    'D_diameter': float
}
```

## Visualization Controls

When using PyGame visualization:

- **Space**: Pause/Resume playback
- **Left Arrow**: Step backward one frame
- **Right Arrow**: Step forward one frame
- **Escape**: Exit visualization

## Design Types

### Full Factorial
Generates all combinations of conditions:
```bash
python -m physicsTask.scripts.run_batch --design full_factorial
```

### Random Sampling
Randomly samples from condition space:
```bash
python -m physicsTask.scripts.run_batch --design random --n-trials 100
```

### Latin Square
Balanced incomplete design:
```bash
python -m physicsTask.scripts.run_batch --design latin_square
```

## Advanced Usage

### Custom Progress Tracking

```python
from tqdm import tqdm

def progress_callback(current, total):
    print(f"Progress: {current}/{total}")

runner = ExperimentRunner(experiment_design=design)
results = runner.run_experiments(progress_callback=progress_callback)
```

### Filtering and Analysis

```python
import numpy as np

# Load batch data
data = np.load('batch_data.npy', allow_pickle=True)

# Filter by condition
high_egress = [r for r in data if r['physics_conditions']['egress'] > 10]

# Analyze endpoints
endpoints = [r['B_pos_final'] for r in data]
```

## Notes

- The physics engine core is kept as a single module (not separated into multiple classes) for simplicity
- Excel support is maintained for backward compatibility with existing workflows
- All CLI scripts support `--help` for detailed usage information
- Use `--seed` for reproducible random generation
- Default frame rate is 120 frames per trial
- Occlusion happens at a random frame between 60-80 by default

## Troubleshooting

**Trial generation fails**: Check that condition ranges are physically valid

**Visualization doesn't show**: Ensure pygame is installed: `pip install pygame`

**Memory issues with large batches**: Use `--max-retries` to limit retry attempts

**Path issues on Windows**: Use forward slashes or raw strings for file paths

## Related Projects

This package is part of a three-component research ecosystem for studying physics intuition and hallucination-proneness:

| Component | Description | Repository |
|-----------|-------------|------------|
| **physicsTask** (this repo) | Physics simulation engine | [GitHub](https://github.com/adammanoogian/physicsTask) |
| **physics_dev** | Analysis pipeline (S00-S10) | [GitHub](https://github.com/adammanoogian/physics_dev) |
| **physics_v4** | PsychoPy experiment (Pavlovia) | [Pavlovia](https://gitlab.pavlovia.org/amanoogian/physics_v4) |

### Data Flow
1. **physicsTask** generates stimulus data (`batch_data.npy`, `reduced_paths.csv`, `trial_metadata.csv`)
2. **physics_v4** presents stimuli to participants via PsychoPy/Pavlovia using the generated CSV resources
3. **physics_dev** processes behavioral responses through the analysis pipeline

### Installation
```bash
pip install physicsTask                    # from PyPI (when published)
pip install git+https://github.com/adammanoogian/physicsTask.git  # from GitHub
pip install -e .                           # development mode (from cloned repo)
```
