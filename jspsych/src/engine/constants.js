// Engine Constants — ported from physicsTask/core/engine.py lines 21-47

// entity.types
export const KINEMATIC = 'kinematic';
export const DYNAMIC = 'dynamic'; // includes gravity

// entity.obj - the type of object
export const CATCH = 'catch';
export const CIRCLE = 'circle';
export const BOUND = 'bound';

// ALL GRAVITY CALCS
export const STICKY_THRESHOLD = 0.004;
export const REAL_GRAVITY = 9.8; // metres per second
export const fps = 60;
export const MAP_GRAVITY = REAL_GRAVITY / (100 * fps);
export const GRAVITY_Y = MAP_GRAVITY; // where the world is 9.8*100 metres high
export const GRAVITY_X = MAP_GRAVITY / 5; // where the world is 9.8*10 metres high
export const DENSITY = 1.74; // a magnesium square
export const DRAG = 2.0; // standard for square
export const BOX_SIZE = 0.2;
export const MASS = DENSITY * (BOX_SIZE ** 2);
export const TV = Math.sqrt(
    (2 * MASS * MAP_GRAVITY) / (DENSITY * (BOX_SIZE ** 2) * DRAG)
); // Terminal velocity

// For psyexp code
export const X_BOUND = 1;
export const Y_BOUND = 1;
