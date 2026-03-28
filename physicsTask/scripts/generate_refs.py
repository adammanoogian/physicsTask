#!/usr/bin/env python3
"""
generate_refs.py

CLI script that runs 13 physics scenarios through the Python engine and writes
ground-truth reference trajectories to tests/fixtures/reference_trajectories.json.

Usage:
    physicstask-generate-refs
"""

from __future__ import annotations

import json
import math
import pathlib
from datetime import date

from physicsTask.core.engine import (
    DYNAMIC,
    KINEMATIC,
    Boundary,
    Engine,
    PhysicsEntity,
)


# ---------------------------------------------------------------------------
# Scenario definitions
# ---------------------------------------------------------------------------

def make_baseline_entities():
    """Standard michotte baseline: A travels toward B, B has catch top."""
    cubeA = PhysicsEntity(
        name="cubeA",
        startX=0.5, startY=0.1, startVx=0.0, startVy=0.01,
        types=KINEMATIC, diameter=0.125,
    )
    cubeB = PhysicsEntity(
        name="cubeB",
        startX=0.5, startY=0.5, startVx=0.0, startVy=0.0,
        types=KINEMATIC, diameter=0.125,
    )
    boundary = Boundary(restitution=0.95, catch_side="top")
    return [cubeA, cubeB, boundary]


def build_scenarios() -> dict:
    """Return a dict of scenario_key -> (entities_list, frames, description)."""
    scenarios = {}

    # --- michotte_baseline ---
    def s_michotte_baseline():
        return make_baseline_entities()

    scenarios["michotte_baseline"] = {
        "entities_fn": s_michotte_baseline,
        "frames": 120,
        "description": "Baseline Michotte launching: A moves toward B, B caught at top",
        "initial_cfg": {
            "cubeA": dict(name="cubeA", startX=0.5, startY=0.1, startVx=0.0, startVy=0.01,
                          types=KINEMATIC, diameter=0.125, overlap=1.0, egress=0.0, temporal=0,
                          restitution=0.75, density=1.74, drag=2.0),
            "cubeB": dict(name="cubeB", startX=0.5, startY=0.5, startVx=0.0, startVy=0.0,
                          types=KINEMATIC, diameter=0.125, overlap=1.0, egress=0.0, temporal=0,
                          restitution=0.75, density=1.74, drag=2.0),
            "boundary": dict(restitution=0.95, catch_side="top"),
        },
    }

    # --- michotte_egress_30 ---
    def s_michotte_egress_30():
        cubeA = PhysicsEntity(name="cubeA", startX=0.5, startY=0.1, startVx=0.0, startVy=0.01,
                              types=KINEMATIC, diameter=0.125)
        cubeB = PhysicsEntity(name="cubeB", startX=0.5, startY=0.5, startVx=0.0, startVy=0.0,
                              types=KINEMATIC, diameter=0.125, egress=30)
        boundary = Boundary(restitution=0.95, catch_side="top")
        return [cubeA, cubeB, boundary]

    scenarios["michotte_egress_30"] = {
        "entities_fn": s_michotte_egress_30,
        "frames": 120,
        "description": "Egress +30 degrees on cubeB",
        "initial_cfg": {
            "cubeA": dict(name="cubeA", startX=0.5, startY=0.1, startVx=0.0, startVy=0.01,
                          types=KINEMATIC, diameter=0.125, overlap=1.0, egress=0.0, temporal=0,
                          restitution=0.75, density=1.74, drag=2.0),
            "cubeB": dict(name="cubeB", startX=0.5, startY=0.5, startVx=0.0, startVy=0.0,
                          types=KINEMATIC, diameter=0.125, overlap=1.0, egress=30.0, temporal=0,
                          restitution=0.75, density=1.74, drag=2.0),
            "boundary": dict(restitution=0.95, catch_side="top"),
        },
    }

    # --- michotte_egress_neg30 ---
    def s_michotte_egress_neg30():
        cubeA = PhysicsEntity(name="cubeA", startX=0.5, startY=0.1, startVx=0.0, startVy=0.01,
                              types=KINEMATIC, diameter=0.125)
        cubeB = PhysicsEntity(name="cubeB", startX=0.5, startY=0.5, startVx=0.0, startVy=0.0,
                              types=KINEMATIC, diameter=0.125, egress=-30)
        boundary = Boundary(restitution=0.95, catch_side="top")
        return [cubeA, cubeB, boundary]

    scenarios["michotte_egress_neg30"] = {
        "entities_fn": s_michotte_egress_neg30,
        "frames": 120,
        "description": "Egress -30 degrees on cubeB",
        "initial_cfg": {
            "cubeA": dict(name="cubeA", startX=0.5, startY=0.1, startVx=0.0, startVy=0.01,
                          types=KINEMATIC, diameter=0.125, overlap=1.0, egress=0.0, temporal=0,
                          restitution=0.75, density=1.74, drag=2.0),
            "cubeB": dict(name="cubeB", startX=0.5, startY=0.5, startVx=0.0, startVy=0.0,
                          types=KINEMATIC, diameter=0.125, overlap=1.0, egress=-30.0, temporal=0,
                          restitution=0.75, density=1.74, drag=2.0),
            "boundary": dict(restitution=0.95, catch_side="top"),
        },
    }

    # --- michotte_egress_a_30 ---
    def s_michotte_egress_a_30():
        cubeA = PhysicsEntity(name="cubeA", startX=0.5, startY=0.1, startVx=0.0, startVy=0.01,
                              types=KINEMATIC, diameter=0.125, egress=30)
        cubeB = PhysicsEntity(name="cubeB", startX=0.5, startY=0.5, startVx=0.0, startVy=0.0,
                              types=KINEMATIC, diameter=0.125)
        boundary = Boundary(restitution=0.95, catch_side="top")
        return [cubeA, cubeB, boundary]

    scenarios["michotte_egress_a_30"] = {
        "entities_fn": s_michotte_egress_a_30,
        "frames": 120,
        "description": "Egress +30 degrees on cubeA (the player/launcher)",
        "initial_cfg": {
            "cubeA": dict(name="cubeA", startX=0.5, startY=0.1, startVx=0.0, startVy=0.01,
                          types=KINEMATIC, diameter=0.125, overlap=1.0, egress=30.0, temporal=0,
                          restitution=0.75, density=1.74, drag=2.0),
            "cubeB": dict(name="cubeB", startX=0.5, startY=0.5, startVx=0.0, startVy=0.0,
                          types=KINEMATIC, diameter=0.125, overlap=1.0, egress=0.0, temporal=0,
                          restitution=0.75, density=1.74, drag=2.0),
            "boundary": dict(restitution=0.95, catch_side="top"),
        },
    }

    # --- overlap_tight ---
    def s_overlap_tight():
        cubeA = PhysicsEntity(name="cubeA", startX=0.5, startY=0.1, startVx=0.0, startVy=0.01,
                              types=KINEMATIC, diameter=0.125, overlap=0.5)
        cubeB = PhysicsEntity(name="cubeB", startX=0.5, startY=0.5, startVx=0.0, startVy=0.0,
                              types=KINEMATIC, diameter=0.125)
        boundary = Boundary(restitution=0.95, catch_side="top")
        return [cubeA, cubeB, boundary]

    scenarios["overlap_tight"] = {
        "entities_fn": s_overlap_tight,
        "frames": 120,
        "description": "Tight collision radius (overlap=0.5 on cubeA)",
        "initial_cfg": {
            "cubeA": dict(name="cubeA", startX=0.5, startY=0.1, startVx=0.0, startVy=0.01,
                          types=KINEMATIC, diameter=0.125, overlap=0.5, egress=0.0, temporal=0,
                          restitution=0.75, density=1.74, drag=2.0),
            "cubeB": dict(name="cubeB", startX=0.5, startY=0.5, startVx=0.0, startVy=0.0,
                          types=KINEMATIC, diameter=0.125, overlap=1.0, egress=0.0, temporal=0,
                          restitution=0.75, density=1.74, drag=2.0),
            "boundary": dict(restitution=0.95, catch_side="top"),
        },
    }

    # --- overlap_loose ---
    def s_overlap_loose():
        cubeA = PhysicsEntity(name="cubeA", startX=0.5, startY=0.1, startVx=0.0, startVy=0.01,
                              types=KINEMATIC, diameter=0.125, overlap=1.5)
        cubeB = PhysicsEntity(name="cubeB", startX=0.5, startY=0.5, startVx=0.0, startVy=0.0,
                              types=KINEMATIC, diameter=0.125)
        boundary = Boundary(restitution=0.95, catch_side="top")
        return [cubeA, cubeB, boundary]

    scenarios["overlap_loose"] = {
        "entities_fn": s_overlap_loose,
        "frames": 120,
        "description": "Early collision radius (overlap=1.5 on cubeA)",
        "initial_cfg": {
            "cubeA": dict(name="cubeA", startX=0.5, startY=0.1, startVx=0.0, startVy=0.01,
                          types=KINEMATIC, diameter=0.125, overlap=1.5, egress=0.0, temporal=0,
                          restitution=0.75, density=1.74, drag=2.0),
            "cubeB": dict(name="cubeB", startX=0.5, startY=0.5, startVx=0.0, startVy=0.0,
                          types=KINEMATIC, diameter=0.125, overlap=1.0, egress=0.0, temporal=0,
                          restitution=0.75, density=1.74, drag=2.0),
            "boundary": dict(restitution=0.95, catch_side="top"),
        },
    }

    # --- temporal_5 ---
    # A starts close to B (y=0.42) so A reaches B quickly. B has temporal=5.
    # Entity order: [A, B, boundary]
    def s_temporal_5():
        cubeA = PhysicsEntity(name="cubeA", startX=0.5, startY=0.42, startVx=0.0, startVy=0.01,
                              types=KINEMATIC, diameter=0.125)
        cubeB = PhysicsEntity(name="cubeB", startX=0.5, startY=0.5, startVx=0.0, startVy=0.0,
                              types=KINEMATIC, diameter=0.125, temporal=5)
        boundary = Boundary(restitution=0.95, catch_side="top")
        return [cubeA, cubeB, boundary]

    scenarios["temporal_5"] = {
        "entities_fn": s_temporal_5,
        "frames": 120,
        "description": "Temporal freeze: B has 5-frame delay. A starts close to trigger quickly.",
        "initial_cfg": {
            "cubeA": dict(name="cubeA", startX=0.5, startY=0.42, startVx=0.0, startVy=0.01,
                          types=KINEMATIC, diameter=0.125, overlap=1.0, egress=0.0, temporal=0,
                          restitution=0.75, density=1.74, drag=2.0),
            "cubeB": dict(name="cubeB", startX=0.5, startY=0.5, startVx=0.0, startVy=0.0,
                          types=KINEMATIC, diameter=0.125, overlap=1.0, egress=0.0, temporal=5,
                          restitution=0.75, density=1.74, drag=2.0),
            "boundary": dict(restitution=0.95, catch_side="top"),
        },
    }

    # --- mass_heavy_a ---
    # cubeA: density=1.74, diameter=0.177 => mass = 1.74 * 0.177**2 ≈ 0.0545
    # cubeB: default diameter=0.125 => mass = 1.74 * 0.125**2 ≈ 0.0272
    def s_mass_heavy_a():
        cubeA = PhysicsEntity(name="cubeA", startX=0.5, startY=0.1, startVx=0.0, startVy=0.01,
                              types=KINEMATIC, diameter=0.177, density=1.74)
        cubeB = PhysicsEntity(name="cubeB", startX=0.5, startY=0.5, startVx=0.0, startVy=0.0,
                              types=KINEMATIC, diameter=0.125)
        boundary = Boundary(restitution=0.95, catch_side="top")
        return [cubeA, cubeB, boundary]

    scenarios["mass_heavy_a"] = {
        "entities_fn": s_mass_heavy_a,
        "frames": 120,
        "description": "Unequal mass: heavier A (diameter=0.177, mass~0.0545)",
        "initial_cfg": {
            "cubeA": dict(name="cubeA", startX=0.5, startY=0.1, startVx=0.0, startVy=0.01,
                          types=KINEMATIC, diameter=0.177, overlap=1.0, egress=0.0, temporal=0,
                          restitution=0.75, density=1.74, drag=2.0),
            "cubeB": dict(name="cubeB", startX=0.5, startY=0.5, startVx=0.0, startVy=0.0,
                          types=KINEMATIC, diameter=0.125, overlap=1.0, egress=0.0, temporal=0,
                          restitution=0.75, density=1.74, drag=2.0),
            "boundary": dict(restitution=0.95, catch_side="top"),
        },
    }

    # --- mass_light_a ---
    # cubeA: diameter=0.088 => mass = 1.74 * 0.088**2 ≈ 0.01347
    def s_mass_light_a():
        cubeA = PhysicsEntity(name="cubeA", startX=0.5, startY=0.1, startVx=0.0, startVy=0.01,
                              types=KINEMATIC, diameter=0.088, density=1.74)
        cubeB = PhysicsEntity(name="cubeB", startX=0.5, startY=0.5, startVx=0.0, startVy=0.0,
                              types=KINEMATIC, diameter=0.125)
        boundary = Boundary(restitution=0.95, catch_side="top")
        return [cubeA, cubeB, boundary]

    scenarios["mass_light_a"] = {
        "entities_fn": s_mass_light_a,
        "frames": 120,
        "description": "Unequal mass: lighter A (diameter=0.088, mass~0.01347)",
        "initial_cfg": {
            "cubeA": dict(name="cubeA", startX=0.5, startY=0.1, startVx=0.0, startVy=0.01,
                          types=KINEMATIC, diameter=0.088, overlap=1.0, egress=0.0, temporal=0,
                          restitution=0.75, density=1.74, drag=2.0),
            "cubeB": dict(name="cubeB", startX=0.5, startY=0.5, startVx=0.0, startVy=0.0,
                          types=KINEMATIC, diameter=0.125, overlap=1.0, egress=0.0, temporal=0,
                          restitution=0.75, density=1.74, drag=2.0),
            "boundary": dict(restitution=0.95, catch_side="top"),
        },
    }

    # --- wall_bounce_right ---
    # A moves right, bounces off right wall. B is a static reference (won't collide with A here).
    def s_wall_bounce_right():
        cubeA = PhysicsEntity(name="cubeA", startX=0.95, startY=0.5, startVx=0.02, startVy=0.0,
                              types=KINEMATIC, diameter=0.125)
        cubeB = PhysicsEntity(name="cubeB", startX=0.2, startY=0.2, startVx=0.0, startVy=0.0,
                              types=KINEMATIC, diameter=0.125)
        boundary = Boundary(restitution=0.75, catch_side=None)
        return [cubeA, cubeB, boundary]

    scenarios["wall_bounce_right"] = {
        "entities_fn": s_wall_bounce_right,
        "frames": 120,
        "description": "OnBounce.side: A near right wall, bounces horizontally",
        "initial_cfg": {
            "cubeA": dict(name="cubeA", startX=0.95, startY=0.5, startVx=0.02, startVy=0.0,
                          types=KINEMATIC, diameter=0.125, overlap=1.0, egress=0.0, temporal=0,
                          restitution=0.75, density=1.74, drag=2.0),
            "cubeB": dict(name="cubeB", startX=0.2, startY=0.2, startVx=0.0, startVy=0.0,
                          types=KINEMATIC, diameter=0.125, overlap=1.0, egress=0.0, temporal=0,
                          restitution=0.75, density=1.74, drag=2.0),
            "boundary": dict(restitution=0.75, catch_side=None),
        },
    }

    # --- wall_bounce_top ---
    # A moves up, bounces off top wall.
    def s_wall_bounce_top():
        cubeA = PhysicsEntity(name="cubeA", startX=0.5, startY=0.95, startVx=0.0, startVy=0.02,
                              types=KINEMATIC, diameter=0.125)
        cubeB = PhysicsEntity(name="cubeB", startX=0.2, startY=0.2, startVx=0.0, startVy=0.0,
                              types=KINEMATIC, diameter=0.125)
        boundary = Boundary(restitution=0.75, catch_side=None)
        return [cubeA, cubeB, boundary]

    scenarios["wall_bounce_top"] = {
        "entities_fn": s_wall_bounce_top,
        "frames": 120,
        "description": "OnBounce.vert: A near top wall, bounces vertically",
        "initial_cfg": {
            "cubeA": dict(name="cubeA", startX=0.5, startY=0.95, startVx=0.0, startVy=0.02,
                          types=KINEMATIC, diameter=0.125, overlap=1.0, egress=0.0, temporal=0,
                          restitution=0.75, density=1.74, drag=2.0),
            "cubeB": dict(name="cubeB", startX=0.2, startY=0.2, startVx=0.0, startVy=0.0,
                          types=KINEMATIC, diameter=0.125, overlap=1.0, egress=0.0, temporal=0,
                          restitution=0.75, density=1.74, drag=2.0),
            "boundary": dict(restitution=0.75, catch_side=None),
        },
    }

    # --- dynamic_gravity ---
    # A is DYNAMIC (affected by gravity/drag), B is static reference.
    def s_dynamic_gravity():
        cubeA = PhysicsEntity(name="cubeA", startX=0.5, startY=0.8, startVx=0.005, startVy=0.0,
                              types=DYNAMIC, diameter=0.125)
        cubeB = PhysicsEntity(name="cubeB", startX=0.2, startY=0.2, startVx=0.0, startVy=0.0,
                              types=KINEMATIC, diameter=0.125)
        boundary = Boundary(restitution=0.75, catch_side=None)
        return [cubeA, cubeB, boundary]

    scenarios["dynamic_gravity"] = {
        "entities_fn": s_dynamic_gravity,
        "frames": 120,
        "description": "DYNAMIC: gravity, terminal velocity, drag applied to A",
        "initial_cfg": {
            "cubeA": dict(name="cubeA", startX=0.5, startY=0.8, startVx=0.005, startVy=0.0,
                          types=DYNAMIC, diameter=0.125, overlap=1.0, egress=0.0, temporal=0,
                          restitution=0.75, density=1.74, drag=2.0),
            "cubeB": dict(name="cubeB", startX=0.2, startY=0.2, startVx=0.0, startVy=0.0,
                          types=KINEMATIC, diameter=0.125, overlap=1.0, egress=0.0, temporal=0,
                          restitution=0.75, density=1.74, drag=2.0),
            "boundary": dict(restitution=0.75, catch_side=None),
        },
    }

    # --- combined_egress_mass ---
    # cubeA: diameter=0.177 (heavy). cubeB: egress=30. Otherwise baseline.
    def s_combined_egress_mass():
        cubeA = PhysicsEntity(name="cubeA", startX=0.5, startY=0.1, startVx=0.0, startVy=0.01,
                              types=KINEMATIC, diameter=0.177, density=1.74)
        cubeB = PhysicsEntity(name="cubeB", startX=0.5, startY=0.5, startVx=0.0, startVy=0.0,
                              types=KINEMATIC, diameter=0.125, egress=30)
        boundary = Boundary(restitution=0.95, catch_side="top")
        return [cubeA, cubeB, boundary]

    scenarios["combined_egress_mass"] = {
        "entities_fn": s_combined_egress_mass,
        "frames": 120,
        "description": "Combined: heavy A (diameter=0.177) + egress=30 on B",
        "initial_cfg": {
            "cubeA": dict(name="cubeA", startX=0.5, startY=0.1, startVx=0.0, startVy=0.01,
                          types=KINEMATIC, diameter=0.177, overlap=1.0, egress=0.0, temporal=0,
                          restitution=0.75, density=1.74, drag=2.0),
            "cubeB": dict(name="cubeB", startX=0.5, startY=0.5, startVx=0.0, startVy=0.0,
                          types=KINEMATIC, diameter=0.125, overlap=1.0, egress=30.0, temporal=0,
                          restitution=0.75, density=1.74, drag=2.0),
            "boundary": dict(restitution=0.95, catch_side="top"),
        },
    }

    return scenarios


# ---------------------------------------------------------------------------
# Trajectory runner
# ---------------------------------------------------------------------------

def run_scenario(entities, num_frames: int) -> list[dict]:
    """Run engine for num_frames, recording state after each step."""
    trajectory = []
    for frame_idx in range(num_frames):
        Engine.step(entities, 0)
        # Collect state of entities with name (cubeA, cubeB only — not boundary)
        frame_data = {"frame": frame_idx, "entities": {}}
        for ent in entities:
            if hasattr(ent, "vx"):  # PhysicsEntity has vx; Boundary does not
                frame_data["entities"][ent.name] = {
                    "x": ent.x,
                    "y": ent.y,
                    "vx": ent.vx,
                    "vy": ent.vy,
                    "collision_flag": ent.collision_flag,
                }
        trajectory.append(frame_data)
    return trajectory


# ---------------------------------------------------------------------------
# Main entry point
# ---------------------------------------------------------------------------

def main():
    """Generate reference trajectories and write to tests/fixtures/reference_trajectories.json."""
    repo_root = pathlib.Path(__file__).resolve().parent.parent.parent
    output_path = repo_root / "tests" / "fixtures" / "reference_trajectories.json"
    output_path.parent.mkdir(parents=True, exist_ok=True)

    scenarios = build_scenarios()

    output = {
        "generated": str(date.today()),
        "engine_version": "1.0.0",
        "tolerance": 0.001,
        "scenarios": {},
    }

    for key, cfg in scenarios.items():
        print(f"Running scenario: {key} ({cfg['frames']} frames)...")
        entities = cfg["entities_fn"]()
        trajectory = run_scenario(entities, cfg["frames"])
        output["scenarios"][key] = {
            "description": cfg["description"],
            "initial": cfg["initial_cfg"],
            "frames": cfg["frames"],
            "trajectory": trajectory,
        }

    with open(output_path, "w", encoding="utf-8") as f:
        json.dump(output, f, indent=2)

    print(f"\nWrote {len(scenarios)} scenarios to {output_path}")


if __name__ == "__main__":
    main()
