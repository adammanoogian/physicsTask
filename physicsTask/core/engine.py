#!/usr/bin/env python3
"""
Physics Engine Core - Complete physics simulation engine

Created on Fri Feb  5 10:14:40 2021 (JR)
Modified on Nov 2024 (AM)
Refactored on Oct 2025 into modular package

@author: Jonathan Robinson (@robin0025)
@author: Adam Manoogian (@adammanoogian)

Physics calculations based on:
https://en.wikipedia.org/wiki/Elastic_collision#Two-dimensional_collision_with_two_moving_objects
"""

from __future__ import annotations

import math

# Engine Constants
# entity.types
KINEMATIC = "kinematic"
DYNAMIC = "dynamic"  # includes gravity

# entity.obj - the type of object
CATCH = "catch"
CIRCLE = "circle"
BOUND = "bound"

# ALL GRAVITY CALCS
STICKY_THRESHOLD = 0.004
REAL_GRAVITY = 9.8  # metres per second
fps = 60
MAP_GRAVITY = REAL_GRAVITY / (100 * fps)
GRAVITY_Y = MAP_GRAVITY  # where the world is 9.8*100 metres high
GRAVITY_X = MAP_GRAVITY / 5  # where the world is 9.8*10 metres high
DENSITY = 1.74  # a magnesium square
DRAG = 2.0  # standard for square.
BOX_SIZE = 0.2
MASS = DENSITY * (BOX_SIZE**2)
TV = math.sqrt(
    (2 * MASS * MAP_GRAVITY) / (DENSITY * (BOX_SIZE**2) * DRAG)
)  # Terminal velocity

# For psyexp code
X_BOUND = 1
Y_BOUND = 1


class PhysicsEntity:
    """
    Physics entity with realistic 2D physics simulation.

    Supports:
    - Gravity and drag
    - Collision detection
    - Temporal delays
    - Egress angle manipulation
    - Mass and size variations
    - Overlap manipulation
    """

    def __init__(
        self,
        name: str = "example_entity",
        diameter: float = 0.125,
        realGravity: float = 9.8,
        stickyThreshold: float = 0.99,
        startX=0.5,
        startY=0.5,
        startVx=0.04,
        startVy=0.01,
        # normal physics of movements
        restitution=0.75,  # e should be bounded by 0 and 1
        density=1.74,
        drag=2.0,
        # names
        obj=CIRCLE,
        types=KINEMATIC,
        # physics params
        overlap=1.0,
        egress=0.0,
        temporal: int = 0,
        mass=1.0,
        collision_flag=None,
    ):
        # set size and parameters of objects
        self.name = name
        self.types = types
        self.obj = obj  # boundary square etc.
        self.diameter = diameter
        self.radius = self.diameter * 0.5

        # physics params
        self.overlap = overlap
        self.egress = egress
        self.temporal = temporal
        self.temporal_counter = 0
        self.temporal_state = None
        self.mass = mass

        self.stickyThreshold = stickyThreshold
        self.realGravity = realGravity
        self.density = density
        self.drag = drag
        self.mass = self.density * (self.diameter**2)

        # Calculate instance-specific gravity and terminal velocity
        self.mapGravity = self.realGravity / (100 * fps)
        self.gravityX = self.mapGravity / 5
        self.gravityY = self.mapGravity
        self.tv = math.sqrt(
            (2 * self.mass * self.mapGravity)
            / (self.density * (self.diameter**2) * self.drag)
        )
        self.restitution = restitution
        self.collision_flag = collision_flag
        self.redu_vx = True
        self.redu_vy = True

        # set standard variables
        # Position
        self.x = startX
        self.y = startY
        # Velocity
        self.vx = startVx
        self.vy = startVy

    # location functions
    def getTop(self):
        return self.y + self.radius

    def getLeft(self):
        return self.x - self.radius

    def getRight(self):
        return self.x + self.radius

    def getBottom(self):
        return self.y - self.radius

    def gravity(self):
        """Apply gravity and drag forces to the entity."""
        # gravity is applied to the Y velocity coords
        if abs(self.vy) < self.stickyThreshold and self.getBottom() <= -Y_BOUND:
            self.vy = 0
            self.gravityY = 0
            self.redu_vy = False
        if (
            self.redu_vy and abs(self.vy) <= self.tv
        ):  # limit velocity to terminal velocity
            self.vy -= self.gravityY

        # gravity is applied to the X velocity coords
        if self.redu_vx and self.vx > 0:
            self.vx -= self.gravityX
            if self.vx < 0:  # if reduction takes it below zero stop
                self.vx = 0
                self.gravityX = 0
                self.redu_vx = False
        elif self.redu_vx and self.vx < 0:
            self.vx += self.gravityX
            if self.vx > 0:  # if reduction takes it above zero stop
                self.vx = 0  # ball now falls straight down
                self.gravityX = 0
                self.redu_vx = False


class Boundary:
    """
    Boundary entity for collision detection at world edges.

    Can be configured as a 'catch' zone where entities stop moving.
    """

    def __init__(
        self,
        name="bound_name",
        obj=BOUND,
        restitution=0.75,
        catch_side=None,
        collision_flag=None,
    ):
        self.name = name
        self.obj = obj
        self.widthLimit = X_BOUND
        self.heightLimit = Y_BOUND
        # Position
        self.x = self.widthLimit * 0.5
        self.y = self.heightLimit * 0.5
        self.restitution = restitution
        self.catch_side = catch_side
        self.collision_flag = collision_flag

    def getTop(self):
        return self.heightLimit

    def getLeft(self):
        return 0

    def getRight(self):
        return self.widthLimit

    def getBottom(self):
        return 0


class CollisionDetector:
    """Detect collisions between entities and boundaries."""

    @staticmethod
    def collideCirc(collider, collidee):
        """Check circular collision between two entities."""
        dx = collider.x - collidee.x
        dy = collider.y - collidee.y
        distance = math.sqrt(dx**2 + dy**2)
        diam_sum = (collider.radius * collider.overlap) + (
            collidee.radius * collidee.overlap
        )
        return distance <= diam_sum, "circ"

    @staticmethod
    def collideBound(collider, collidee):
        """Check boundary collision."""
        if collider.getRight() > collidee.getRight():
            collider.x = collidee.getRight() - collider.radius
            return (True, "catch") if collidee.catch_side == "right" else (True, "side")
        elif collider.getLeft() < collidee.getLeft():
            collider.x = collidee.getLeft() + collider.radius
            return (True, "catch") if collidee.catch_side == "left" else (True, "side")
        elif collider.getTop() > collidee.getTop():
            collider.y = collidee.getTop() - collider.radius
            return (True, "catch") if collidee.catch_side == "top" else (True, "vert")
        elif collider.getBottom() < collidee.getBottom():
            collider.y = collidee.getBottom() + collider.radius
            return (True, "catch") if collidee.catch_side == "down" else (True, "vert")
        return (False, None)

    @classmethod
    def detect(cls, collider, collidee):
        """Main collision detection method."""
        if collider.obj == CIRCLE and collidee.obj == CIRCLE:
            if collidee.temporal_counter == 0:
                collidee.temporal_counter = collidee.temporal
            result, collision_type = cls.collideCirc(collider, collidee)
        else:
            result, collision_type = cls.collideBound(collider, collidee)
        return result, collision_type


class OnBounce:
    """Handle bounce physics for boundary collisions."""

    @staticmethod
    def check_sticky_x(player):
        """Check if horizontal velocity is below sticky threshold."""
        if abs(player.vx) < STICKY_THRESHOLD:
            player.vx = 0
            player.gravityX = 0
            player.redu_vx = False

    @staticmethod
    def check_sticky_y(player):
        """Check if vertical velocity is below sticky threshold."""
        if abs(player.vy) < STICKY_THRESHOLD:
            player.vy = 0
            player.gravityY = 0
            player.redu_vy = False

    @staticmethod
    def side(player, entity):
        """Handle side boundary collision."""
        player.vx = -player.vx * entity.restitution
        player.vy = player.vy * entity.restitution
        OnBounce.check_sticky_x(player)

    @staticmethod
    def vert(player, entity):
        """Handle vertical boundary collision."""
        player.vx = player.vx * entity.restitution
        player.vy = -player.vy * entity.restitution
        OnBounce.check_sticky_y(player)


class solver:
    """Physics solver for collision resolution."""

    @staticmethod
    def resolve(player, entity, collision_type):
        """
        Resolve collision between two entities.

        Supports:
        - Circular collisions with mass-dependent momentum transfer
        - Egress angle manipulation (artificial physics)
        - Temporal delays
        - Catch zones
        - Boundary bounces
        """

        def resolve_circle(player, entity):
            """Resolve circular collision with momentum conservation."""
            p12 = entity.x - player.x, entity.y - player.y
            v12 = player.vx - entity.vx, player.vy - entity.vy
            dot = v12[0] * p12[0] + v12[1] * p12[1]
            mag_sq = p12[0] * p12[0] + p12[1] * p12[1]

            if player.mass == entity.mass:
                scale = dot / (mag_sq + 0.000001)  # to avoid 0 for debugging
                d_player = scale * p12[0], scale * p12[1]
                d_entity = scale * p12[0], scale * p12[1]
            else:
                scaleA = (2 * entity.mass / (player.mass + entity.mass)) * (
                    dot / mag_sq
                )
                d_player = scaleA * p12[0], scaleA * p12[1]
                scaleB = (2 * player.mass / (player.mass + entity.mass)) * (
                    dot / mag_sq
                )
                d_entity = scaleB * p12[0], scaleB * p12[1]

            # incorporate artificial egress to velocity update
            if player.egress != 0:
                angle_rad = math.radians(player.egress)
                cos_angle = math.cos(angle_rad)
                sin_angle = math.sin(angle_rad)
                d_egress = (
                    d_player[0] * cos_angle - d_player[1] * sin_angle,
                    d_player[0] * sin_angle + d_player[1] * cos_angle,
                )
                player.vx -= d_egress[0]
                player.vy -= d_egress[1]
            else:
                player.vx -= d_player[0]
                player.vy -= d_player[1]

            if entity.egress != 0:
                angle_rad = math.radians(entity.egress)
                cos_angle = math.cos(angle_rad)
                sin_angle = math.sin(angle_rad)
                d_egress = (
                    d_entity[0] * cos_angle - d_entity[1] * sin_angle,
                    d_entity[0] * sin_angle + d_entity[1] * cos_angle,
                )
                entity.vx += d_egress[0]
                entity.vy += d_egress[1]
            else:
                entity.vx += d_entity[0]
                entity.vy += d_entity[1]

        def resolve_catch(player, entity):
            """Stop entity movement (catch zone)."""
            player.vx = 0
            player.vy = 0
            player.gravityX = 0
            player.gravityY = 0
            player.redu_vx = False
            player.redu_vy = False

        def resolve_temporal(player, entity):
            """Handle temporal delay collision."""
            # If temporal states have not been saved for both objects, save them now.
            if getattr(player, "temporal_state") is None:
                player.temporal_state = {
                    "x": player.x,
                    "y": player.y,
                    "vx": player.vx,
                    "vy": player.vy,
                }
            if getattr(entity, "temporal_state") is None:
                entity.temporal_state = {
                    "x": entity.x,
                    "y": entity.y,
                    "vx": entity.vx,
                    "vy": entity.vy,
                }
            entity.temporal_counter -= 1
            if entity.temporal_counter == 0:
                player.x = player.temporal_state["x"]
                player.y = player.temporal_state["y"]
                player.vx = player.temporal_state["vx"]
                player.vy = player.temporal_state["vy"]
                player.temporal_state = None
                entity.x = entity.temporal_state["x"]
                entity.y = entity.temporal_state["y"]
                entity.vx = entity.temporal_state["vx"]
                entity.vy = entity.temporal_state["vy"]
                entity.temporal_state = None
            else:
                player.vx = 0
                player.vy = 0
                entity.vx = 0
                entity.vy = 0

        if hasattr(entity, "temporal_counter") and entity.temporal_counter > 0:
            resolve_temporal(player, entity)
            return
        if collision_type == "circ":
            resolve_circle(player, entity)
        elif collision_type == "catch":
            resolve_catch(player, entity)
        elif collision_type == "side":
            OnBounce.side(player, entity)
        elif collision_type == "vert":
            OnBounce.vert(player, entity)
        else:
            print(player.obj, entity.obj)
            raise TypeError("collision not recognised. check entity.obj")


class Engine:
    """Main physics engine - steps simulation forward one frame."""

    @staticmethod
    def step(entities, elapsed):
        """
        Advance simulation by one time step.

        Args:
            entities: List of PhysicsEntity and Boundary objects
            elapsed: Time elapsed (currently unused, using fixed time step)
        """
        for i in range(0, len(entities)):
            entity = entities[i]
            entity.collision_flag = None
            if BOUND not in entity.obj:
                if DYNAMIC in entity.types:
                    entity.gravity()
                    entity.x += entity.vx
                    entity.y += entity.vy
                elif KINEMATIC in entity.types:
                    entity.x += entity.vx
                    entity.y += entity.vy
                others = list(entities)
                del others[i]  # remove self from list
                for other in others:
                    collision, collision_type = CollisionDetector.detect(entity, other)
                    if collision:
                        entity.collision_flag = collision_type
                        solver.resolve(entity, other, collision_type)
