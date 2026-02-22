#!/usr/bin/env python3
"""
CLI for visualizing physics simulation results.

Usage:
    python -m physicsTask.scripts.visualize batch_data.npy
    python -m physicsTask.scripts.visualize batch_data.npy --run-index 5
    python -m physicsTask.scripts.visualize batch_data.npy --filter "egress > 10"
"""

from __future__ import annotations

import argparse
import logging
import sys
from pathlib import Path

from physicsTask.utils.analysis import load_batch_data
from physicsTask.visualization.display import SimulationDisplay

log = logging.getLogger(__name__)


def filter_runs(runs: list[dict], filter_expr: str) -> list[dict]:
    """
    Filter runs based on a condition expression.

    Args:
        runs: List of run dictionaries
        filter_expr: Filter expression like "egress > 10" or "mass == 2.0"

    Returns:
        Filtered list of runs
    """
    filtered = []

    for run in runs:
        conditions = run.get("physics_conditions", {})

        # Create local namespace for eval
        namespace = {
            "egress": conditions.get("egress", 0),
            "mass": conditions.get("mass", 1.0),
            "overlap": conditions.get("overlap", 1.0),
            "temporal": conditions.get("temporal", 0),
            "size": conditions.get("size", 1.0),
        }

        try:
            if eval(filter_expr, {"__builtins__": {}}, namespace):
                filtered.append(run)
        except Exception:
            # Skip runs that don't match the filter
            pass

    return filtered


def display_stats(runs: list[dict]):
    """Display statistics about the loaded runs."""
    log.info("Loaded %d simulation runs", len(runs))

    if not runs:
        return

    # Collect condition statistics
    conditions_stats = {
        "egress": [],
        "mass": [],
        "overlap": [],
        "temporal": [],
        "size": [],
    }

    for run in runs:
        conditions = run.get("physics_conditions", {})
        for key in conditions_stats:
            if key in conditions:
                conditions_stats[key].append(conditions[key])

    log.info("Condition ranges:")
    for key, values in conditions_stats.items():
        if values:
            unique_vals = sorted(set(values))
            if len(unique_vals) <= 5:
                log.info("  %s: %s", key, unique_vals)
            else:
                log.info(
                    "  %s: %.2f to %.2f (%d unique)",
                    key,
                    min(values),
                    max(values),
                    len(unique_vals),
                )


def main():
    parser = argparse.ArgumentParser(
        description="Visualize physics simulation results",
        formatter_class=argparse.RawDescriptionHelpFormatter,
        epilog="""
Examples:
  # View all runs from batch data
  python -m physicsTask.scripts.visualize batch_data.npy

  # View specific run by index
  python -m physicsTask.scripts.visualize batch_data.npy --run-index 10

  # View runs matching condition
  python -m physicsTask.scripts.visualize batch_data.npy --filter "egress > 15"

  # View both physics-violating and physics-aligned
  python -m physicsTask.scripts.visualize batch_data.npy --show-aligned

  # Change playback speed
  python -m physicsTask.scripts.visualize batch_data.npy --fps 5

  # View specific range of runs
  python -m physicsTask.scripts.visualize batch_data.npy --start 5 --end 10
        """,
    )

    parser.add_argument("datafile", type=str, help="Path to batch_data.npy file")

    # Selection options
    parser.add_argument("--run-index", type=int, help="Show only specific run index")
    parser.add_argument(
        "--start", type=int, default=0, help="Start index for range (default: 0)"
    )
    parser.add_argument("--end", type=int, help="End index for range (default: all)")
    parser.add_argument(
        "--filter", type=str, help='Filter expression (e.g., "egress > 10")'
    )

    # Display options
    parser.add_argument(
        "--show-aligned",
        action="store_true",
        help="Also show physics-aligned trajectories",
    )
    parser.add_argument(
        "--fps",
        type=int,
        default=10,
        help="Frames per second for playback (default: 10)",
    )
    parser.add_argument("--no-grid", action="store_true", help="Hide grid lines")
    parser.add_argument(
        "--no-catch-zone", action="store_true", help="Hide catch zone highlight"
    )
    parser.add_argument(
        "--screen-size",
        type=int,
        default=600,
        help="Window size in pixels (default: 600)",
    )

    # Behavior options
    parser.add_argument(
        "--auto-advance", action="store_true", help="Automatically advance to next run"
    )
    parser.add_argument(
        "--list-only",
        action="store_true",
        help="List available runs without displaying",
    )
    parser.add_argument(
        "--stats", action="store_true", help="Show statistics about the data"
    )

    args = parser.parse_args()

    logging.basicConfig(level=logging.INFO, format="%(message)s")

    # Check file exists
    if not Path(args.datafile).exists():
        log.error("File '%s' not found", args.datafile)
        sys.exit(1)

    # Load data
    log.info("Loading data from %s...", args.datafile)
    try:
        runs = load_batch_data(args.datafile)
    except Exception as e:
        log.error("Error loading data: %s", e)
        sys.exit(1)

    # Filter runs if requested
    if args.filter:
        log.info("Applying filter: %s", args.filter)
        runs = filter_runs(runs, args.filter)

    # Select range
    if args.run_index is not None:
        # Find specific run
        found = False
        for run in runs:
            if run.get("run_index") == args.run_index:
                runs = [run]
                found = True
                break
        if not found:
            log.error("Run index %d not found", args.run_index)
            sys.exit(1)
    else:
        # Apply range
        start = args.start
        end = args.end if args.end is not None else len(runs)
        runs = runs[start:end]

    # Show stats if requested
    if args.stats or args.list_only:
        display_stats(runs)

    # List runs if requested
    if args.list_only:
        log.info("Available runs:")
        for i, run in enumerate(runs):
            conditions = run.get("physics_conditions", {})
            log.info(
                "  Run %s: egress=%.1f°, mass=%.1f, overlap=%.2f",
                run.get("run_index", i),
                conditions.get("egress", 0),
                conditions.get("mass", 1.0),
                conditions.get("overlap", 1.0),
            )
        sys.exit(0)

    # Create display
    display = SimulationDisplay(
        screen_size=args.screen_size,
        fps=args.fps,
        show_grid=not args.no_grid,
        show_catch_zone=not args.no_catch_zone,
    )

    # Display runs
    log.info("Displaying %d run(s)", len(runs))
    log.info("Controls: Space=Pause, Arrows=Step, Esc=Exit")
    log.info("Between runs: Enter=Next, q=Quit")

    for i, run in enumerate(runs):
        log.info("Displaying run %s (%d/%d)", run.get("run_index", i), i + 1, len(runs))

        # Get conditions for title
        conditions = run.get("physics_conditions", {})
        title = f"Run {run.get('run_index', i)}"
        title += f" | Egress: {conditions.get('egress', 0):.1f}°"
        title += f" | Mass: {conditions.get('mass', 1.0):.1f}"
        if conditions.get("overlap", 1.0) != 1.0:
            title += f" | Overlap: {conditions.get('overlap', 1.0):.2f}"
        if conditions.get("temporal", 0) != 0:
            title += f" | Temporal: {conditions.get('temporal', 0)}"

        # Display physics-violating trajectory
        if "A_pos" in run and "B_pos" in run:
            display.display_run(
                run["A_pos"],
                run["B_pos"],
                cube1_diameter=run.get("A_diameter", 0.2),
                cube2_diameter=run.get("B_diameter", 0.2),
                title=title + " (Violating)",
            )

        # Optionally display physics-aligned
        if args.show_aligned and "C_pos" in run and "D_pos" in run:
            response = (
                "y" if args.auto_advance else input("Show physics-aligned? (y/n): ")
            )
            if response.lower() == "y":
                display.display_run(
                    run["C_pos"],
                    run["D_pos"],
                    cube1_diameter=run.get("C_diameter", 0.2),
                    cube2_diameter=run.get("D_diameter", 0.2),
                    title=title + " (Aligned)",
                )

        # Check if continuing
        if i < len(runs) - 1:
            if not args.auto_advance:
                response = input("\nPress Enter for next run, 'q' to quit: ")
                if response.lower() == "q":
                    break

    log.info("Visualization complete!")


if __name__ == "__main__":
    main()
