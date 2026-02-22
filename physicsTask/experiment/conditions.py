"""
Flexible condition configuration system for experiments.
Supports both programmatic generation and Excel import.
"""

from __future__ import annotations

import itertools
import json
import random
from typing import Any

import numpy as np
import pandas as pd

try:
    import yaml

    HAS_YAML = True
except ImportError:
    HAS_YAML = False


# Standard condition values used in experiments
STANDARD_CONDITIONS = {
    "overlap": [0.5, 0.75, 0.9, 0.95, 1.0, 1.05, 1.1, 1.25],
    "egress": [-45.0, -15.0, -7.5, 0.0, 7.5, 15.0, 45.0],  # degrees
    "temporal": [0, 1, 2, 3, 4, 5, 6],  # frames
    "mass": [0.71, 1.0, 1.4],  # ratio
    "size": [1.0, 1.4],  # ratio
}

# Block types
BLOCK_TYPES = ["michotte", "control", "practice"]


class ConditionSet:
    """Define and manipulate a set of experimental conditions."""

    def __init__(
        self,
        name: str,
        values: list[Any],
        n_levels: int | None = None,
        range_min: float | None = None,
        range_max: float | None = None,
    ):
        """
        Initialize a condition set.

        Args:
            name: Name of the condition (e.g., 'egress')
            values: List of values OR None if using range
            n_levels: Number of levels to generate from range
            range_min: Minimum value for range generation
            range_max: Maximum value for range generation
        """
        self.name = name

        if values is not None:
            self.values = values
        elif n_levels and range_min is not None and range_max is not None:
            # Generate evenly spaced values
            self.values = list(np.linspace(range_min, range_max, n_levels))
        else:
            raise ValueError(
                "Must provide either values or (n_levels, range_min, range_max)"
            )

    def sample(self, n: int, replace: bool = True) -> list[Any]:
        """Sample n values from this condition."""
        if replace or n <= len(self.values):
            return random.choices(self.values, k=n)
        else:
            return random.sample(self.values, k=n)

    def to_dict(self) -> dict:
        """Convert to dictionary representation."""
        return {"name": self.name, "values": self.values}


class ExperimentDesign:
    """Generate and manage experiment designs with flexible conditions."""

    def __init__(self, conditions: dict[str, list | ConditionSet] = None):
        """
        Initialize experiment design.

        Args:
            conditions: Dictionary of condition_name: values or ConditionSet objects
        """
        self.conditions = {}
        if conditions:
            for name, values in conditions.items():
                if isinstance(values, ConditionSet):
                    self.conditions[name] = values
                else:
                    self.conditions[name] = ConditionSet(name, values)

        self.trials = pd.DataFrame()

    @classmethod
    def from_config(cls, config_path: str):
        """
        Load design from YAML or JSON config file.

        Example YAML:
        ```
        conditions:
          egress:
            n_levels: 3
            range_min: -15
            range_max: 15
          mass:
            values: [0.5, 1.0, 2.0]
          overlap:
            values: [0.9, 1.0, 1.1]
        design_type: full_factorial
        n_trials: 100  # For random sampling
        ```
        """
        with open(config_path) as f:
            if config_path.endswith(".yaml") or config_path.endswith(".yml"):
                if not HAS_YAML:
                    raise ImportError(
                        "PyYAML is required for YAML config files. Install with: pip install pyyaml"
                    )
                config = yaml.safe_load(f)
            else:
                config = json.load(f)

        # Parse conditions
        conditions = {}
        for name, spec in config["conditions"].items():
            if "values" in spec:
                conditions[name] = ConditionSet(name, spec["values"])
            elif "n_levels" in spec:
                conditions[name] = ConditionSet(
                    name,
                    None,
                    n_levels=spec["n_levels"],
                    range_min=spec["range_min"],
                    range_max=spec["range_max"],
                )

        design = cls(conditions)

        # Generate trials based on design type
        design_type = config.get("design_type", "full_factorial")
        if design_type == "full_factorial":
            design.generate_full_factorial()
        elif design_type == "random":
            n_trials = config.get("n_trials", 100)
            design.generate_random(n_trials)
        elif design_type == "latin_square":
            design.generate_latin_square()

        return design

    @classmethod
    def from_excel(cls, excel_path: str):
        """Load design from existing Excel file (backward compatibility)."""
        df = pd.read_excel(excel_path)
        design = cls()
        design.trials = df
        return design

    def add_condition(
        self,
        name: str,
        values: list | ConditionSet,
        n_levels: int | None = None,
        range_min: float | None = None,
        range_max: float | None = None,
    ):
        """Add a condition to the design."""
        if isinstance(values, ConditionSet):
            self.conditions[name] = values
        elif values is not None:
            self.conditions[name] = ConditionSet(name, values)
        else:
            self.conditions[name] = ConditionSet(
                name, None, n_levels, range_min, range_max
            )

    def generate_full_factorial(self, block_type: str = "michotte"):
        """Generate full factorial design (all combinations)."""
        if not self.conditions:
            raise ValueError("No conditions defined")

        # Get all value lists
        condition_names = list(self.conditions.keys())
        condition_values = [self.conditions[name].values for name in condition_names]

        # Generate all combinations
        combinations = list(itertools.product(*condition_values))

        # Create DataFrame
        data = []
        for combo in combinations:
            trial = {"block_type": block_type}
            for name, value in zip(condition_names, combo):
                trial[name] = value
            data.append(trial)

        self.trials = pd.DataFrame(data)
        return self.trials

    def generate_random(self, n_trials: int, block_type: str = "michotte"):
        """Generate random sampling of conditions."""
        if not self.conditions:
            raise ValueError("No conditions defined")

        data = []
        for _ in range(n_trials):
            trial = {"block_type": block_type}
            for name, condition in self.conditions.items():
                trial[name] = random.choice(condition.values)
            data.append(trial)

        self.trials = pd.DataFrame(data)
        return self.trials

    def generate_latin_square(self, primary_condition: str = None):
        """
        Generate Latin square design for counterbalancing.
        Best for 2-3 conditions with same number of levels.
        """
        if not primary_condition:
            primary_condition = list(self.conditions.keys())[0]

        n_levels = len(self.conditions[primary_condition].values)

        # Create Latin square
        latin_square = []
        for i in range(n_levels):
            row = [(j + i) % n_levels for j in range(n_levels)]
            latin_square.append(row)

        # Map to actual condition values
        data = []
        for row_idx, row in enumerate(latin_square):
            for col_idx, val_idx in enumerate(row):
                trial = {}
                # Assign primary condition
                trial[primary_condition] = self.conditions[primary_condition].values[
                    val_idx
                ]

                # Assign other conditions cyclically
                for name, condition in self.conditions.items():
                    if name != primary_condition:
                        idx = (row_idx + col_idx) % len(condition.values)
                        trial[name] = condition.values[idx]

                data.append(trial)

        self.trials = pd.DataFrame(data)
        return self.trials

    def generate_mixed_design(self, config: dict):
        """
        Generate mixed design with different strategies per condition.

        Example config:
        {
            'egress': {'n_levels': 3, 'sampling': 'uniform'},
            'mass': {'n_levels': 2, 'sampling': 'extremes'},
            'overlap': {'n_levels': 5, 'sampling': 'random'}
        }
        """
        data = []
        n_trials = config.get("n_trials", 100)

        for trial_idx in range(n_trials):
            trial = {}
            for name, spec in config.items():
                if name == "n_trials":
                    continue

                condition = self.conditions.get(name)
                if not condition:
                    continue

                n_levels = spec.get("n_levels", len(condition.values))
                sampling = spec.get("sampling", "uniform")

                if sampling == "uniform":
                    # Evenly distribute across trials
                    idx = (trial_idx * n_levels // n_trials) % len(condition.values)
                    trial[name] = condition.values[idx]
                elif sampling == "extremes":
                    # Use only min and max values
                    trial[name] = random.choice(
                        [condition.values[0], condition.values[-1]]
                    )
                elif sampling == "random":
                    trial[name] = random.choice(condition.values)

            data.append(trial)

        self.trials = pd.DataFrame(data)
        return self.trials

    def add_control_trials(self, n_control: int = 10):
        """Add control trials with neutral conditions."""
        control_trials = []
        for _ in range(n_control):
            trial = {
                "block_type": "control",
                "overlap": 1.0,
                "egress": 0.0,
                "temporal": 0,
                "mass": 1.0,
                "size": 1.0,
            }
            # Only include conditions that exist in main design
            trial = {
                k: v
                for k, v in trial.items()
                if k in self.trials.columns or k == "block_type"
            }
            control_trials.append(trial)

        control_df = pd.DataFrame(control_trials)
        self.trials = pd.concat([self.trials, control_df], ignore_index=True)
        return self.trials

    def randomize(self, seed: int | None = None):
        """Randomize trial order."""
        if seed:
            random.seed(seed)
            np.random.seed(seed)

        self.trials = self.trials.sample(frac=1).reset_index(drop=True)
        return self.trials

    def balance_by_blocks(self, block_size: int = 10):
        """Ensure conditions are balanced within blocks of trials."""
        n_trials = len(self.trials)
        n_blocks = n_trials // block_size

        balanced_trials = []
        for block_idx in range(n_blocks):
            block = self.trials.iloc[
                block_idx * block_size : (block_idx + 1) * block_size
            ].copy()
            block = block.sample(frac=1).reset_index(drop=True)
            balanced_trials.append(block)

        # Add remaining trials
        if n_trials % block_size != 0:
            remaining = self.trials.iloc[n_blocks * block_size :].copy()
            balanced_trials.append(remaining)

        self.trials = pd.concat(balanced_trials, ignore_index=True)
        return self.trials

    def to_excel(self, filepath: str):
        """Save design to Excel file."""
        self.trials.to_excel(filepath, index=False)

    def to_csv(self, filepath: str):
        """Save design to CSV file."""
        self.trials.to_csv(filepath, index=False)

    def summary(self) -> str:
        """Generate summary of the design."""
        summary = "Experiment Design Summary\n"
        summary += f"{'=' * 40}\n"
        summary += f"Total trials: {len(self.trials)}\n"

        if len(self.trials) > 0:
            summary += "\nConditions:\n"
            for col in self.trials.columns:
                if col != "block_type":
                    unique_vals = self.trials[col].unique()
                    summary += f"  {col}: {len(unique_vals)} levels {list(unique_vals)[:5]}{'...' if len(unique_vals) > 5 else ''}\n"

            if "block_type" in self.trials.columns:
                summary += "\nBlock types:\n"
                for block, count in self.trials["block_type"].value_counts().items():
                    summary += f"  {block}: {count} trials\n"

        return summary
