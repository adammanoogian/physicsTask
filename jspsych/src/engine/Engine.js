// Engine — ported from physicsTask/core/engine.py lines 411-441

import { BOUND, DYNAMIC, KINEMATIC } from './constants.js';
import CollisionDetector from './CollisionDetector.js';
import solver from './solver.js';

export default class Engine {
    /**
     * Main physics engine — steps simulation forward one frame.
     */

    /**
     * Advance simulation by one time step.
     *
     * @param {Array} entities - List of PhysicsEntity and Boundary objects
     * @param {number} elapsed - Time elapsed (currently unused; fixed timestep only)
     *
     * CRITICAL iteration order (must match Python exactly):
     * Per entity: reset collision_flag → gravity (if dynamic) → move → detect+resolve all others
     * Do NOT separate position updates from collision detection into two passes.
     */
    static step(entities, elapsed) {
        // elapsed is unused — fixed timestep. Keep parameter for forward-compatibility.
        for (let i = 0; i < entities.length; i++) {
            const entity = entities[i];
            entity.collision_flag = null;
            // Python: `BOUND not in entity.obj` — obj is a string like 'bound'/'circle'
            if (!entity.obj.includes(BOUND)) {
                // Python: `DYNAMIC in entity.types` — types is a string like 'dynamic'/'kinematic'
                if (entity.types.includes(DYNAMIC)) {
                    entity.gravity();
                    entity.x += entity.vx;
                    entity.y += entity.vy;
                } else if (entity.types.includes(KINEMATIC)) {
                    entity.x += entity.vx;
                    entity.y += entity.vy;
                }
                // Build others: all entities except self (Python: del others[i])
                const others = entities.filter((_, j) => j !== i);
                for (const other of others) {
                    const [collision, collisionType] = CollisionDetector.detect(entity, other);
                    if (collision) {
                        entity.collision_flag = collisionType;
                        solver.resolve(entity, other, collisionType);
                    }
                }
            }
        }
    }
}
