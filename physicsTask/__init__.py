"""
PhysicsTask - Modular Physics Simulation Package

A flexible package for running physics-based collision experiments with
configurable conditions and visualization.

Quick start:
    from physicsTask.experiment.runner import ExperimentRunner
    from physicsTask.experiment.conditions import ExperimentDesign

See README.md for full documentation.
"""

__version__ = '1.0.0'

# Core imports (always available)
from physicsTask.experiment.runner import ExperimentRunner
from physicsTask.experiment.conditions import ExperimentDesign, ConditionSet

__all__ = [
    'ExperimentRunner',
    'ExperimentDesign',
    'ConditionSet',
]

# Optional: visualization requires pygame
try:
    from physicsTask.visualization.display import SimulationDisplay
    __all__.append('SimulationDisplay')
except ImportError:
    pass
