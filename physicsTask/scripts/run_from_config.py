#!/usr/bin/env python3
"""
Run physics experiments from YAML configuration file.
Supports grouped condition designs with even block type distribution.
"""

from __future__ import annotations

import argparse
import json
import logging
import random
import sys
from itertools import product
from pathlib import Path

import numpy as np
import pandas as pd

# Try to import YAML (optional)
try:
    import yaml

    HAS_YAML = True
except ImportError:
    HAS_YAML = False

from physicsTask.experiment.runner import ExperimentRunner

log = logging.getLogger(__name__)


def load_config(config_path: str) -> dict:
    """Load configuration file (JSON or YAML)."""
    config_path = Path(config_path)

    if config_path.suffix in [".yaml", ".yml"]:
        if not HAS_YAML:
            raise ImportError(
                "PyYAML is required for YAML configs. Install with: pip install pyyaml\n"
                "Alternatively, use JSON format (.json)"
            )
        with open(config_path) as f:
            config = yaml.safe_load(f)
    elif config_path.suffix == ".json":
        with open(config_path) as f:
            config = json.load(f)
    else:
        raise ValueError(
            f"Unsupported config format: {config_path.suffix}. Use .json, .yaml, or .yml"
        )

    return config


def generate_trials_from_groups(config: dict) -> pd.DataFrame:
    """
    Generate trials from condition groups with even block type distribution.

    Args:
        config: Loaded YAML configuration

    Returns:
        DataFrame with trial specifications
    """
    all_trials = []

    for group in config["condition_groups"]:
        group_name = group["name"]
        block_types = group["block_types"]
        conditions = group["conditions"]
        occlusion_type = group.get("occlusion_type", "standard")
        no_randomize = group.get("no_randomize", False)
        fixed_speed_factor = group.get("fixed_speed_factor", None)

        log.info(f"\nProcessing group: {group_name}")
        if no_randomize:
            log.info("  (Fixed order - will not be randomized)")
        if fixed_speed_factor is not None:
            log.info(f"  (Fixed speed factor: {fixed_speed_factor})")

        # Get all condition values
        overlap_vals = conditions.get("overlap", {}).get("values", [1.0])
        egress_vals = conditions.get("egress", {}).get("values", [0.0])
        temporal_vals = conditions.get("temporal", {}).get("values", [0])
        mass_vals = conditions.get("mass", {}).get("values", [1.0])
        size_vals = conditions.get("size", {}).get("values", [1.0])

        # michotte_angle handling: check if using angle_vector_design
        michotte_angle_config = conditions.get("michotte_angle", {})
        angle_vector_design = michotte_angle_config.get("angle_vector_design", None)

        if angle_vector_design:
            # Special design: angle sampling strategies
            angle_vector = angle_vector_design.get("angles", [90, 75, 60, -60, -75])
            n_repeats = angle_vector_design.get("repeats", 2)
            sample_mode = angle_vector_design.get("sample_mode", "repeat_all")

            if sample_mode == "sample_without_replacement":
                # Sample from angle pool without replacement, replenish when exhausted
                log.info(
                    f"  Using angle sampling design: {n_repeats} trials per condition, sampling from {angle_vector}"
                )

                # Generate all combinations of non-angle conditions
                combinations = list(
                    product(
                        block_types,
                        overlap_vals,
                        egress_vals,
                        temporal_vals,
                        mass_vals,
                        size_vals,
                    )
                )

                # Calculate total trials needed across ALL combinations
                total_trials = len(combinations) * n_repeats

                # Create angle pool for ALL trials: sample without replacement with replenishment
                # Number of full cycles needed
                n_full_cycles = total_trials // len(angle_vector)
                n_remaining = total_trials % len(angle_vector)

                # Build angle pool: each cycle is independently shuffled
                angle_pool = []
                for _ in range(n_full_cycles):
                    cycle = angle_vector.copy()
                    random.shuffle(cycle)
                    angle_pool.extend(cycle)

                # Add remaining angles if needed
                if n_remaining > 0:
                    final_cycle = angle_vector.copy()
                    random.shuffle(final_cycle)
                    angle_pool.extend(final_cycle[:n_remaining])

                # Now assign angles sequentially to all trials
                angle_idx = 0
                for block, overlap, egress, temporal, mass, size in combinations:
                    for i in range(n_repeats):
                        angle = angle_pool[angle_idx]
                        angle_idx += 1
                        trial = {
                            "condition_group": group_name,
                            "block_type": block,
                            "occlusion_type": occlusion_type,
                            "overlap": overlap,
                            "egress": egress,
                            "temporal": temporal,
                            "mass": mass,
                            "size": size,
                            "michotte_angle": angle,
                            "no_randomize": no_randomize,
                            "fixed_speed_factor": fixed_speed_factor,
                        }
                        all_trials.append(trial)
            else:
                # Original behavior: repeat entire angle vector n_repeats times
                log.info(
                    f"  Using angle vector design: {angle_vector} × {n_repeats} repeats"
                )

                # Generate all combinations of non-angle conditions
                combinations = product(
                    block_types,
                    overlap_vals,
                    egress_vals,
                    temporal_vals,
                    mass_vals,
                    size_vals,
                )

                # For each combination, add trials with repeated angle vector
                for block, overlap, egress, temporal, mass, size in combinations:
                    # Repeat the angle vector n_repeats times
                    for _ in range(n_repeats):
                        for angle in angle_vector:
                            trial = {
                                "condition_group": group_name,
                                "block_type": block,
                                "occlusion_type": occlusion_type,
                                "overlap": overlap,
                                "egress": egress,
                                "temporal": temporal,
                                "mass": mass,
                                "size": size,
                                "michotte_angle": angle,
                                "no_randomize": no_randomize,
                                "fixed_speed_factor": fixed_speed_factor,
                            }
                            all_trials.append(trial)
        else:
            # Original behavior: factorial design with random angle selection
            michotte_angle_vals = michotte_angle_config.get("values", None)

            # Handle trials_per_block or trials_per_combination for simple replication
            trials_per_block = group.get("trials_per_block", None)
            trials_per_combination = group.get("trials_per_combination", None)
            # Use whichever is specified
            n_reps = (
                trials_per_block
                if trials_per_block is not None
                else (
                    trials_per_combination if trials_per_combination is not None else 1
                )
            )

            # Generate all combinations (full factorial within group)
            combinations = product(
                block_types,
                overlap_vals,
                egress_vals,
                temporal_vals,
                mass_vals,
                size_vals,
            )

            # Create trial for each combination
            for block, overlap, egress, temporal, mass, size in combinations:
                # Replicate this combination n_reps times
                for _ in range(n_reps):
                    # Randomly select ONE michotte_angle from allowed values
                    if michotte_angle_vals is not None and len(michotte_angle_vals) > 0:
                        selected_angle = random.choice(michotte_angle_vals)
                    else:
                        # No angle specified - will use runner's default random selection
                        selected_angle = None

                    trial = {
                        "condition_group": group_name,
                        "block_type": block,
                        "occlusion_type": occlusion_type,
                        "overlap": overlap,
                        "egress": egress,
                        "temporal": temporal,
                        "mass": mass,
                        "size": size,
                        "michotte_angle": selected_angle,
                        "no_randomize": no_randomize,
                        "fixed_speed_factor": fixed_speed_factor,
                    }
                    all_trials.append(trial)

        log.info(
            f"  Generated {len(all_trials) - len([t for t in all_trials if t['condition_group'] != group_name])} trials"
        )

    # Convert to DataFrame
    df = pd.DataFrame(all_trials)

    log.info(f"\nTotal base trials generated: {len(df)}")

    # Balanced random assignment of speed factors (if configured)
    sim_config = config.get("simulation", {})
    speed_factors = sim_config.get("speed_factors", None)

    if speed_factors and len(speed_factors) > 1:
        import numpy as np

        n_trials = len(df)
        n_speeds = len(speed_factors)

        # Calculate balanced distribution
        base_count = n_trials // n_speeds
        remainder = n_trials % n_speeds

        # Create balanced speed array
        speed_array = []
        for i, speed in enumerate(speed_factors):
            # Add extra trial to first 'remainder' speeds to handle uneven division
            count = base_count + (1 if i < remainder else 0)
            speed_array.extend([speed] * count)

        # Shuffle with fixed seed for reproducibility
        seed = sim_config.get("seed", 42)
        np.random.seed(seed)
        np.random.shuffle(speed_array)

        # Assign speeds to trials
        df["speed_factor"] = speed_array

        log.info("\nBalanced random speed assignment:")
        log.info(f"  Total trials: {n_trials}")
        log.info(f"  Speed factors: {speed_factors}")
        log.info("\nSpeed factor distribution:")
        speed_counts = df["speed_factor"].value_counts().sort_index()
        print(speed_counts)
        for speed in speed_factors:
            count = speed_counts.get(speed, 0)
            percentage = (count / n_trials) * 100
            log.info(f"  Speed {speed}: {count} trials ({percentage:.1f}%)")

    # Override speeds for trials with fixed_speed_factor
    if "fixed_speed_factor" in df.columns:
        fixed_speed_trials = df["fixed_speed_factor"].notna()
        if fixed_speed_trials.any():
            log.info("\nOverriding speeds for trials with fixed_speed_factor:")
            for group_name in df[fixed_speed_trials]["condition_group"].unique():
                group_mask = (df["condition_group"] == group_name) & fixed_speed_trials
                fixed_speed = df[group_mask]["fixed_speed_factor"].iloc[0]
                df.loc[group_mask, "speed_factor"] = fixed_speed
                count = group_mask.sum()
                log.info(
                    f"  {group_name}: {count} trials set to speed_factor={fixed_speed}"
                )

    # Show distribution
    log.info("\nBlock type distribution:")
    print(df["block_type"].value_counts().sort_index())

    log.info("\nCondition group distribution:")
    print(df["condition_group"].value_counts())

    return df


def run_experiment_from_config(config_path: str, output_dir: str = None):
    """
    Run complete experiment from configuration file.

    Args:
        config_path: Path to YAML config file
        output_dir: Optional output directory override
    """
    log.info("RUNNING EXPERIMENT FROM CONFIG")

    # Load config
    log.info(f"\n1. Loading configuration from: {config_path}")
    config = load_config(config_path)

    experiment_name = config.get("experiment_name", "experiment")
    log.info(f"   Experiment: {experiment_name}")

    # Generate trial design
    log.info("\n2. Generating trial design...")
    df_design = generate_trials_from_groups(config)

    # Add run indices (temporary, will be reassigned after ordering)
    df_design["run_index"] = range(len(df_design))

    # Randomize order if specified, respecting no_randomize flag
    sim_config = config.get("simulation", {})
    seed = sim_config.get("seed", None)
    if seed is not None:
        log.info(f"\n3. Randomizing trial order (seed={seed})...")

        # Get list of no_randomize groups in config order
        no_randomize_groups = []
        for group in config["condition_groups"]:
            if group.get("no_randomize", False):
                no_randomize_groups.append(group["name"])

        if len(no_randomize_groups) > 0:
            # Separate randomizable trials from no_randomize trials
            randomizable_mask = ~df_design["condition_group"].isin(no_randomize_groups)
            randomizable_trials = (
                df_design[randomizable_mask]
                .sample(frac=1, random_state=seed)
                .reset_index(drop=True)
            )

            # First no_randomize group goes at start, rest go at end in config order
            first_group = df_design[
                df_design["condition_group"] == no_randomize_groups[0]
            ]
            end_groups = []
            for group_name in no_randomize_groups[1:]:
                group_trials = df_design[df_design["condition_group"] == group_name]
                end_groups.append(group_trials)

            # Concatenate: first + randomized middle + end groups in order
            df_parts = [first_group, randomizable_trials] + end_groups
            df_design = pd.concat(df_parts, ignore_index=True)

            total_fixed = len(first_group) + sum(len(df) for df in end_groups)
            log.info(f"   Randomized {len(randomizable_trials)} trials")
            log.info(f"   Fixed {total_fixed} trials in config order:")
            log.info(
                f"     - {no_randomize_groups[0]}: {len(first_group)} trials (at start)"
            )
            for i, group_name in enumerate(no_randomize_groups[1:]):
                count = len(end_groups[i])
                log.info(f"     - {group_name}: {count} trials (at end)")
        else:
            # No special ordering - randomize all
            df_design = df_design.sample(frac=1, random_state=seed).reset_index(
                drop=True
            )

        # Reassign run indices after ordering
        df_design["run_index"] = range(len(df_design))

    # Setup output directory
    output_config = config.get("output", {})
    if output_dir is None:
        output_dir = output_config.get("directory", f"data/{experiment_name}")

    output_path = Path(output_dir)
    output_path.mkdir(parents=True, exist_ok=True)

    log.info(f"\n4. Output directory: {output_path}")

    # Save design
    if output_config.get("save_design_excel", True):
        design_path = output_path / "experiment_design.xlsx"
        df_design.to_excel(design_path, index=False)
        log.info(f"   Saved design: {design_path}")

    # Run experiments
    log.info(f"\n5. Running {len(df_design)} trials...")
    log.info(f"   Frame count: {sim_config.get('frameN', 120)}")
    log.info(f"   Max retries: {sim_config.get('max_retries', 3)}")

    try:
        from tqdm import tqdm

        use_tqdm = True
    except ImportError:
        use_tqdm = False
        log.info("   (Install tqdm for progress bar: pip install tqdm)")

    runner = ExperimentRunner(
        df_design=df_design,
        frameN=sim_config.get("frameN", 120),
        max_retries=sim_config.get("max_retries", 3),
        verbose=False,
        reject_wall_bounces=sim_config.get("reject_wall_bounces", False),
        save_failed_trials_log=output_config.get("save_failed_trials_log", False),
    )

    # Run with progress bar if available
    if use_tqdm:
        results = []
        with tqdm(total=len(df_design), desc="Running trials") as pbar:
            for idx in range(len(df_design)):
                setup = df_design.iloc[idx]
                physics_conditions = {
                    "overlap": setup.get("overlap", 1.0),
                    "egress": setup.get("egress", 0.0),
                    "temporal": setup.get("temporal", 0),
                    "mass": setup.get("mass", 1.0),
                    "size": setup.get("size", 1.0),
                }
                block_type = setup.get("block_type", "michotte")
                occlusion_type = setup.get("occlusion_type", "standard")

                result = None
                retry_count = 0
                while result is None and retry_count < runner.max_retries:
                    result = runner.run_single_trial(
                        idx, physics_conditions, block_type, occlusion_type
                    )
                    if result is None:
                        retry_count += 1

                if result is not None:
                    results.append(result)
                else:
                    # Track failed trial
                    if runner.save_failed_trials_log:
                        failed_trial_info = {
                            "run_index": idx,
                            "block_type": block_type,
                            "occlusion_type": occlusion_type,
                            "physics_conditions": physics_conditions,
                            "retry_count": retry_count,
                        }
                        runner.failed_trials.append(failed_trial_info)

                pbar.update(1)
    else:
        results = runner.run_experiments()

    log.info(f"\n   Completed: {len(results)} / {len(df_design)} trials")

    # Save results
    log.info("\n6. Saving results...")

    if output_config.get("save_batch_data", True):
        batch_path = output_path / "batch_data.npy"
        np.save(batch_path, results)
        log.info(f"   SAVED: {batch_path}")

    # Process results and create mapping for successful trials only
    log.info("   Processing successful trials and creating mappings...")
    trial_mapping = []  # Track original_trial -> path_number mapping
    metadata = []  # Track metadata for successful trials only
    reduced_data = {}
    path_counter = 0  # Sequential path numbering
    base_diameter = 0.125  # Default base diameter from PhysicsEntity

    for idx, run in enumerate(results):
        # Debug: Check what type run is
        if not isinstance(run, dict):
            log.warning("Result %d is type %s, skipping...", idx, type(run))
            continue

        try:
            original_trial = run.get("run_index", idx)
            objA_reduced = run.get("A_pos_reduced", [])
            objB_reduced = run.get("B_pos_reduced", [])

            if not objA_reduced or not objB_reduced:
                log.warning(
                    "Result %d (trial %s) missing trajectory data, skipping...",
                    idx,
                    original_trial,
                )
                continue

            # Get size info from design
            if original_trial < len(df_design):
                setup = df_design.iloc[original_trial]
                size_multiplier = setup.get("size", 1.0)
            else:
                size_multiplier = 1.0

            # Use sequential path numbering (0, 1, 2...) instead of original trial number
            if output_config.get("save_reduced_paths", True):
                reduced_data[f"path{path_counter}_objA_x"] = [
                    pos[0] for pos in objA_reduced
                ]
                reduced_data[f"path{path_counter}_objA_y"] = [
                    pos[1] for pos in objA_reduced
                ]
                reduced_data[f"path{path_counter}_objB_x"] = [
                    pos[0] for pos in objB_reduced
                ]
                reduced_data[f"path{path_counter}_objB_y"] = [
                    pos[1] for pos in objB_reduced
                ]

            # Record mapping and metadata for successful trials
            trial_mapping.append(
                {"original_trial": original_trial, "path_number": path_counter}
            )

            # Pull per-trial physics parameters from the design row
            trial_design = df_design.iloc[original_trial] if original_trial < len(df_design) else {}
            metadata.append(
                {
                    "path_number": path_counter,
                    "original_trial": original_trial,
                    "block_type": trial_design.get("block_type", "michotte"),
                    "michotte_angle": trial_design.get("michotte_angle", ""),
                    "speed_factor": trial_design.get("speed_factor", 1.0),
                    "overlap": trial_design.get("overlap", 1.0),
                    "egress": trial_design.get("egress", 0.0),
                    "temporal": trial_design.get("temporal", 0),
                    "mass": trial_design.get("mass", 1.0),
                    "size": size_multiplier,
                    "cueSizeA": size_multiplier * base_diameter,
                    "cueSizeB": base_diameter,
                    "feedback_bias": 0,
                }
            )

            path_counter += 1

        except Exception as e:
            log.warning("Error processing result %d: %s", idx, e)
            continue

    # Save reduced paths
    if output_config.get("save_reduced_paths", True):
        df_reduced = pd.DataFrame(reduced_data)
        reduced_path = output_path / "reduced_paths.csv"
        df_reduced.to_csv(reduced_path, index=False)
        log.info(f"   Saved: {reduced_path}")

    # Save trial mapping for PsychoPy to use
    df_mapping = pd.DataFrame(trial_mapping)
    mapping_path = output_path / "trial_index_mapping.csv"
    df_mapping.to_csv(mapping_path, index=False)
    log.info(f"   Saved: {mapping_path} ({len(trial_mapping)} valid trials)")

    # Save metadata (only for successful trials, with sequential path numbers)
    df_metadata = pd.DataFrame(metadata)
    metadata_path = output_path / "trial_metadata.csv"
    df_metadata.to_csv(metadata_path, index=False)
    log.info(f"   Saved: {metadata_path}")

    if output_config.get("save_full_paths", True):
        log.info("   Saving full paths...")
        full_data = {}
        aligned_data = {}
        # Single counter shared by both writers — PV and PA paths share path{n} index.
        # If a future change adds filtering to one writer but not the other and the counter
        # is duplicated, indices drift and PV/PA become silently mismatched. One increment
        # site = guaranteed lockstep alignment.
        full_path_counter = 0

        for idx, run in enumerate(results):
            # Debug: Check what type run is
            if not isinstance(run, dict):
                log.warning("Result %d is type %s, skipping...", idx, type(run))
                continue

            try:
                objA_full = run.get("A_pos", [])
                objB_full = run.get("B_pos", [])
                objC_full = run.get("C_pos", [])  # PA-aligned cubeA-equivalent
                objD_full = run.get("D_pos", [])  # PA-aligned cubeB-equivalent

                if not objA_full or not objB_full:
                    log.warning(
                        "Result %d missing PV trajectory data, skipping...", idx
                    )
                    continue
                if not objC_full or not objD_full:
                    # Defensive — C/D are populated whenever A/B are, since cubeC/cubeD are
                    # deepcopies of cubeA/cubeB simulated in the same loop. PV write proceeds
                    # but PA is skipped for this counter, which would drift indices. Issue a
                    # warning so the failure mode is loud, not silent.
                    log.warning(
                        "Result %d missing PA trajectory data; aligned CSV will skip "
                        "this trial and PV/PA indices may drift.",
                        idx,
                    )

                # PV write — uses objA/objB from cubeA/cubeB (manipulated)
                full_data[f"path{full_path_counter}_objA_x"] = [
                    pos[0] for pos in objA_full
                ]
                full_data[f"path{full_path_counter}_objA_y"] = [
                    pos[1] for pos in objA_full
                ]
                full_data[f"path{full_path_counter}_objB_x"] = [
                    pos[0] for pos in objB_full
                ]
                full_data[f"path{full_path_counter}_objB_y"] = [
                    pos[1] for pos in objB_full
                ]

                # PA write — uses cubeC/cubeD output but renames columns to objA/objB so
                # the JS `loadFullPaths` loader is reusable verbatim against this CSV.
                if objC_full and objD_full:
                    aligned_data[f"path{full_path_counter}_objA_x"] = [
                        pos[0] for pos in objC_full
                    ]
                    aligned_data[f"path{full_path_counter}_objA_y"] = [
                        pos[1] for pos in objC_full
                    ]
                    aligned_data[f"path{full_path_counter}_objB_x"] = [
                        pos[0] for pos in objD_full
                    ]
                    aligned_data[f"path{full_path_counter}_objB_y"] = [
                        pos[1] for pos in objD_full
                    ]

                full_path_counter += 1

            except Exception as e:
                log.warning("Error processing result %d: %s", idx, e)
                continue

        df_full = pd.DataFrame(dict([(k, pd.Series(v)) for k, v in full_data.items()]))
        full_path = output_path / "full_paths.csv"
        df_full.to_csv(full_path, index=False)
        log.info(f"   Saved: {full_path}")

        df_aligned = pd.DataFrame(
            dict([(k, pd.Series(v)) for k, v in aligned_data.items()])
        )
        aligned_path = output_path / "full_paths_aligned.csv"
        df_aligned.to_csv(aligned_path, index=False)
        log.info(f"   Saved: {aligned_path}")

    # Save failed trials log if enabled and there are failures
    if (
        output_config.get("save_failed_trials_log", False)
        and len(runner.failed_trials) > 0
    ):
        import json

        # Convert numpy types to native Python types for JSON serialization
        def convert_to_native(obj):
            if isinstance(obj, np.integer):
                return int(obj)
            elif isinstance(obj, np.floating):
                return float(obj)
            elif isinstance(obj, np.ndarray):
                return obj.tolist()
            elif isinstance(obj, dict):
                return {key: convert_to_native(value) for key, value in obj.items()}
            elif isinstance(obj, list):
                return [convert_to_native(item) for item in obj]
            else:
                return obj

        failed_trials_native = convert_to_native(runner.failed_trials)
        failed_log_path = output_path / "failed_trials_log.json"
        with open(failed_log_path, "w") as f:
            json.dump(failed_trials_native, f, indent=2)
        log.info(
            f"\n   WARNING: {len(runner.failed_trials)} trials failed after max retries"
        )
        log.info(f"   Failed trials logged to: {failed_log_path}")

    log.info("EXPERIMENT COMPLETE!")
    log.info(f"\nResults saved to: {output_path}")
    log.info(f"Total trials: {len(results)}")
    log.info("\nTo visualize results:")
    log.info(
        f"  python -m physicsTask.scripts.visualize {output_path / 'batch_data.npy'}"
    )

    return results, df_design


def run_quick_demo(output_dir: str = None, generate_gifs: bool = False):
    """
    Run a small demo experiment (5 trials) showcasing different physics manipulations.

    Generates trials with: baseline, egress +15, egress -15, overlap 0.8, temporal delay 3.
    Optionally generates GIFs for visual inspection.

    Args:
        output_dir: Output directory (default: physicsTask/examples/demo_output)
        generate_gifs: Whether to generate GIFs after simulation
    """
    import random

    log.info("QUICK DEMO - Physics Simulation")

    # Fixed seed for reproducibility
    random.seed(42)
    np.random.seed(42)

    demo_trials = [
        {
            "egress": 0.0,
            "overlap": 1.0,
            "temporal": 0,
            "mass": 1.0,
            "size": 1.0,
            "block_type": "michotte",
            "label": "baseline (natural physics)",
        },
        {
            "egress": 15.0,
            "overlap": 1.0,
            "temporal": 0,
            "mass": 1.0,
            "size": 1.0,
            "block_type": "michotte",
            "label": "egress +15 degrees",
        },
        {
            "egress": -15.0,
            "overlap": 1.0,
            "temporal": 0,
            "mass": 1.0,
            "size": 1.0,
            "block_type": "michotte",
            "label": "egress -15 degrees",
        },
        {
            "egress": 0.0,
            "overlap": 0.8,
            "temporal": 0,
            "mass": 1.0,
            "size": 1.0,
            "block_type": "michotte",
            "label": "overlap 0.8 (gap)",
        },
        {
            "egress": 0.0,
            "overlap": 1.0,
            "temporal": 3,
            "mass": 1.0,
            "size": 1.0,
            "block_type": "michotte",
            "label": "temporal delay (3 frames)",
        },
    ]

    # Setup output
    if output_dir is None:
        output_dir = str(Path(__file__).parent.parent / "examples" / "demo_output")
    output_path = Path(output_dir)
    output_path.mkdir(parents=True, exist_ok=True)

    log.info(f"\nGenerating {len(demo_trials)} demo trials...")
    log.info(f"Output: {output_path}\n")

    results = []
    for i, trial in enumerate(demo_trials):
        label = trial.pop("label")
        block_type = trial.pop("block_type")
        log.info(f"  [{i + 1}/{len(demo_trials)}] {label}...")

        runner = ExperimentRunner(
            num_runs=1,
            block_type=block_type,
            physics_conditions=trial,
            frameN=120,
            max_retries=5,
            verbose=False,
        )
        trial_results = runner.run_experiments()
        if trial_results:
            r = trial_results[0]
            r["run_index"] = i
            results.append(r)
            log.info(f"         OK (cutoff frame {r.get('cutoff_index', '?')})")
        else:
            log.info("         FAILED (skipping)")

    # Save batch data
    batch_path = output_path / "batch_data.npy"
    np.save(batch_path, results)
    log.info(f"\nSaved {len(results)} trials to {batch_path}")

    # Generate GIFs if requested
    if generate_gifs:
        log.info("\nGenerating GIFs...")
        try:
            from physicsTask.scripts.generate_gifs import generate_from_batch

            gif_dir = output_path / "gifs"
            gif_dir.mkdir(exist_ok=True)
            generate_from_batch(str(batch_path), gif_dir, fps=10)
        except Exception as e:
            log.info(f"GIF generation failed: {e}")
            log.info("You can generate GIFs manually with:")
            log.info(f"  python -m physicsTask.scripts.generate_gifs {batch_path}")

    log.info("DEMO COMPLETE")
    log.info(f"\nFiles in {output_path}:")
    log.info(f"  batch_data.npy - Simulation data ({len(results)} trials)")
    if generate_gifs:
        log.info("  gifs/          - Animated GIFs")
    log.info("\nNext steps:")
    log.info("  # Visualize interactively (requires pygame)")
    log.info(f"  python -m physicsTask.scripts.visualize {batch_path}")
    log.info("  # Generate GIFs")
    log.info(f"  python -m physicsTask.scripts.generate_gifs {batch_path}")

    return results


def main():
    parser = argparse.ArgumentParser(
        description="Run physics experiment from YAML configuration",
        formatter_class=argparse.RawDescriptionHelpFormatter,
        epilog="""
Examples:
  # Quick demo: generate 5 example trials with GIFs
  python -m physicsTask.scripts.run_from_config --quick-demo --gifs

  # Quick demo: just simulation data (no GIFs)
  python -m physicsTask.scripts.run_from_config --quick-demo

  # Run experiment from config
  python -m physicsTask.scripts.run_from_config example_experiment_config.yaml

  # Specify output directory
  python -m physicsTask.scripts.run_from_config example_experiment_config.yaml --output data/my_experiment

  # Show what trials would be generated (dry run)
  python -m physicsTask.scripts.run_from_config example_experiment_config.yaml --dry-run
        """,
    )

    parser.add_argument(
        "config",
        type=str,
        nargs="?",
        default=None,
        help="Path to YAML/JSON configuration file",
    )
    parser.add_argument(
        "--output", type=str, default=None, help="Output directory (overrides config)"
    )
    parser.add_argument(
        "--dry-run",
        action="store_true",
        help="Generate design but do not run simulations",
    )
    parser.add_argument(
        "--quick-demo",
        action="store_true",
        help="Run a small demo (5 trials) showcasing different manipulations",
    )
    parser.add_argument(
        "--gifs",
        action="store_true",
        help="Generate GIFs after simulation (use with --quick-demo)",
    )

    args = parser.parse_args()

    logging.basicConfig(level=logging.INFO, format="%(message)s")

    if args.quick_demo:
        run_quick_demo(output_dir=args.output, generate_gifs=args.gifs)
        return

    # Config is required for non-demo mode
    if args.config is None:
        parser.error("config is required (or use --quick-demo)")

    # Check config file exists
    if not Path(args.config).exists():
        log.error("Config file not found: %s", args.config)
        sys.exit(1)

    if args.dry_run:
        # Just show what would be generated
        log.info("DRY RUN - Generating trial design without running simulations")
        config = load_config(args.config)
        df_design = generate_trials_from_groups(config)
        log.info("\nFirst 10 trials:")
        print(df_design.head(10))
        log.info("\nLast 10 trials:")
        print(df_design.tail(10))
    else:
        # Run full experiment
        results, df_design = run_experiment_from_config(args.config, args.output)


if __name__ == "__main__":
    main()
