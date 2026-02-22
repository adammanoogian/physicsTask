"""
PhysicsTask - Modular Physics Simulation Package

A flexible package for running physics-based collision experiments with
configurable conditions and visualization.

Quick start:
    from physicsTask.experiment.runner import ExperimentRunner
    from physicsTask.experiment.conditions import ExperimentDesign

See README.md for full documentation.
"""

from __future__ import annotations

__version__ = "1.0.0"

# Core imports (always available)
from physicsTask.experiment.conditions import ConditionSet, ExperimentDesign
from physicsTask.experiment.runner import ExperimentRunner

__all__ = [
    "ExperimentRunner",
    "ExperimentDesign",
    "ConditionSet",
]

# Optional: visualization requires pygame
try:
    from physicsTask.visualization.display import SimulationDisplay  # noqa: F401

    __all__.append("SimulationDisplay")
except ImportError:
    pass
