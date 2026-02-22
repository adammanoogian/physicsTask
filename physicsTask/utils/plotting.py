"""
Plotting utilities for physics simulations.
"""

from __future__ import annotations

import matplotlib.pyplot as plt


def plot_pos_over_time(
    cube1, cube2, cube1_x, cube1_y, cube2_x, cube2_y, colors1, colors2
):
    """
    Plot position over time for two entities.

    Args:
        cube1, cube2: PhysicsEntity objects
        cube1_x, cube1_y: X and Y position arrays for cube1
        cube2_x, cube2_y: X and Y position arrays for cube2
        colors1, colors2: Color arrays for collision state visualization
    """
    fig, (ax1, ax2) = plt.subplots(2, 1, sharex="col")
    ax1.scatter(range(len(cube1_x)), cube1_x, c=colors1, marker="o", label="Cube 1 x")
    ax1.scatter(range(len(cube1_x)), cube1_y, c=colors1, marker="^", label="Cube 1 y")
    ax1.set_ylabel("Cube 1")
    ax1.legend()

    ax2.scatter(range(len(cube1_x)), cube2_x, c=colors2, marker="o", label="Cube 2 x")
    ax2.scatter(range(len(cube1_x)), cube2_y, c=colors2, marker="^", label="Cube 2 y")
    ax2.set_ylabel("Cube 2")
    ax2.legend()

    plt.xlabel("Time")
    fig.suptitle(f"Physics applied: {cube1.__dict__}")
    plt.show()


def plot_balls_with_size(cube1, cube2, cube1_x, cube1_y, cube2_x, cube2_y):
    """
    Plot ball trajectories with actual size representation.

    Args:
        cube1, cube2: PhysicsEntity objects with diameter attributes
        cube1_x, cube1_y: X and Y position arrays for cube1
        cube2_x, cube2_y: X and Y position arrays for cube2
    """
    for i in range(len(cube1_x)):
        circles = plt.Circle(
            (cube1_x[i], cube1_y[i]), cube1.diameter / 2, color="b", alpha=1 / (i + 1)
        )
        plt.gca().add_patch(circles)
        circles = plt.Circle(
            (cube2_x[i], cube2_y[i]), cube2.diameter / 2, color="r", alpha=1 / (i + 1)
        )
        plt.gca().add_patch(circles)
    plt.axis("equal")
    plt.xlim(0, 1)
    plt.ylim(-1, 1)
    plt.show()


def plot_balls_with_perceived_size(
    perceived_diameter, cube1_x, cube1_y, cube2_x, cube2_y
):
    """
    Plot ball trajectories with uniform perceived size.

    Args:
        perceived_diameter: Uniform diameter for visualization
        cube1_x, cube1_y: X and Y position arrays for cube1
        cube2_x, cube2_y: X and Y position arrays for cube2
    """
    for i in range(len(cube1_x)):
        circles = plt.Circle(
            (cube1_x[i], cube1_y[i]),
            perceived_diameter / 2,
            color="b",
            alpha=1 / (i + 1),
        )
        plt.gca().add_patch(circles)
        circles = plt.Circle(
            (cube2_x[i], cube2_y[i]),
            perceived_diameter / 2,
            color="r",
            alpha=1 / (i + 1),
        )
        plt.gca().add_patch(circles)
    plt.axis("equal")
    plt.xlim(0, 1)
    plt.ylim(-1, 1)
    plt.show()


def save_trajectory_plot(
    cube1_x,
    cube1_y,
    cube2_x,
    cube2_y,
    output_path,
    title="Collision Trajectory",
    show_grid=True,
    show_legend=True,
    figsize=(10, 8),
):
    """
    Save a trajectory plot to file.

    Args:
        cube1_x, cube1_y: X and Y position arrays for cube1
        cube2_x, cube2_y: X and Y position arrays for cube2
        output_path: Path to save the figure
        title: Plot title
        show_grid: Whether to display grid
        show_legend: Whether to display legend
        figsize: Figure size tuple
    """
    fig, ax = plt.subplots(figsize=figsize)

    # Plot trajectories
    ax.plot(cube1_x, cube1_y, "b-", alpha=0.7, linewidth=2, label="Object A")
    ax.plot(cube2_x, cube2_y, "r-", alpha=0.7, linewidth=2, label="Object B")

    # Mark start and end positions
    ax.plot(cube1_x[0], cube1_y[0], "bo", markersize=10, label="A Start")
    ax.plot(cube1_x[-1], cube1_y[-1], "b^", markersize=10, label="A End")
    ax.plot(cube2_x[0], cube2_y[0], "ro", markersize=10, label="B Start")
    ax.plot(cube2_x[-1], cube2_y[-1], "r^", markersize=10, label="B End")

    ax.set_xlabel("X Position")
    ax.set_ylabel("Y Position")
    ax.set_title(title)
    ax.set_xlim(0, 1)
    ax.set_ylim(-1, 1)

    if show_grid:
        ax.grid(True, alpha=0.3)
    if show_legend:
        ax.legend()

    plt.tight_layout()
    plt.savefig(output_path, dpi=150)
    plt.close()
