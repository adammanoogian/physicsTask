// PhysicsEntity — ported from physicsTask/core/engine.py lines 50-166

import { fps, Y_BOUND, CIRCLE, KINEMATIC } from './constants.js';

export default class PhysicsEntity {
    /**
     * Physics entity with realistic 2D physics simulation.
     *
     * Supports:
     * - Gravity and drag
     * - Collision detection
     * - Temporal delays
     * - Egress angle manipulation
     * - Mass and size variations
     * - Overlap manipulation
     */
    constructor({
        name = 'example_entity',
        diameter = 0.125,
        realGravity = 9.8,
        stickyThreshold = 0.99,
        startX = 0.5,
        startY = 0.5,
        startVx = 0.04,
        startVy = 0.01,
        // normal physics of movements
        restitution = 0.75, // e should be bounded by 0 and 1
        density = 1.74,
        drag = 2.0,
        // names
        obj = CIRCLE,
        types = KINEMATIC,
        // physics params
        overlap = 1.0,
        egress = 0.0,
        temporal = 0,
        mass = 1.0,
        collision_flag = null,
    } = {}) {
        // set size and parameters of objects
        this.name = name;
        this.types = types;
        this.obj = obj; // boundary square etc.
        this.diameter = diameter;
        this.radius = this.diameter * 0.5;

        // physics params
        this.overlap = overlap;
        this.egress = egress;
        this.temporal = temporal;
        this.temporal_counter = 0;
        this.temporal_state = null;
        this.mass = mass;

        this.stickyThreshold = stickyThreshold;
        this.realGravity = realGravity;
        this.density = density;
        this.drag = drag;
        this.mass = this.density * (this.diameter ** 2); // OVERWRITES mass parameter

        // Calculate instance-specific gravity and terminal velocity
        this.mapGravity = this.realGravity / (100 * fps);
        this.gravityX = this.mapGravity / 5;
        this.gravityY = this.mapGravity;
        this.tv = Math.sqrt(
            (2 * this.mass * this.mapGravity)
            / (this.density * (this.diameter ** 2) * this.drag)
        );
        this.restitution = restitution;
        this.collision_flag = collision_flag;
        this.redu_vx = true;
        this.redu_vy = true;

        // set standard variables
        // Position
        this.x = startX;
        this.y = startY;
        // Velocity
        this.vx = startVx;
        this.vy = startVy;
    }

    // location functions
    getTop() {
        return this.y + this.radius;
    }

    getLeft() {
        return this.x - this.radius;
    }

    getRight() {
        return this.x + this.radius;
    }

    getBottom() {
        return this.y - this.radius;
    }

    gravity() {
        // Apply gravity and drag forces to the entity.
        // gravity is applied to the Y velocity coords
        if (Math.abs(this.vy) < this.stickyThreshold && this.getBottom() <= -Y_BOUND) {
            this.vy = 0;
            this.gravityY = 0;
            this.redu_vy = false;
        }
        if (this.redu_vy && Math.abs(this.vy) <= this.tv) { // limit velocity to terminal velocity
            this.vy -= this.gravityY;
        }

        // gravity is applied to the X velocity coords
        if (this.redu_vx && this.vx > 0) {
            this.vx -= this.gravityX;
            if (this.vx < 0) { // if reduction takes it below zero stop
                this.vx = 0;
                this.gravityX = 0;
                this.redu_vx = false;
            }
        } else if (this.redu_vx && this.vx < 0) {
            this.vx += this.gravityX;
            if (this.vx > 0) { // if reduction takes it above zero stop
                this.vx = 0; // ball now falls straight down
                this.gravityX = 0;
                this.redu_vx = false;
            }
        }
    }
}
