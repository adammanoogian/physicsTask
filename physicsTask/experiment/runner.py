"""
Experiment runner for physics simulations.
Orchestrates trials, applies conditions, and collects results.
"""

from __future__ import annotations

import copy
import math
import random

import numpy as np
import pandas as pd

# Import from our modules using relative imports
from ..core.engine import (
    Boundary,
    CollisionDetector,
    Engine,
    PhysicsEntity,
)
from ..utils.analysis import (
    check_overlap,
    compute_trajectory_metrics,
    count_collisions,
)
from ..utils.coordinates import (
    angle_starting_coordinates,
    type_3_collision_starting_coordinates,
)
from .conditions import ExperimentDesign


class ExperimentRunner:
    """
    Run physics simulation experiments with configurable conditions.

    Supports:
    - Excel-based design (backward compatibility)
    - Programmatic design using ExperimentDesign
    - Multiple block types (michotte, two_random, etc.)
    - Physics manipulations (overlap, egress, temporal, mass, size)
    - Control trials with natural physics
    - Automatic retry on failed trials
    """

    def __init__(
        self,
        df_design: pd.DataFrame | None = None,
        experiment_design: ExperimentDesign | None = None,
        num_runs: int | None = None,
        block_type: str | None = None,
        physics_conditions: dict | None = None,
        frameN: int = 120,
        max_retries: int = 3,
        verbose: bool = True,
        reject_wall_bounces: bool = False,
        save_failed_trials_log: bool = False,
    ):
        """
        Initialize experiment runner.

        Args:
            df_design: DataFrame with trial specifications (legacy)
            experiment_design: ExperimentDesign object
            num_runs: Number of runs for single-condition experiments
            block_type: Type of collision setup
            physics_conditions: Physics manipulation parameters
            frameN: Number of frames per simulation
            max_retries: Maximum retry attempts for failed trials
            verbose: Print progress messages
            reject_wall_bounces: Reject trials with any wall bounces
            save_failed_trials_log: Track trials that fail after max retries
        """
        self.results = []
        self.frameN = frameN
        self.skip_counter = 0
        self.max_retries = max_retries
        self.verbose = verbose
        self.reject_wall_bounces = reject_wall_bounces
        self.save_failed_trials_log = save_failed_trials_log
        self.failed_trials = []  # Track failed trials

        # Handle different input types
        if experiment_design is not None:
            self.df_design = experiment_design.trials
            self.num_runs = len(experiment_design.trials)
        elif df_design is not None:
            self.df_design = df_design
            self.num_runs = df_design.shape[0]
        elif (
            num_runs is not None
            and block_type is not None
            and physics_conditions is not None
        ):
            # Single condition repeated
            self.num_runs = num_runs
            self.block_type = block_type
            self.physics_conditions = physics_conditions
            self.df_design = None
        else:
            raise ValueError(
                "Must provide either df_design, experiment_design, or (num_runs, block_type, physics_conditions)"
            )

    def setup_launch_params(
        self,
        cube: PhysicsEntity,
        rest: float | None = None,
        start_x1: float | None = None,
        start_y1: float | None = None,
        vx1: float | None = None,
        vy1: float | None = None,
        speed_factor: float = 1.0,
    ):
        """Set initial position and velocity for an entity."""
        cube.restitution = rest if rest is not None else 1
        cube.x = start_x1 if start_x1 is not None else random.uniform(0.1, 0.9)
        cube.y = start_y1 if start_y1 is not None else random.uniform(0.1, 0.9)
        cube.vx = (
            vx1 if vx1 is not None else random.randint(-5, 5) / self.frameN
        ) * speed_factor
        cube.vy = (
            vy1 if vy1 is not None else random.randint(1, 5) / self.frameN
        ) * speed_factor

    def skip_criteria(
        self,
        cubeA_col: list,
        cubeB_col: list,
        run_idx: int,
        cubeA_pos: list,
        cubeB_pos: list,
        col_limit: int,
        dist_limit: float,
        cubeA: PhysicsEntity,
        cubeB: PhysicsEntity,
        block_type: str,
    ) -> tuple:
        """
        Check if trial should be skipped based on quality criteria.

        Args:
            block_type: Type of collision setup (michotte, michotte_angle, two_random)

        Returns:
            Tuple of (should_skip: bool, failure_reason: str or None)
        """
        circ_total, side_total, vert_total, catch = count_collisions(
            cubeA_col, cubeB_col
        )

        # Reject SIDE wall bounces only (left/right walls) if configured
        # Note: Does NOT reject bottom wall (vert) or top wall (catch zone)
        if self.reject_wall_bounces:
            # For michotte/michotte_angle: only count objB side bounces AFTER collision
            # (We don't care about objA hitting walls before the collision)
            if block_type in ["michotte", "michotte_angle"]:
                # Find first circular collision index
                first_circ_idx = None
                for i in range(len(cubeA_col)):
                    if cubeA_col[i] == "circ" or (
                        i < len(cubeB_col) and cubeB_col[i] == "circ"
                    ):
                        first_circ_idx = i
                        break

                if first_circ_idx is not None:
                    # Only count objB (target) side bounces AFTER collision
                    post_collision_B = cubeB_col[first_circ_idx + 1 :]
                    side_bounces_B = sum(1 for col in post_collision_B if col == "side")

                    if side_bounces_B > 0:
                        if self.verbose:
                            print(
                                f"Trial {run_idx} skipped: objB post-collision side wall bounce (count={side_bounces_B})."
                            )
                        return (
                            True,
                            f"objB_post_collision_side_bounce (count={side_bounces_B})",
                        )
                # If no collision yet, don't reject on wall bounces
            else:
                # For other block types (two_random): check all side wall bounces from both objects
                if side_total > 0:
                    if self.verbose:
                        print(
                            f"Trial {run_idx} skipped: side wall bounce detected (count={side_total})."
                        )
                    return True, f"side_wall_bounce (count={side_total})"

        # Must hit catch zone
        if not catch:
            if self.verbose:
                print(f"Trial {run_idx} skipped: catch condition not met.")
            return True, "no_catch_zone_hit"

        # Must not overlap at end
        overlap_exists, _ = CollisionDetector.detect(cubeA, cubeB)
        if overlap_exists:
            if self.verbose:
                print(f"Trial {run_idx} skipped: final overlap condition not met.")
            return True, "final_overlap"

        # Must have at least one circular collision
        if circ_total == 0:
            if self.verbose:
                print(f"Trial {run_idx} skipped: no circular collision condition met.")
            return True, "no_circular_collision"

        return False, None

    def apply_physics_conditions(
        self, cubeA: PhysicsEntity, cubeB: PhysicsEntity, conditions: dict[str, float]
    ):
        """
        Apply physics manipulations to entities.

        Args:
            cubeA, cubeB: Entities to modify
            conditions: Dictionary of condition names and values
        """
        # Overlap manipulation (collision detection radius)
        if "overlap" in conditions and not math.isnan(conditions.get("overlap", 1.0)):
            cubeA.overlap = conditions["overlap"]

        # Egress angle manipulation (post-collision trajectory)
        if "egress" in conditions and not math.isnan(conditions.get("egress", 0.0)):
            cubeB.egress = conditions["egress"]

        # Mass manipulation
        if "mass" in conditions and not math.isnan(conditions.get("mass", 1.0)):
            cubeA.mass = conditions["mass"]
            cubeB.mass = 1.0

        # Temporal delay
        if "temporal" in conditions and not math.isnan(conditions.get("temporal", 0)):
            cubeB.temporal = int(conditions["temporal"])

        # Size manipulation
        if "size" in conditions and not math.isnan(conditions.get("size", 1.0)):
            cubeA.diameter = conditions["size"] * cubeB.diameter
            cubeA.radius = cubeA.diameter * 0.5

    def calculate_cutoff_index(
        self, cubeA_col: list, cubeB_col: list, occlusion_type: str = "standard"
    ) -> int:
        """
        Calculate occlusion cutoff point.

        Args:
            cubeA_col, cubeB_col: Collision histories
            occlusion_type: Type of occlusion
                - "standard": midpoint between collision and catch (default)
                - "pre-collision_occlusion": 3/4 from start to collision

        Returns:
            Frame index for occlusion cutoff
        """

        def find_first_index(collision_list, target):
            for index, val in enumerate(collision_list):
                if val == target:
                    return index
            return len(collision_list)

        # Find first circular collision
        first_circ_A = find_first_index(cubeA_col, "circ")
        first_circ_B = find_first_index(cubeB_col, "circ")
        first_circ = min(first_circ_A, first_circ_B)

        if occlusion_type == "pre-collision_occlusion":
            # Cutoff is 3/4 from start (0) to collision
            cutoff_index = int(first_circ * 0.75)
        else:
            # Standard: Find first catch
            first_catch_A = find_first_index(cubeA_col, "catch")
            first_catch_B = find_first_index(cubeB_col, "catch")
            first_catch = min(first_catch_A, first_catch_B)

            # Cutoff is midpoint between collision and catch
            cutoff_index = (first_circ + first_catch) // 2

        return cutoff_index

    def setup_initial_conditions(
        self, block_type: str, run_idx: int, cubeA: PhysicsEntity, cubeB: PhysicsEntity
    ):
        """
        Set up initial positions and velocities based on block type.

        Args:
            block_type: Type of collision setup
            run_idx: Trial index
            cubeA, cubeB: Entities to initialize
        """
        # Get speed_factor from design if it exists
        speed_factor = 1.0
        if self.df_design is not None and "speed_factor" in self.df_design.columns:
            speed_factor = self.df_design.iloc[run_idx]["speed_factor"]

        if block_type == "two_random":
            coords = type_3_collision_starting_coordinates(
                start_x1=0.25, start_x2=0.75, flight_time=50
            )
            self.setup_launch_params(
                cubeA,
                start_y1=0.1,
                start_x1=coords["start_x1"],
                vx1=coords["vx1"],
                vy1=coords["vy1"],
                speed_factor=speed_factor,
            )
            self.setup_launch_params(
                cubeB,
                start_y1=0.1,
                start_x1=coords["start_x2"],
                vx1=coords["vx2"],
                vy1=coords["vy2"],
                speed_factor=speed_factor,
            )

            # Ensure no initial overlap
            while check_overlap(cubeA, cubeB)[0]:
                self.setup_launch_params(cubeA, start_y1=0.1, speed_factor=speed_factor)
                self.setup_launch_params(cubeB, start_y1=0.1, speed_factor=speed_factor)

        elif block_type == "michotte_angle":
            if (
                self.df_design is not None
                and "michotte_angle" in self.df_design.columns
            ):
                # Use run_index filtering instead of iloc to handle randomized trials
                angle_row = self.df_design[self.df_design["run_index"] == run_idx]
                if len(angle_row) > 0:
                    angle_deg = angle_row.iloc[0]["michotte_angle"]
                    # Handle None/NaN values - fall back to random selection
                    if angle_deg is None or (
                        isinstance(angle_deg, float) and math.isnan(angle_deg)
                    ):
                        angle_deg = random.choice([-75, -60, 60, 75])
                else:
                    angle_deg = random.choice([-75, -60, 60, 75])
            else:
                angle_deg = random.choice([-75, -60, 60, 75])

            # Use angle exactly as specified (positive or negative)
            coords = angle_starting_coordinates(
                angle_deg, target_x=0.5, target_y=0.5, start_y=0.1, flight_time=50.0
            )
            self.setup_launch_params(
                cubeA,
                start_x1=coords["start_x1"],
                start_y1=0.1,
                vx1=coords["vx1"],
                vy1=coords["vy1"],
                speed_factor=speed_factor,
            )
            self.setup_launch_params(
                cubeB,
                start_x1=0.5,
                start_y1=0.5,
                vx1=0,
                vy1=0,
                speed_factor=speed_factor,
            )

        elif block_type == "michotte":
            # Classic Michotte launching
            self.setup_launch_params(
                cubeA,
                start_x1=0.5,
                start_y1=0.1,
                vx1=0,
                vy1=0.01,
                speed_factor=speed_factor,
            )
            self.setup_launch_params(
                cubeB,
                start_x1=0.5,
                start_y1=0.5,
                vx1=0,
                vy1=0,
                speed_factor=speed_factor,
            )

        elif block_type == "psychophysics":
            self.setup_launch_params(
                cubeA,
                start_x1=0.5,
                start_y1=0.1,
                vx1=0,
                vy1=random.uniform(0.003, 0.004),
                speed_factor=speed_factor,
            )
            self.setup_launch_params(
                cubeB,
                start_x1=0.5,
                start_y1=0.5,
                vx1=0,
                vy1=0,
                speed_factor=speed_factor,
            )

        else:
            # Default random setup
            self.setup_launch_params(cubeA, start_y1=0.1, speed_factor=speed_factor)
            self.setup_launch_params(cubeB, start_y1=0.5, speed_factor=speed_factor)

    def run_single_trial(
        self,
        run_idx: int,
        physics_conditions: dict[str, float],
        block_type: str,
        occlusion_type: str = "standard",
    ) -> dict | None:
        """
        Run a single trial simulation.

        Args:
            run_idx: Trial index
            physics_conditions: Physics manipulation parameters
            block_type: Type of collision setup
            occlusion_type: Type of occlusion ("standard" or "pre-collision_occlusion")

        Returns:
            Dictionary with trial results, or None if failed
        """
        if self.verbose:
            print(f"Running trial: {run_idx}")

        # Initialize entities
        cubeA = PhysicsEntity(name=f"cubeA_{run_idx}")
        cubeB = PhysicsEntity(name=f"cubeB_{run_idx}")

        # Set initial conditions
        self.setup_initial_conditions(block_type, run_idx, cubeA, cubeB)

        # Store initial velocities for logging
        initial_vx_A = cubeA.vx
        initial_vy_A = cubeA.vy
        initial_vx_B = cubeB.vx
        initial_vy_B = cubeB.vy

        # Create boundary
        boundary = Boundary(restitution=0.95, name="space", catch_side="top")
        run_entities = [cubeA, cubeB, boundary]

        # Initialize tracking arrays
        cubeA_pos, cubeA_vel, cubeA_col = [], [], []
        cubeB_pos, cubeB_vel, cubeB_col = [], [], []
        cubeC_pos, cubeC_vel, cubeC_col = [], [], []
        cubeD_pos, cubeD_vel, cubeD_col = [], [], []

        # Initialize collision trackers
        A_angle_at_collision = None
        B_angle_at_collision = None
        C_angle_at_collision = None
        D_angle_at_collision = None
        A_vmag_at_collision = None
        B_vmag_at_collision = None
        C_vmag_at_collision = None
        D_vmag_at_collision = None

        # Create control copies (physics-aligned)
        cubeC = copy.deepcopy(cubeA)
        cubeD = copy.deepcopy(cubeB)

        # Apply physics conditions to A/B only
        self.apply_physics_conditions(cubeA, cubeB, physics_conditions)

        # Run physics-violating simulation (A, B)
        for frameN in range(self.frameN):
            Engine.step(run_entities, frameN)
            cubeA_pos.append([cubeA.x, cubeA.y])
            cubeA_vel.append([cubeA.vx, cubeA.vy])
            cubeB_pos.append([cubeB.x, cubeB.y])
            cubeB_vel.append([cubeB.vx, cubeB.vy])
            cubeA_col.append(cubeA.collision_flag)
            cubeB_col.append(cubeB.collision_flag)

            # Capture post-collision data
            if cubeA.collision_flag == "circ" and A_angle_at_collision is None:
                A_angle_at_collision = math.atan2(cubeA.vy, cubeA.vx)
                B_angle_at_collision = math.atan2(cubeB.vy, cubeB.vx)
                A_vmag_at_collision = math.sqrt(cubeA.vx**2 + cubeA.vy**2)
                B_vmag_at_collision = math.sqrt(cubeB.vx**2 + cubeB.vy**2)

        # Create control boundary
        control_boundary = Boundary(
            restitution=0.95, name="control_space", catch_side="top"
        )

        # Run physics-aligned simulation (C, D)
        for frameN in range(self.frameN):
            Engine.step([cubeC, cubeD, control_boundary], frameN)
            cubeC_pos.append([cubeC.x, cubeC.y])
            cubeC_vel.append([cubeC.vx, cubeC.vy])
            cubeD_pos.append([cubeD.x, cubeD.y])
            cubeD_vel.append([cubeD.vx, cubeD.vy])
            cubeC_col.append(cubeC.collision_flag)
            cubeD_col.append(cubeD.collision_flag)

            # Capture post-collision data
            if cubeC.collision_flag == "circ" and C_angle_at_collision is None:
                C_angle_at_collision = math.atan2(cubeC.vy, cubeC.vx)
                D_angle_at_collision = math.atan2(cubeD.vy, cubeD.vx)
                C_vmag_at_collision = math.sqrt(cubeC.vx**2 + cubeC.vy**2)
                D_vmag_at_collision = math.sqrt(cubeD.vx**2 + cubeD.vy**2)

        # Check skip criteria
        should_skip, failure_reason = self.skip_criteria(
            cubeA_col,
            cubeB_col,
            run_idx,
            cubeA_pos,
            cubeB_pos,
            4,
            5,
            cubeA,
            cubeB,
            block_type,
        )
        if should_skip:
            # Store failure information for logging
            return {
                "failed": True,
                "failure_reason": failure_reason,
                "initial_velocities": {
                    "A_vx": initial_vx_A,
                    "A_vy": initial_vy_A,
                    "B_vx": initial_vx_B,
                    "B_vy": initial_vy_B,
                },
            }

        # Capture endpoint data
        A_pos_final = cubeA_pos[-1] if cubeA_pos else [np.nan, np.nan]
        B_pos_final = cubeB_pos[-1] if cubeB_pos else [np.nan, np.nan]
        C_pos_final = cubeC_pos[-1] if cubeC_pos else [np.nan, np.nan]
        D_pos_final = cubeD_pos[-1] if cubeD_pos else [np.nan, np.nan]
        A_vel_final = cubeA_vel[-1] if cubeA_vel else [np.nan, np.nan]
        B_vel_final = cubeB_vel[-1] if cubeB_vel else [np.nan, np.nan]
        C_vel_final = cubeC_vel[-1] if cubeC_vel else [np.nan, np.nan]
        D_vel_final = cubeD_vel[-1] if cubeD_vel else [np.nan, np.nan]

        # Translate coordinates to centered space
        cubeA_pos = [[pos[0] - 0.5, pos[1] - 0.5] for pos in cubeA_pos]
        cubeB_pos = [[pos[0] - 0.5, pos[1] - 0.5] for pos in cubeB_pos]
        cubeC_pos = [[pos[0] - 0.5, pos[1] - 0.5] for pos in cubeC_pos]
        cubeD_pos = [[pos[0] - 0.5, pos[1] - 0.5] for pos in cubeD_pos]

        # Create occluded trajectories
        cutoff_index = self.calculate_cutoff_index(cubeA_col, cubeB_col, occlusion_type)

        # Position reduced (occluded) arrays
        A_pos_reduced = cubeA_pos[: cutoff_index + 1]
        B_pos_reduced = cubeB_pos[: cutoff_index + 1]
        A_pos_reduced = A_pos_reduced + [[np.nan, np.nan]] * (
            self.frameN - len(A_pos_reduced)
        )
        B_pos_reduced = B_pos_reduced + [[np.nan, np.nan]] * (
            self.frameN - len(B_pos_reduced)
        )

        C_pos_reduced = cubeC_pos[: cutoff_index + 1]
        D_pos_reduced = cubeD_pos[: cutoff_index + 1]
        C_pos_reduced = C_pos_reduced + [[np.nan, np.nan]] * (
            self.frameN - len(C_pos_reduced)
        )
        D_pos_reduced = D_pos_reduced + [[np.nan, np.nan]] * (
            self.frameN - len(D_pos_reduced)
        )

        # Velocity reduced (occluded) arrays - for Agent 2.2 and 2.4
        # Velocity is also unavailable during occlusion
        A_vel_reduced = cubeA_vel[: cutoff_index + 1]
        B_vel_reduced = cubeB_vel[: cutoff_index + 1]
        A_vel_reduced = A_vel_reduced + [[np.nan, np.nan]] * (
            self.frameN - len(A_vel_reduced)
        )
        B_vel_reduced = B_vel_reduced + [[np.nan, np.nan]] * (
            self.frameN - len(B_vel_reduced)
        )

        C_vel_reduced = cubeC_vel[: cutoff_index + 1]
        D_vel_reduced = cubeD_vel[: cutoff_index + 1]
        C_vel_reduced = C_vel_reduced + [[np.nan, np.nan]] * (
            self.frameN - len(C_vel_reduced)
        )
        D_vel_reduced = D_vel_reduced + [[np.nan, np.nan]] * (
            self.frameN - len(D_vel_reduced)
        )

        # Compute trajectory metrics (velocity, velocity_change, angle, angle_change)
        A_metrics = compute_trajectory_metrics(np.array(cubeA_pos))
        B_metrics = compute_trajectory_metrics(np.array(cubeB_pos))
        C_metrics = compute_trajectory_metrics(np.array(cubeC_pos))
        D_metrics = compute_trajectory_metrics(np.array(cubeD_pos))

        # Return results dictionary
        return {
            "run_index": run_idx,
            "physics_conditions": physics_conditions,
            "block_type": block_type,
            "occlusion_type": occlusion_type,
            # Ball sizes
            "A_diameter": cubeA.diameter,
            "B_diameter": cubeB.diameter,
            # Physics-violating trajectories
            "A_pos": cubeA_pos,
            "A_vel": cubeA_vel,
            "B_pos": cubeB_pos,
            "B_vel": cubeB_vel,
            "A_col": cubeA_col,
            "B_col": cubeB_col,
            "A_pos_reduced": A_pos_reduced,
            "B_pos_reduced": B_pos_reduced,
            "A_vel_reduced": A_vel_reduced,
            "B_vel_reduced": B_vel_reduced,
            "A_angle_at_collision": A_angle_at_collision,
            "B_angle_at_collision": B_angle_at_collision,
            "A_vmag_at_collision": A_vmag_at_collision,
            "B_vmag_at_collision": B_vmag_at_collision,
            "A_pos_final": A_pos_final,
            "A_vel_final": A_vel_final,
            "B_pos_final": B_pos_final,
            "B_vel_final": B_vel_final,
            # Physics-aligned trajectories
            "C_pos": cubeC_pos,
            "C_vel": cubeC_vel,
            "C_col": cubeC_col,
            "D_pos": cubeD_pos,
            "D_vel": cubeD_vel,
            "D_col": cubeD_col,
            "C_pos_reduced": C_pos_reduced,
            "D_pos_reduced": D_pos_reduced,
            "C_vel_reduced": C_vel_reduced,
            "D_vel_reduced": D_vel_reduced,
            "C_angle_at_collision": C_angle_at_collision,
            "D_angle_at_collision": D_angle_at_collision,
            "C_vmag_at_collision": C_vmag_at_collision,
            "D_vmag_at_collision": D_vmag_at_collision,
            "C_pos_final": C_pos_final,
            "C_vel_final": C_vel_final,
            "D_pos_final": D_pos_final,
            "D_vel_final": D_vel_final,
            "cutoff_index": cutoff_index,
            # Trajectory metrics (velocity, velocity_change, angle, angle_change)
            "A_velocity": A_metrics["velocity"].tolist(),
            "A_velocity_change": A_metrics["velocity_change"].tolist(),
            "A_angle": A_metrics["angle"].tolist(),
            "A_angle_change": A_metrics["angle_change"].tolist(),
            "B_velocity": B_metrics["velocity"].tolist(),
            "B_velocity_change": B_metrics["velocity_change"].tolist(),
            "B_angle": B_metrics["angle"].tolist(),
            "B_angle_change": B_metrics["angle_change"].tolist(),
            "C_velocity": C_metrics["velocity"].tolist(),
            "C_velocity_change": C_metrics["velocity_change"].tolist(),
            "C_angle": C_metrics["angle"].tolist(),
            "C_angle_change": C_metrics["angle_change"].tolist(),
            "D_velocity": D_metrics["velocity"].tolist(),
            "D_velocity_change": D_metrics["velocity_change"].tolist(),
            "D_angle": D_metrics["angle"].tolist(),
            "D_angle_change": D_metrics["angle_change"].tolist(),
        }

    def run_experiments(self, progress_callback=None) -> list[dict]:
        """
        Run all experiments defined in the design.

        Args:
            progress_callback: Optional callback function(current, total)

        Returns:
            List of result dictionaries
        """
        self.results = []

        for run_idx in range(self.num_runs):
            # Get conditions for this trial
            if self.df_design is not None:
                setup = self.df_design.iloc[run_idx]
                physics_conditions = {
                    "overlap": setup.get("overlap", 1.0),
                    "egress": setup.get("egress", 0.0),
                    "temporal": setup.get("temporal", 0),
                    "mass": setup.get("mass", 1.0),
                    "size": setup.get("size", 1.0),
                }
                block_type = setup.get("block_type", "michotte")
                occlusion_type = setup.get("occlusion_type", "standard")
            else:
                physics_conditions = self.physics_conditions
                block_type = self.block_type
                occlusion_type = "standard"

            # Run trial with retries
            retry_count = 0
            result = None
            last_failure_info = None  # Track last failure for logging

            while retry_count < self.max_retries:
                result = self.run_single_trial(
                    run_idx, physics_conditions, block_type, occlusion_type
                )

                # Check if trial failed
                if result is None or (
                    isinstance(result, dict) and result.get("failed", False)
                ):
                    last_failure_info = result if isinstance(result, dict) else None
                    retry_count += 1
                    result = None  # Reset for retry
                    if self.verbose and retry_count < self.max_retries:
                        print(f"  Retry {retry_count}/{self.max_retries}")
                else:
                    # Trial succeeded
                    break

            if result is not None:
                self.results.append(result)
            else:
                # Track failed trial with detailed information
                if self.save_failed_trials_log:
                    failed_trial_info = {
                        "run_index": run_idx,
                        "block_type": block_type,
                        "occlusion_type": occlusion_type,
                        "physics_conditions": physics_conditions,
                        "retry_count": retry_count,
                    }

                    # Add failure reason and initial velocities from last attempt
                    if last_failure_info is not None:
                        failed_trial_info["failure_reason"] = last_failure_info.get(
                            "failure_reason", "unknown"
                        )
                        failed_trial_info["initial_velocities"] = last_failure_info.get(
                            "initial_velocities", {}
                        )

                    self.failed_trials.append(failed_trial_info)
                if self.verbose:
                    print(f"  Trial {run_idx} failed after {self.max_retries} attempts")

            # Progress callback
            if progress_callback:
                progress_callback(run_idx + 1, self.num_runs)

        return self.results

    def save_results(self, output_dir: str = "data"):
        """
        Save experiment results to files.

        Args:
            output_dir: Directory to save results
        """
        from pathlib import Path

        output_path = Path(output_dir)
        output_path.mkdir(exist_ok=True)

        # Save batch data as .npy
        np.save(output_path / "batch_data.npy", self.results)

        # Save reduced paths as CSV
        reduced_data = {}
        for run in self.results:
            run_idx = run["run_index"]
            objA_reduced = run["A_pos_reduced"]
            objB_reduced = run["B_pos_reduced"]
            reduced_data[f"path{run_idx}_objA_x"] = [pos[0] for pos in objA_reduced]
            reduced_data[f"path{run_idx}_objA_y"] = [pos[1] for pos in objA_reduced]
            reduced_data[f"path{run_idx}_objB_x"] = [pos[0] for pos in objB_reduced]
            reduced_data[f"path{run_idx}_objB_y"] = [pos[1] for pos in objB_reduced]

        df_reduced = pd.DataFrame(reduced_data)
        df_reduced.to_csv(output_path / "reduced_paths.csv", index=False)

        # Save full paths as CSV (PV = physics-violating) and aligned CSV (PA = physics-aligned)
        # Both writers share `run_idx` so PV and PA cannot drift index — path{n} refers to the
        # same trial in both files. PA columns are named objA/objB (not objC/objD) so the JS
        # `loadFullPaths` loader is reusable verbatim across both CSVs.
        full_data = {}
        aligned_data = {}
        for run in self.results:
            run_idx = run["run_index"]
            objA_full = run["A_pos"]
            objB_full = run["B_pos"]
            objC_full = run["C_pos"]  # PA-aligned cubeA-equivalent (already centered)
            objD_full = run["D_pos"]  # PA-aligned cubeB-equivalent (already centered)
            full_data[f"path{run_idx}_objA_x"] = [pos[0] for pos in objA_full]
            full_data[f"path{run_idx}_objA_y"] = [pos[1] for pos in objA_full]
            full_data[f"path{run_idx}_objB_x"] = [pos[0] for pos in objB_full]
            full_data[f"path{run_idx}_objB_y"] = [pos[1] for pos in objB_full]
            aligned_data[f"path{run_idx}_objA_x"] = [pos[0] for pos in objC_full]
            aligned_data[f"path{run_idx}_objA_y"] = [pos[1] for pos in objC_full]
            aligned_data[f"path{run_idx}_objB_x"] = [pos[0] for pos in objD_full]
            aligned_data[f"path{run_idx}_objB_y"] = [pos[1] for pos in objD_full]

        df_full = pd.DataFrame(dict([(k, pd.Series(v)) for k, v in full_data.items()]))
        df_full.to_csv(output_path / "full_paths.csv", index=False)

        df_aligned = pd.DataFrame(
            dict([(k, pd.Series(v)) for k, v in aligned_data.items()])
        )
        df_aligned.to_csv(output_path / "full_paths_aligned.csv", index=False)

        # Save failed trials log if enabled and there are failures
        if self.save_failed_trials_log and len(self.failed_trials) > 0:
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

            failed_trials_native = convert_to_native(self.failed_trials)
            failed_log_path = output_path / "failed_trials_log.json"
            with open(failed_log_path, "w") as f:
                json.dump(failed_trials_native, f, indent=2)
            if self.verbose:
                print(
                    f"\nWarning: {len(self.failed_trials)} trials failed after max retries"
                )
                print(f"  Failed trials logged to: {failed_log_path}")

        if self.verbose:
            print(f"Results saved to {output_path}/")
            print(f"  - batch_data.npy ({len(self.results)} trials)")
            print("  - reduced_paths.csv")
            print("  - full_paths.csv")
            print("  - full_paths_aligned.csv")
