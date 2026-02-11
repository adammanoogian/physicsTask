"""
Coordinate calculation utilities for setting up physics simulations.
"""

import random
import math
from typing import Tuple, Optional


def angle_starting_coordinates(angle_deg: float,
                              target_x: float = 0.5,
                              target_y: float = 0.5,
                              start_y: float = 0.1,
                              flight_time: int = 50) -> dict:
    """
    Calculate starting position and velocity for a projectile to hit target at given angle.

    Args:
        angle_deg: Desired angle of impact in degrees
        target_x: Target X position
        target_y: Target Y position
        start_y: Starting Y position
        flight_time: Time to reach target in frames

    Returns:
        Dictionary with start_x1, start_y1, vx1, vy1
    """
    angle_rad = math.radians(angle_deg)

    # Calculate velocity components
    vy1 = (target_y - start_y) / flight_time
    vx1 = -vy1 / math.tan(angle_rad)

    # Calculate starting x position
    start_x1 = target_x - vx1 * flight_time

    return {
        'start_x1': start_x1,
        'start_y1': start_y,
        'vx1': vx1,
        'vy1': vy1
    }


def type_3_collision_starting_coordinates(start_x1: Optional[float] = None,
                                         start_x2: Optional[float] = None,
                                         flight_time: int = 50) -> dict:
    """
    Calculate starting coordinates for Type 3 collision (object A from left, object B from right).
    Ensures proper approach angles for realistic collision.

    Args:
        start_x1: Starting X for object A (optional, random if None)
        start_x2: Starting X for object B (optional, random if None)
        flight_time: Time to collision in frames

    Returns:
        Dictionary with coordinates for both objects
    """
    # Object A approaches from the left, going to the right
    if start_x1 is None:
        start_x1 = random.uniform(0.1, 0.3)
    start_y1 = -0.65
    target_x1 = 0.5
    target_y1 = -0.1

    # Object B approaches from the right, going to the left
    if start_x2 is None:
        start_x2 = random.uniform(0.7, 0.9)
    start_y2 = -0.65
    target_x2 = 0.5
    target_y2 = -0.1

    # Calculate velocities to reach target
    vx1 = (target_x1 - start_x1) / flight_time
    vy1 = (target_y1 - start_y1) / flight_time
    vx2 = (target_x2 - start_x2) / flight_time
    vy2 = (target_y2 - start_y2) / flight_time

    return {
        'start_x1': start_x1,
        'start_y1': start_y1,
        'vx1': vx1,
        'vy1': vy1,
        'start_x2': start_x2,
        'start_y2': start_y2,
        'vx2': vx2,
        'vy2': vy2
    }


def michotte_collision_coordinates(angle_A: float = -30,
                                  angle_B: float = 30,
                                  collision_point: Tuple[float, float] = (0.5, 0.5),
                                  flight_time: int = 50) -> dict:
    """
    Calculate starting coordinates for Michotte-style collision with specific approach angles.

    Args:
        angle_A: Approach angle for object A in degrees (negative = from left)
        angle_B: Approach angle for object B in degrees (positive = from right)
        collision_point: Target collision point (x, y)
        flight_time: Time to collision in frames

    Returns:
        Dictionary with coordinates for both objects
    """
    # Convert angles to radians
    angle_A_rad = math.radians(angle_A)
    angle_B_rad = math.radians(angle_B)

    # Calculate approach vectors (unit vectors in opposite direction of travel)
    approach_A_x = -math.cos(angle_A_rad)
    approach_A_y = -math.sin(angle_A_rad)
    approach_B_x = -math.cos(angle_B_rad)
    approach_B_y = -math.sin(angle_B_rad)

    # Calculate starting positions (move back along approach vector)
    distance = 0.8  # Distance to travel
    start_x1 = collision_point[0] + approach_A_x * distance
    start_y1 = collision_point[1] + approach_A_y * distance
    start_x2 = collision_point[0] + approach_B_x * distance
    start_y2 = collision_point[1] + approach_B_y * distance

    # Calculate velocities
    vx1 = (collision_point[0] - start_x1) / flight_time
    vy1 = (collision_point[1] - start_y1) / flight_time
    vx2 = (collision_point[0] - start_x2) / flight_time
    vy2 = (collision_point[1] - start_y2) / flight_time

    return {
        'start_x1': start_x1,
        'start_y1': start_y1,
        'vx1': vx1,
        'vy1': vy1,
        'start_x2': start_x2,
        'start_y2': start_y2,
        'vx2': vx2,
        'vy2': vy2
    }


def random_collision_coordinates(min_speed: float = 0.01,
                                max_speed: float = 0.05) -> dict:
    """
    Generate random starting coordinates that will likely produce a collision.

    Args:
        min_speed: Minimum initial speed
        max_speed: Maximum initial speed

    Returns:
        Dictionary with random coordinates for both objects
    """
    # Random starting positions
    start_x1 = random.uniform(0.1, 0.4)
    start_y1 = random.uniform(-0.8, -0.3)
    start_x2 = random.uniform(0.6, 0.9)
    start_y2 = random.uniform(-0.8, -0.3)

    # Random velocities aimed roughly at center
    center_x, center_y = 0.5, 0.5

    # Object A velocity toward center with some randomness
    dx1 = center_x - start_x1 + random.uniform(-0.2, 0.2)
    dy1 = center_y - start_y1 + random.uniform(-0.2, 0.2)
    mag1 = math.sqrt(dx1**2 + dy1**2)
    speed1 = random.uniform(min_speed, max_speed)
    vx1 = (dx1 / mag1) * speed1
    vy1 = (dy1 / mag1) * speed1

    # Object B velocity toward center with some randomness
    dx2 = center_x - start_x2 + random.uniform(-0.2, 0.2)
    dy2 = center_y - start_y2 + random.uniform(-0.2, 0.2)
    mag2 = math.sqrt(dx2**2 + dy2**2)
    speed2 = random.uniform(min_speed, max_speed)
    vx2 = (dx2 / mag2) * speed2
    vy2 = (dy2 / mag2) * speed2

    return {
        'start_x1': start_x1,
        'start_y1': start_y1,
        'vx1': vx1,
        'vy1': vy1,
        'start_x2': start_x2,
        'start_y2': start_y2,
        'vx2': vx2,
        'vy2': vy2
    }


def validate_coordinates(coords: dict, bounds: Tuple[float, float] = (0, 1)) -> bool:
    """
    Validate that starting coordinates are within bounds.

    Args:
        coords: Dictionary with start_x1, start_y1, etc.
        bounds: Tuple of (min, max) for position bounds

    Returns:
        True if coordinates are valid, False otherwise
    """
    min_bound, max_bound = bounds

    # Check all position values
    for key in ['start_x1', 'start_y1', 'start_x2', 'start_y2']:
        if key in coords:
            val = coords[key]
            # Allow y values to go below 0 (objects can start below visible area)
            if 'y' in key:
                if val > max_bound:
                    return False
            else:
                if val < min_bound or val > max_bound:
                    return False

    return True