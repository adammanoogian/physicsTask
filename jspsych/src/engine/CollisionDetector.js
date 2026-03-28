// CollisionDetector — ported from physicsTask/core/engine.py lines 208-248

import { CIRCLE } from './constants.js';

export default class CollisionDetector {
    /**
     * Detect collisions between entities and boundaries.
     */

    /**
     * Check circular collision between two entities.
     * CRITICAL: uses Math.sqrt(dx*dx + dy*dy), NOT Math.hypot — different rounding path.
     */
    static collideCirc(collider, collidee) {
        const dx = collider.x - collidee.x;
        const dy = collider.y - collidee.y;
        const distance = Math.sqrt(dx * dx + dy * dy);
        const diam_sum = (collider.radius * collider.overlap) + (collidee.radius * collidee.overlap);
        return [distance <= diam_sum, 'circ'];
    }

    /**
     * Check boundary collision.
     * Checks 4 sides in order: right, left, top, bottom.
     * CRITICAL: MUTATES collider.x or collider.y to clamp position (side effect in detection).
     * Bottom catch_side uses 'down' (not 'bottom') — matches Python source exactly.
     */
    static collideBound(collider, collidee) {
        if (collider.getRight() > collidee.getRight()) {
            collider.x = collidee.getRight() - collider.radius;
            return collidee.catch_side === 'right' ? [true, 'catch'] : [true, 'side'];
        } else if (collider.getLeft() < collidee.getLeft()) {
            collider.x = collidee.getLeft() + collider.radius;
            return collidee.catch_side === 'left' ? [true, 'catch'] : [true, 'side'];
        } else if (collider.getTop() > collidee.getTop()) {
            collider.y = collidee.getTop() - collider.radius;
            return collidee.catch_side === 'top' ? [true, 'catch'] : [true, 'vert'];
        } else if (collider.getBottom() < collidee.getBottom()) {
            collider.y = collidee.getBottom() + collider.radius;
            return collidee.catch_side === 'down' ? [true, 'catch'] : [true, 'vert'];
        }
        return [false, null];
    }

    /**
     * Main collision detection method.
     * Dispatches to collideCirc or collideBound based on obj type.
     *
     * CRITICAL temporal_counter side effect (Pitfall 2):
     * Sets collidee.temporal_counter = collidee.temporal on the FIRST call (when counter === 0),
     * even if no collision actually occurs. This matches Python exactly.
     */
    static detect(collider, collidee) {
        let result, collision_type;
        if (collider.obj === CIRCLE && collidee.obj === CIRCLE) {
            if (collidee.temporal_counter === 0) {
                collidee.temporal_counter = collidee.temporal; // sets on first call, even if no collision
            }
            [result, collision_type] = CollisionDetector.collideCirc(collider, collidee);
        } else {
            [result, collision_type] = CollisionDetector.collideBound(collider, collidee);
        }
        return [result, collision_type];
    }
}
