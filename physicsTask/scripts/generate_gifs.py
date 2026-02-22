#!/usr/bin/env python3
"""
Generate GIFs for physics simulation trials.

Supports both successful trials (from batch_data.npy) and failed trials
(from failed_trials_log.json, re-simulated without quality checks).

Usage:
    python -m physicsTask.scripts.generate_gifs data/task_v3/batch_data.npy
    python -m physicsTask.scripts.generate_gifs data/task_v3/batch_data.npy --output data/task_v3/gifs
    python -m physicsTask.scripts.generate_gifs data/task_v3/failed_trials_log.json --failures
"""

from __future__ import annotations

import argparse
import json
import logging
import sys
from pathlib import Path

import matplotlib.animation as animation
import matplotlib.pyplot as plt
import numpy as np
import pandas as pd
from tqdm import tqdm

from physicsTask.experiment.runner import ExperimentRunner
from physicsTask.utils.analysis import load_batch_data

log = logging.getLogger(__name__)


def create_gif_for_trial(run: dict, output_path: Path, fps: int = 10):
    """
    Create a GIF for a single trial showing both full and occluded versions side by side.

    Args:
        run: Trial data dictionary
        output_path: Path to save GIF
        fps: Frames per second for the GIF
    """
    # Extract positions and velocities
    A_pos = run["A_pos"]
    B_pos = run["B_pos"]
    A_vel = run.get("A_vel", [[0, 0]] * len(A_pos))
    B_vel = run.get("B_vel", [[0, 0]] * len(B_pos))

    # Find cutoff index to separate full vs occluded
    cutoff_idx = run.get("cutoff_index", len(A_pos))

    # Get diameters
    A_diameter = run.get("A_diameter", 0.2)
    B_diameter = run.get("B_diameter", 0.2)

    # Setup figure with two subplots side by side
    fig, (ax_full, ax_occl) = plt.subplots(1, 2, figsize=(12, 6))

    for ax in [ax_full, ax_occl]:
        ax.set_xlim(-0.6, 0.6)
        ax.set_ylim(-0.6, 0.6)
        ax.set_aspect("equal")
        ax.grid(True, alpha=0.3)

        # Add catch zone (red band at top)
        catch_height = 0.2
        ax.axhspan(0.5 - catch_height, 0.5, color="red", alpha=0.2)

    ax_full.set_title("Full Trajectory", fontsize=12, fontweight="bold")
    ax_occl.set_title("Occluded (Participant View)", fontsize=12, fontweight="bold")

    # Create circles for full trajectory
    circle_A_full = plt.Circle((0, 0), A_diameter / 2, color="red", label="Object A")
    circle_B_full = plt.Circle((0, 0), B_diameter / 2, color="blue", label="Object B")
    ax_full.add_patch(circle_A_full)
    ax_full.add_patch(circle_B_full)

    # Create circles for occluded trajectory
    circle_A_occl = plt.Circle((0, 0), A_diameter / 2, color="red", alpha=0.5)
    circle_B_occl = plt.Circle((0, 0), B_diameter / 2, color="blue", alpha=0.5)
    ax_occl.add_patch(circle_A_occl)
    ax_occl.add_patch(circle_B_occl)

    # Add occlusion indicator on occluded panel
    occl_line = ax_occl.axhline(
        y=-0.55, color="black", linestyle="--", linewidth=2, visible=False
    )
    occl_text = ax_occl.text(
        0,
        -0.55,
        "OCCLUDED",
        ha="center",
        fontsize=14,
        fontweight="bold",
        color="red",
        visible=False,
    )

    # Add overall title with ALL conditions
    conditions = run.get("physics_conditions", {})
    run_idx = run.get("run_index", 0)
    block_type = run.get("block_type", "unknown")
    occlusion_type = run.get("occlusion_type", "standard")

    title_parts = [
        f"Run {run_idx} ({block_type})",
        f"O:{conditions.get('overlap', 1.0):.2f}",
        f"E:{conditions.get('egress', 0.0):.1f}\u00b0",
        f"T:{conditions.get('temporal', 0)}",
        f"M:{conditions.get('mass', 1.0):.1f}",
        f"S:{conditions.get('size', 1.0):.2f}",
    ]
    if occlusion_type != "standard":
        title_parts.append(f"Occ:{occlusion_type}")

    title = " | ".join(title_parts)
    fig.suptitle(title, fontsize=10, fontweight="bold")

    # Frame counter and speed text
    frame_text_full = ax_full.text(
        0.02, 0.98, "", transform=ax_full.transAxes, verticalalignment="top", fontsize=8
    )
    frame_text_occl = ax_occl.text(
        0.02, 0.98, "", transform=ax_occl.transAxes, verticalalignment="top", fontsize=8
    )

    # Speed indicators in bottom left
    speed_text_full = ax_full.text(
        0.02,
        0.02,
        "",
        transform=ax_full.transAxes,
        verticalalignment="bottom",
        fontsize=8,
        family="monospace",
    )
    speed_text_occl = ax_occl.text(
        0.02,
        0.02,
        "",
        transform=ax_occl.transAxes,
        verticalalignment="bottom",
        fontsize=8,
        family="monospace",
    )

    def init():
        """Initialize animation."""
        circle_A_full.center = (A_pos[0][0], A_pos[0][1])
        circle_B_full.center = (B_pos[0][0], B_pos[0][1])
        circle_A_occl.center = (A_pos[0][0], A_pos[0][1])
        circle_B_occl.center = (B_pos[0][0], B_pos[0][1])
        frame_text_full.set_text("Frame: 0")
        frame_text_occl.set_text("Frame: 0")
        speed_text_full.set_text("")
        speed_text_occl.set_text("")
        occl_line.set_visible(False)
        occl_text.set_visible(False)
        return (
            circle_A_full,
            circle_B_full,
            circle_A_occl,
            circle_B_occl,
            frame_text_full,
            frame_text_occl,
            speed_text_full,
            speed_text_occl,
            occl_line,
            occl_text,
        )

    def animate(frame):
        """Update animation for each frame."""
        # Calculate speeds
        if not (np.isnan(A_vel[frame][0]) or np.isnan(B_vel[frame][0])):
            speed_A = np.sqrt(A_vel[frame][0] ** 2 + A_vel[frame][1] ** 2)
            speed_B = np.sqrt(B_vel[frame][0] ** 2 + B_vel[frame][1] ** 2)
            speed_str = f"Speed:\n  A: {speed_A:.4f}\n  B: {speed_B:.4f}"
        else:
            speed_str = ""

        # Update full trajectory (always visible)
        if not (np.isnan(A_pos[frame][0]) or np.isnan(B_pos[frame][0])):
            circle_A_full.center = (A_pos[frame][0], A_pos[frame][1])
            circle_B_full.center = (B_pos[frame][0], B_pos[frame][1])
            frame_text_full.set_text(f"Frame: {frame}")
            speed_text_full.set_text(speed_str)

        # Update occluded trajectory (hidden after cutoff)
        if frame >= cutoff_idx:
            circle_A_occl.set_visible(False)
            circle_B_occl.set_visible(False)
            occl_line.set_visible(True)
            occl_text.set_visible(True)
            frame_text_occl.set_text(f"Frame: {frame} (OCCLUDED)")
            speed_text_occl.set_text("")
        else:
            if not (np.isnan(A_pos[frame][0]) or np.isnan(B_pos[frame][0])):
                circle_A_occl.center = (A_pos[frame][0], A_pos[frame][1])
                circle_B_occl.center = (B_pos[frame][0], B_pos[frame][1])
                circle_A_occl.set_visible(True)
                circle_B_occl.set_visible(True)
                speed_text_occl.set_text(speed_str)
            occl_line.set_visible(False)
            occl_text.set_visible(False)
            frame_text_occl.set_text(f"Frame: {frame}")

        return (
            circle_A_full,
            circle_B_full,
            circle_A_occl,
            circle_B_occl,
            frame_text_full,
            frame_text_occl,
            speed_text_full,
            speed_text_occl,
            occl_line,
            occl_text,
        )

    # Create animation
    n_frames = len(A_pos)
    anim = animation.FuncAnimation(
        fig,
        animate,
        init_func=init,
        frames=n_frames,
        interval=1000 // fps,
        blit=True,
        repeat=True,
    )

    # Save as GIF
    anim.save(output_path, writer="pillow", fps=fps, dpi=100)
    plt.close(fig)


def generate_from_batch(datafile: str, output_dir: Path, fps: int = 10):
    """Generate GIFs for all trials in a batch_data.npy file."""
    log.info("Loading data from %s...", datafile)
    runs = load_batch_data(datafile)

    log.info("Found %d trials", len(runs))
    log.info("Generating GIFs to %s...", output_dir)

    for run in tqdm(runs, desc="Creating GIFs"):
        run_idx = run.get("run_index", 0)
        gif_path = output_dir / f"trial_{run_idx:03d}.gif"

        try:
            create_gif_for_trial(run, gif_path, fps=fps)
        except Exception as e:
            log.warning("Error creating GIF for trial %d: %s", run_idx, e)
            continue

    log.info("Complete! Generated %d GIFs in %s", len(runs), output_dir)


def generate_from_failures(
    failed_log: str, output_dir: Path, fps: int = 10, max_trials: int = None
):
    """Re-simulate failed trials without quality checks and generate GIFs."""
    log_path = Path(failed_log)

    log.info("Loading failed trials from %s...", log_path)
    with open(log_path) as f:
        failed_trials = json.load(f)

    if max_trials:
        failed_trials = failed_trials[:max_trials]

    log.info("Found %d failed trials", len(failed_trials))

    # Load design to get speed_factor
    design_path = log_path.parent / "experiment_design.xlsx"
    if design_path.exists():
        log.info("Loading design from %s for speed factors...", design_path)
        df_design = pd.read_excel(design_path)
    else:
        log.warning("Could not find %s, assuming speed_factor=1.0", design_path)
        df_design = None

    log.info("Re-simulating WITHOUT quality checks to see what went wrong...")

    runner = ExperimentRunner(
        num_runs=1,
        block_type="michotte",
        physics_conditions={},
        frameN=120,
        max_retries=1,
        verbose=False,
        reject_wall_bounces=False,
        save_failed_trials_log=False,
    )

    # Disable skip criteria so all trials run
    original_skip = runner.skip_criteria
    runner.skip_criteria = lambda *args, **kwargs: (False, None)

    results = []
    for trial_info in tqdm(failed_trials, desc="Re-simulating failed trials"):
        run_idx = trial_info["run_index"]
        block_type = trial_info["block_type"]
        occlusion_type = trial_info["occlusion_type"]
        physics_conditions = trial_info["physics_conditions"]

        if df_design is not None and "speed_factor" in df_design.columns:
            df_design.loc[df_design["run_index"] == run_idx, "speed_factor"].values[0]
        else:
            pass

        runner.df_design = df_design

        result = runner.run_single_trial(
            run_idx=run_idx,
            physics_conditions=physics_conditions,
            block_type=block_type,
            occlusion_type=occlusion_type,
        )

        if result is not None:
            results.append(result)
        else:
            log.warning("Trial %d failed even without quality checks!", run_idx)

    runner.skip_criteria = original_skip

    log.info(
        "Successfully re-simulated %d / %d trials", len(results), len(failed_trials)
    )
    log.info("Generating failure mode GIFs...")

    for result in tqdm(results, desc="Creating GIFs"):
        run_idx = result["run_index"]
        gif_path = output_dir / f"FAILED_trial_{run_idx:03d}.gif"

        try:
            create_gif_for_trial(result, gif_path, fps=fps)
        except Exception as e:
            log.warning("Error creating GIF for trial %d: %s", run_idx, e)
            continue

    log.info("Complete! Generated %d failure mode GIFs in %s", len(results), output_dir)
    log.info(
        "These GIFs show what the simulation looked like for trials that failed quality checks."
    )


def main():
    parser = argparse.ArgumentParser(
        description="Generate GIFs for physics simulation trials",
        formatter_class=argparse.RawDescriptionHelpFormatter,
        epilog="""
Examples:
  # Generate GIFs for all successful trials
  python -m physicsTask.scripts.generate_gifs data/task_v3/batch_data.npy

  # Specify output directory
  python -m physicsTask.scripts.generate_gifs data/task_v3/batch_data.npy --output data/task_v3/gifs

  # Generate GIFs for failed trials (re-simulates without quality checks)
  python -m physicsTask.scripts.generate_gifs data/task_v3/failed_trials_log.json --failures

  # Limit number of failure GIFs
  python -m physicsTask.scripts.generate_gifs data/task_v3/failed_trials_log.json --failures --max-trials 10

  # Change FPS
  python -m physicsTask.scripts.generate_gifs data/task_v3/batch_data.npy --fps 15
        """,
    )

    parser.add_argument(
        "datafile", type=str, help="Path to batch_data.npy or failed_trials_log.json"
    )
    parser.add_argument(
        "--output",
        type=str,
        default=None,
        help="Output directory for GIFs (default: sibling of data file)",
    )
    parser.add_argument(
        "--fps", type=int, default=10, help="Frames per second for GIFs (default: 10)"
    )
    parser.add_argument(
        "--failures",
        action="store_true",
        help="Generate GIFs for failed trials (input must be failed_trials_log.json)",
    )
    parser.add_argument(
        "--max-trials",
        type=int,
        default=None,
        help="Maximum number of trials to generate GIFs for (failures mode)",
    )

    args = parser.parse_args()

    logging.basicConfig(level=logging.INFO, format="%(message)s")

    # Check file exists
    data_path = Path(args.datafile)
    if not data_path.exists():
        log.error("File '%s' not found", args.datafile)
        sys.exit(1)

    # Setup output directory
    if args.output is None:
        subdir = "failure_gifs" if args.failures else "gifs"
        output_dir = data_path.parent / subdir
    else:
        output_dir = Path(args.output)

    output_dir.mkdir(parents=True, exist_ok=True)
    log.info("FPS: %d", args.fps)

    if args.failures:
        generate_from_failures(
            args.datafile, output_dir, fps=args.fps, max_trials=args.max_trials
        )
    else:
        generate_from_batch(args.datafile, output_dir, fps=args.fps)


if __name__ == "__main__":
    main()
