#!/usr/bin/env python3
"""
CLI for running single physics simulation trials.

Usage:
    python -m physicsTask.scripts.run_single --overlap 1.0 --egress 15.0 --visualize
    python -m physicsTask.scripts.run_single --config trial_config.json --save results.json
"""

import argparse
import json
import sys
from pathlib import Path

# Allow running directly without pip install
sys.path.insert(0, str(Path(__file__).parent.parent.parent))

try:
    import yaml
except ImportError:
    yaml = None

from physicsTask.experiment.runner import ExperimentRunner
from physicsTask.visualization.display import SimulationDisplay


def main():
    parser = argparse.ArgumentParser(
        description='Run a single physics simulation trial',
        formatter_class=argparse.RawDescriptionHelpFormatter,
        epilog="""
Examples:
  # Run with specific conditions
  python -m physicsTask.scripts.run_single --overlap 1.0 --egress 15.0 --mass 2.0

  # Run with visualization
  python -m physicsTask.scripts.run_single --egress 30.0 --visualize

  # Load from config file
  python -m physicsTask.scripts.run_single --config config.yaml --visualize

  # Save results
  python -m physicsTask.scripts.run_single --overlap 0.9 --save results.json
        """
    )

    # Physics conditions
    parser.add_argument('--overlap', type=float, default=1.0,
                       help='Overlap condition (default: 1.0)')
    parser.add_argument('--egress', type=float, default=0.0,
                       help='Egress angle in degrees (default: 0.0)')
    parser.add_argument('--temporal', type=int, default=0,
                       help='Temporal delay in frames (default: 0)')
    parser.add_argument('--mass', type=float, default=1.0,
                       help='Mass ratio (default: 1.0)')
    parser.add_argument('--size', type=float, default=1.0,
                       help='Size ratio (default: 1.0)')

    # Block type
    parser.add_argument('--block-type', type=str, default='michotte',
                       choices=['michotte', 'michotte_angle', 'two_random', 'psychophysics'],
                       help='Block type (default: michotte)')

    # Configuration
    parser.add_argument('--config', type=str,
                       help='Load configuration from JSON or YAML file')

    # Output options
    parser.add_argument('--visualize', action='store_true',
                       help='Show PyGame visualization')
    parser.add_argument('--save', type=str,
                       help='Save results to file (JSON format)')

    # Other options
    parser.add_argument('--seed', type=int,
                       help='Random seed for reproducibility')
    parser.add_argument('--frames', type=int, default=120,
                       help='Number of frames to simulate (default: 120)')
    parser.add_argument('--quiet', action='store_true',
                       help='Suppress output messages')

    args = parser.parse_args()

    # Set random seed if provided
    if args.seed:
        import random
        import numpy as np
        random.seed(args.seed)
        np.random.seed(args.seed)

    # Load config if provided
    if args.config:
        with open(args.config, 'r') as f:
            if args.config.endswith('.yaml') or args.config.endswith('.yml'):
                if yaml is None:
                    print("Error: PyYAML required for .yaml configs. Install with: pip install pyyaml")
                    sys.exit(1)
                config = yaml.safe_load(f)
            else:
                config = json.load(f)

        # Override with config values
        physics_conditions = config.get('physics_conditions', {})
        block_type = config.get('block_type', args.block_type)
    else:
        # Use command line arguments
        physics_conditions = {
            'overlap': args.overlap,
            'egress': args.egress,
            'temporal': args.temporal,
            'mass': args.mass,
            'size': args.size
        }
        block_type = args.block_type

    # Create runner
    runner = ExperimentRunner(
        num_runs=1,
        block_type=block_type,
        physics_conditions=physics_conditions,
        frameN=args.frames,
        verbose=not args.quiet
    )

    # Run single trial
    if not args.quiet:
        print("Running simulation...")
        print(f"  Block type: {block_type}")
        print(f"  Conditions: {physics_conditions}")

    results = runner.run_experiments()

    if not results:
        print("Simulation failed - no valid trials generated")
        sys.exit(1)

    result = results[0]

    # Display summary
    if not args.quiet:
        print("\nResults:")
        print(f"  Run index: {result['run_index']}")
        print(f"  Cutoff frame: {result['cutoff_index']}")
        print(f"  Final positions:")
        print(f"    A (violating): {result['A_pos_final']}")
        print(f"    B (violating): {result['B_pos_final']}")
        print(f"    C (aligned):   {result['C_pos_final']}")
        print(f"    D (aligned):   {result['D_pos_final']}")

    # Save if requested
    if args.save:
        # Convert numpy arrays to lists for JSON serialization
        import numpy as np

        def convert_arrays(obj):
            if isinstance(obj, np.ndarray):
                return obj.tolist()
            elif isinstance(obj, dict):
                return {k: convert_arrays(v) for k, v in obj.items()}
            elif isinstance(obj, list):
                return [convert_arrays(item) for item in obj]
            else:
                return obj

        result_json = convert_arrays(result)

        with open(args.save, 'w') as f:
            json.dump(result_json, f, indent=2)
        if not args.quiet:
            print(f"\nResults saved to {args.save}")

    # Visualize if requested
    if args.visualize:
        if not args.quiet:
            print("\nLaunching visualization...")
        display = SimulationDisplay()

        # Show physics-violating trajectory
        display.display_run(
            result['A_pos'],
            result['B_pos'],
            title=f"Physics-Violating (Egress: {physics_conditions['egress']}°)"
        )

        # Optionally show physics-aligned trajectory
        response = input("\nShow physics-aligned trajectory? (y/n): ")
        if response.lower() == 'y':
            display.display_run(
                result['C_pos'],
                result['D_pos'],
                title="Physics-Aligned (Control)"
            )

    if not args.quiet:
        print("\nDone!")


if __name__ == '__main__':
    main()