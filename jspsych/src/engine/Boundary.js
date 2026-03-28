// Boundary — ported from physicsTask/core/engine.py lines 169-205

import { BOUND, X_BOUND, Y_BOUND } from './constants.js';

export default class Boundary {
    /**
     * Boundary entity for collision detection at world edges.
     *
     * Can be configured as a 'catch' zone where entities stop moving.
     */
    constructor({
        name = 'bound_name',
        obj = BOUND,
        restitution = 0.75,
        catch_side = null,
        collision_flag = null,
    } = {}) {
        this.name = name;
        this.obj = obj;
        this.widthLimit = X_BOUND;
        this.heightLimit = Y_BOUND;
        // Position
        this.x = this.widthLimit * 0.5;
        this.y = this.heightLimit * 0.5;
        this.restitution = restitution;
        this.catch_side = catch_side;
        this.collision_flag = collision_flag;
    }

    getTop() {
        return this.heightLimit;
    }

    getLeft() {
        return 0;
    }

    getRight() {
        return this.widthLimit;
    }

    getBottom() {
        return 0;
    }
}
