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
