#!/usr/bin/env python3
"""
CLI for running batch physics simulation experiments.

Usage:
    python -m physicsTask.scripts.run_batch --design full_factorial --output batch_results/
    python -m physicsTask.scripts.run_batch --excel trial_design.xlsx --output data/
    python -m physicsTask.scripts.run_batch --conditions conditions.yaml --n-trials 100
"""

from __future__ import annotations

import argparse
import logging
from pathlib import Path

try:
    import yaml
except ImportError:
    yaml = None

try:
    from tqdm import tqdm
except ImportError:
    tqdm = None

from physicsTask.experiment.conditions import ExperimentDesign
from physicsTask.experiment.runner import ExperimentRunner

log = logging.getLogger(__name__)


def main():
    parser = argparse.ArgumentParser(
        description="Run batch physics simulation experiments",
        formatter_class=argparse.RawDescriptionHelpFormatter,
        epilog="""
Examples:
  # Full factorial design with 3 levels of egress
  python -m physicsTask.scripts.run_batch --design full_factorial --output results/

  # Load from Excel (backward compatibility)
  python -m physicsTask.scripts.run_batch --excel trial_design.xlsx --output data/

  # Load conditions from YAML
  python -m physicsTask.scripts.run_batch --conditions config.yaml --output results/

  # Random sampling
  python -m physicsTask.scripts.run_batch --design random --n-trials 100 --output results/

  # Quick test with limited conditions
  python -m physicsTask.scripts.run_batch --quick-test --output test/
        """,
    )

    # Design options
    design_group = parser.add_mutually_exclusive_group()
    design_group.add_argument(
        "--design",
        type=str,
        choices=["full_factorial", "latin_square", "random"],
        help="Design type",
    )
    design_group.add_argument(
        "--excel", type=str, help="Load design from Excel file (backward compatibility)"
    )
    design_group.add_argument(
        "--conditions", type=str, help="Load conditions from YAML/JSON file"
    )
    design_group.add_argument(
        "--quick-test", action="store_true", help="Quick test with minimal conditions"
    )

    # Condition specifications (for programmatic generation)
    parser.add_argument(
        "--egress-levels",
        type=int,
        default=3,
        help="Number of egress levels (default: 3)",
    )
    parser.add_argument(
        "--egress-range",
        nargs=2,
        type=float,
        default=[-15, 15],
        help="Egress range in degrees (default: -15 15)",
    )

    parser.add_argument(
        "--mass-levels", type=int, default=2, help="Number of mass levels (default: 2)"
    )
    parser.add_argument(
        "--mass-values",
        nargs="+",
        type=float,
        help="Specific mass values (overrides levels)",
    )

    parser.add_argument(
        "--overlap-levels",
        type=int,
        default=3,
        help="Number of overlap levels (default: 3)",
    )
    parser.add_argument(
        "--overlap-values",
        nargs="+",
        type=float,
        help="Specific overlap values (overrides levels)",
    )

    parser.add_argument(
        "--temporal-values",
        nargs="+",
        type=int,
        default=[0, 2, 4],
        help="Temporal delay values in frames",
    )

    parser.add_argument(
        "--size-values", nargs="+", type=float, default=[1.0], help="Size ratio values"
    )

    # Other options
    parser.add_argument(
        "--n-trials",
        type=int,
        default=100,
        help="Number of trials for random design (default: 100)",
    )
    parser.add_argument(
        "--n-control",
        type=int,
        default=10,
        help="Number of control trials to add (default: 10)",
    )
    parser.add_argument(
        "--block-type",
        type=str,
        default="michotte",
        help="Default block type (default: michotte)",
    )

    # Output options
    parser.add_argument(
        "--output", type=str, default="data", help="Output directory (default: data/)"
    )
    parser.add_argument("--seed", type=int, help="Random seed for reproducibility")
    parser.add_argument(
        "--frames",
        type=int,
        default=120,
        help="Number of frames per trial (default: 120)",
    )

    # Performance options
    parser.add_argument(
        "--max-retries",
        type=int,
        default=3,
        help="Maximum retries for failed trials (default: 3)",
    )
    parser.add_argument(
        "--quiet", action="store_true", help="Suppress progress messages"
    )

    args = parser.parse_args()

    logging.basicConfig(
        level=logging.WARNING if args.quiet else logging.INFO,
        format="%(message)s",
    )

    # Set random seed if provided
    if args.seed:
        import random

        import numpy as np

        random.seed(args.seed)
        np.random.seed(args.seed)

    # Create experiment design
    if args.excel:
        # Load from Excel
        log.info("Loading design from %s", args.excel)
        design = ExperimentDesign.from_excel(args.excel)

    elif args.conditions:
        # Load from config file
        log.info("Loading conditions from %s", args.conditions)
        design = ExperimentDesign.from_config(args.conditions)

    elif args.quick_test:
        # Quick test design
        log.info("Creating quick test design...")
        design = ExperimentDesign(
            {
                "egress": [0, 15],
                "mass": [1.0],
                "overlap": [1.0],
                "temporal": [0],
                "size": [1.0],
            }
        )
        design.generate_full_factorial(block_type=args.block_type)

    else:
        # Programmatic generation
        log.info("Generating experiment design...")

        # Build conditions dictionary
        conditions = {}

        # Egress
        if args.egress_levels > 0:
            from experiment.conditions import ConditionSet

            conditions["egress"] = ConditionSet(
                "egress",
                None,
                n_levels=args.egress_levels,
                range_min=args.egress_range[0],
                range_max=args.egress_range[1],
            )

        # Mass
        if args.mass_values:
            conditions["mass"] = args.mass_values
        elif args.mass_levels > 1:
            conditions["mass"] = (
                [0.5, 1.0] if args.mass_levels == 2 else [0.5, 1.0, 2.0]
            )

        # Overlap
        if args.overlap_values:
            conditions["overlap"] = args.overlap_values
        elif args.overlap_levels > 1:
            conditions["overlap"] = [0.9, 1.0, 1.1][: args.overlap_levels]

        # Temporal
        if args.temporal_values:
            conditions["temporal"] = args.temporal_values

        # Size
        if args.size_values and len(args.size_values) > 1:
            conditions["size"] = args.size_values

        design = ExperimentDesign(conditions)

        # Generate trials based on design type
        if args.design == "full_factorial":
            design.generate_full_factorial(block_type=args.block_type)
        elif args.design == "latin_square":
            design.generate_latin_square()
        elif args.design == "random":
            design.generate_random(args.n_trials, block_type=args.block_type)
        else:
            # Default to full factorial
            design.generate_full_factorial(block_type=args.block_type)

    # Add control trials
    if args.n_control > 0:
        log.info("Adding %d control trials...", args.n_control)
        design.add_control_trials(args.n_control)

    # Randomize order
    if args.seed:
        design.randomize(seed=args.seed)
    else:
        design.randomize()

    # Display design summary
    log.info("\n%s", design.summary())

    # Save design
    output_path = Path(args.output)
    output_path.mkdir(parents=True, exist_ok=True)
    design.to_excel(output_path / "experiment_design.xlsx")
    log.info("Design saved to %s", output_path / "experiment_design.xlsx")

    # Create runner
    runner = ExperimentRunner(
        experiment_design=design,
        frameN=args.frames,
        max_retries=args.max_retries,
        verbose=not args.quiet,
    )

    # Progress bar
    if not args.quiet and tqdm is not None:
        pbar = tqdm(total=len(design.trials), desc="Running trials")

        def progress_callback(current, total):
            pbar.update(1)
    else:
        progress_callback = None

    # Run experiments
    log.info("Running %d trials...", len(design.trials))
    results = runner.run_experiments(progress_callback=progress_callback)

    if not args.quiet and tqdm is not None:
        pbar.close()

    # Save results
    log.info("Saving results to %s/", output_path)
    runner.save_results(str(output_path))

    # Summary statistics
    n_successful = len(results)
    n_attempted = len(design.trials)
    success_rate = (n_successful / n_attempted * 100) if n_attempted > 0 else 0

    log.info("BATCH RUN COMPLETE")
    log.info("Trials attempted: %d", n_attempted)
    log.info("Trials successful: %d", n_successful)
    log.info("Success rate: %.1f%%", success_rate)
    log.info("Output files:")
    log.info("  - %s/experiment_design.xlsx", output_path)
    log.info("  - %s/batch_data.npy", output_path)
    log.info("  - %s/reduced_paths.csv", output_path)
    log.info("  - %s/full_paths.csv", output_path)


if __name__ == "__main__":
    main()
