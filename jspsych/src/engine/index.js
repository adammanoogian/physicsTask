// Engine barrel — re-exports all engine modules

export {
    KINEMATIC,
    DYNAMIC,
    CATCH,
    CIRCLE,
    BOUND,
    STICKY_THRESHOLD,
    fps,
    REAL_GRAVITY,
    MAP_GRAVITY,
    GRAVITY_Y,
    GRAVITY_X,
    DENSITY,
    DRAG,
    BOX_SIZE,
    MASS,
    TV,
    X_BOUND,
    Y_BOUND,
} from './constants.js';

export { default as PhysicsEntity } from './PhysicsEntity.js';
export { default as Boundary } from './Boundary.js';
export { default as CollisionDetector } from './CollisionDetector.js';
export { default as OnBounce } from './OnBounce.js';
export { default as solver } from './solver.js';
export { default as Engine } from './Engine.js';
export { default as EntityManager } from './EntityManager.js';
