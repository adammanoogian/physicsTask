"""
Analysis utilities for physics simulations.
"""

import math
import numpy as np
from pathlib import Path
from typing import Any, Dict, List, Tuple, Optional


def load_batch_data(filepath: str) -> List[Dict[str, Any]]:
    """Load batch simulation data from .npy file.

    Args:
        filepath: Path to batch_data.npy file

    Returns:
        List of run dictionaries containing trajectory data
    """
    data = np.load(filepath, allow_pickle=True)

    if isinstance(data, dict):
        return [data[i] for i in sorted(data.keys())]
    elif isinstance(data, list):
        return list(data)
    elif isinstance(data, np.ndarray):
        return list(data)
    else:
        raise ValueError(f"Unexpected data format in {filepath}")


def calculate_distance_travelled(positions: List[List[float]]) -> float:
    """
    Calculate total distance travelled from position history.

    Args:
        positions: List of [x, y] positions

    Returns:
        Total distance travelled
    """
    dist = 0
    for i in range(1, len(positions)):
        if positions[i] is not None and positions[i-1] is not None:
            dx = positions[i][0] - positions[i-1][0]
            dy = positions[i][1] - positions[i-1][1]
            dist += math.sqrt(dx**2 + dy**2)
    return dist


def count_collisions(collision_array1: List[Optional[str]],
                    collision_array2: List[Optional[str]]) -> Tuple[int, int, int, bool]:
    """
    Count different types of collisions from collision history.

    Args:
        collision_array1: Collision history for entity 1
        collision_array2: Collision history for entity 2

    Returns:
        Tuple of (circ_count, side_count, vert_count, catch_occurred)
        - circ_count: Collisions between objects
        - side_count: Left/right wall bounces
        - vert_count: Bottom wall bounces
        - catch_occurred: Top wall (catch zone) hit
    """
    circ = 0
    side = 0
    vert = 0
    catch = False
    combined = collision_array1 + collision_array2
    for col in combined:
        if col == 'circ':
            circ += 1
        elif col == 'side':
            side += 1
        elif col == 'vert':
            vert += 1
        elif col == 'catch':
            catch = True
    return circ, side, vert, catch


def check_overlap(cubeA, cubeB) -> Tuple[bool, float]:
    """
    Check if two entities overlap.

    Args:
        cubeA, cubeB: PhysicsEntity objects

    Returns:
        Tuple of (overlapping, distance_between_centers)
    """
    dx = cubeA.x - cubeB.x
    dy = cubeA.y - cubeB.y
    distance = math.sqrt(dx**2 + dy**2)
    combined_radius = cubeA.radius + cubeB.radius
    return distance < combined_radius, distance


def analyze_collision_point(cubeA_pos: List[List[float]],
                          cubeB_pos: List[List[float]],
                          cubeA_col: List[Optional[str]],
                          cubeB_col: List[Optional[str]]) -> dict:
    """
    Analyze collision point and characteristics.

    Args:
        cubeA_pos, cubeB_pos: Position histories
        cubeA_col, cubeB_col: Collision histories

    Returns:
        Dictionary with collision analysis results
    """
    # Find first circular collision
    first_circ_idx = None
    for i, (colA, colB) in enumerate(zip(cubeA_col, cubeB_col)):
        if colA == 'circ' or colB == 'circ':
            first_circ_idx = i
            break

    if first_circ_idx is None:
        return {
            'collision_occurred': False,
            'collision_frame': None,
            'collision_position': None,
            'pre_collision_velocity': None,
            'post_collision_velocity': None
        }

    # Calculate velocities before and after collision
    pre_vel_A = None
    post_vel_A = None
    if first_circ_idx > 0:
        dx = cubeA_pos[first_circ_idx][0] - cubeA_pos[first_circ_idx - 1][0]
        dy = cubeA_pos[first_circ_idx][1] - cubeA_pos[first_circ_idx - 1][1]
        pre_vel_A = (dx, dy)

    if first_circ_idx < len(cubeA_pos) - 1:
        dx = cubeA_pos[first_circ_idx + 1][0] - cubeA_pos[first_circ_idx][0]
        dy = cubeA_pos[first_circ_idx + 1][1] - cubeA_pos[first_circ_idx][1]
        post_vel_A = (dx, dy)

    return {
        'collision_occurred': True,
        'collision_frame': first_circ_idx,
        'collision_position': {
            'A': cubeA_pos[first_circ_idx],
            'B': cubeB_pos[first_circ_idx]
        },
        'pre_collision_velocity': {'A': pre_vel_A},
        'post_collision_velocity': {'A': post_vel_A}
    }


def calculate_angle_change(pre_vel: Tuple[float, float],
                          post_vel: Tuple[float, float]) -> float:
    """
    Calculate angle change between pre and post collision velocities.

    Args:
        pre_vel: Pre-collision velocity (vx, vy)
        post_vel: Post-collision velocity (vx, vy)

    Returns:
        Angle change in degrees
    """
    if pre_vel is None or post_vel is None:
        return 0.0

    # Calculate angles
    pre_angle = math.atan2(pre_vel[1], pre_vel[0])
    post_angle = math.atan2(post_vel[1], post_vel[0])

    # Calculate difference
    angle_diff = post_angle - pre_angle

    # Normalize to [-pi, pi]
    while angle_diff > math.pi:
        angle_diff -= 2 * math.pi
    while angle_diff < -math.pi:
        angle_diff += 2 * math.pi

    return math.degrees(angle_diff)


def extract_endpoint_data(positions: List[List[float]],
                         velocities: List[List[float]]) -> dict:
    """
    Extract endpoint position and velocity.

    Args:
        positions: Position history [[x, y], ...]
        velocities: Velocity history [[vx, vy], ...]

    Returns:
        Dictionary with endpoint data
    """
    # Find last non-NaN position
    final_pos = None
    final_vel = None

    for i in range(len(positions) - 1, -1, -1):
        if positions[i] is not None and not any(math.isnan(x) if x is not None else True for x in positions[i]):
            final_pos = positions[i]
            if velocities and i < len(velocities):
                final_vel = velocities[i]
            break

    return {
        'position_x': final_pos[0] if final_pos else None,
        'position_y': final_pos[1] if final_pos else None,
        'velocity_x': final_vel[0] if final_vel else None,
        'velocity_y': final_vel[1] if final_vel else None,
        'frame': i if final_pos else None
    }


def compute_velocity_from_positions(positions: np.ndarray) -> np.ndarray:
    """
    Compute velocity magnitude from position array.

    Velocity at time t is the Euclidean distance between position[t] and position[t-1].
    First frame velocity is set to 0.

    Args:
        positions: Array of shape (n_frames, 2) with [x, y] positions

    Returns:
        Array of shape (n_frames,) with velocity magnitudes
    """
    positions = np.array(positions)

    # Compute differences between consecutive positions
    diffs = np.diff(positions, axis=0)

    # Compute velocity magnitudes
    velocities = np.sqrt(diffs[:, 0]**2 + diffs[:, 1]**2)

    # Prepend 0 for first frame (no previous position)
    velocities = np.concatenate([[0.0], velocities])

    return velocities


def compute_velocity_change(velocities: np.ndarray) -> np.ndarray:
    """
    Compute velocity change (acceleration magnitude) from velocity array.

    Velocity change at time t is velocity[t] - velocity[t-1].
    First frame velocity change is set to 0.

    Args:
        velocities: Array of shape (n_frames,) with velocity magnitudes

    Returns:
        Array of shape (n_frames,) with velocity changes
    """
    velocities = np.array(velocities)

    # Compute differences between consecutive velocities
    velocity_changes = np.diff(velocities)

    # Prepend 0 for first frame
    velocity_changes = np.concatenate([[0.0], velocity_changes])

    return velocity_changes


def compute_angle_from_positions(positions: np.ndarray, degrees: bool = True) -> np.ndarray:
    """
    Compute angle (direction) from position array.

    Angle at time t is arctan2(y[t], x[t]) - the angle from origin to position.

    Args:
        positions: Array of shape (n_frames, 2) with [x, y] positions
        degrees: If True, return angles in degrees; else radians

    Returns:
        Array of shape (n_frames,) with angles
    """
    positions = np.array(positions)

    # Compute angle for each position
    angles = np.arctan2(positions[:, 1], positions[:, 0])

    if degrees:
        angles = np.degrees(angles)

    return angles


def compute_angle_change(angles: np.ndarray, degrees: bool = True) -> np.ndarray:
    """
    Compute angle change from angle array.

    Angle change at time t is angles[t] - angles[t-1], properly handling wraparound.
    First frame angle change is set to 0.

    Args:
        angles: Array of shape (n_frames,) with angles
        degrees: If True, angles are in degrees; else radians

    Returns:
        Array of shape (n_frames,) with angle changes
    """
    angles = np.array(angles)

    # Compute differences
    angle_diffs = np.diff(angles)

    # Handle wraparound: normalize to [-180, 180] or [-pi, pi]
    if degrees:
        # Normalize to [-180, 180]
        angle_diffs = np.where(angle_diffs > 180, angle_diffs - 360, angle_diffs)
        angle_diffs = np.where(angle_diffs < -180, angle_diffs + 360, angle_diffs)
    else:
        # Normalize to [-pi, pi]
        angle_diffs = np.where(angle_diffs > np.pi, angle_diffs - 2*np.pi, angle_diffs)
        angle_diffs = np.where(angle_diffs < -np.pi, angle_diffs + 2*np.pi, angle_diffs)

    # Prepend 0 for first frame
    angle_diffs = np.concatenate([[0.0], angle_diffs])

    return angle_diffs


def compute_trajectory_metrics(positions: np.ndarray) -> dict:
    """
    Compute all trajectory metrics: velocity, velocity change, angle, angle change.

    Args:
        positions: Array of shape (n_frames, 2) with [x, y] positions

    Returns:
        Dictionary containing:
            - velocity: Velocity magnitudes (n_frames,)
            - velocity_change: Velocity changes (n_frames,)
            - angle: Angles in degrees (n_frames,)
            - angle_change: Angle changes in degrees (n_frames,)
    """
    velocities = compute_velocity_from_positions(positions)
    velocity_changes = compute_velocity_change(velocities)
    angles = compute_angle_from_positions(positions, degrees=True)
    angle_changes = compute_angle_change(angles, degrees=True)

    return {
        'velocity': velocities,
        'velocity_change': velocity_changes,
        'angle': angles,
        'angle_change': angle_changes
    }