// DistractorGenerator — seeded random distractor config generation with overlap validation

/**
 * Mulberry32 seeded PRNG.
 * Returns a function that generates deterministic floats in [0, 1).
 *
 * @param {number} seed - 32-bit unsigned integer seed
 * @returns {function} - PRNG function
 */
function makeRng(seed) {
    let s = seed >>> 0;
    return function() {
        s += 0x6D2B79F5;
        let t = Math.imul(s ^ (s >>> 15), 1 | s);
        t = Math.imul(t ^ (t >>> 7), 61 | t);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

/**
 * Generate N distractor configs using a seeded PRNG.
 *
 * Positions are chosen uniformly at random within [MARGIN+radius, 1-MARGIN-radius],
 * with up to 200 rejection-sampling attempts per distractor to avoid overlapping
 * Ball A, Ball B, other distractors, or walls.
 *
 * Overlap check: distance >= (radiusA + radiusB) * 1.5
 *
 * @param {number} n            - Number of distractors to generate
 * @param {number} seed         - Integer seed for PRNG (same seed → identical output)
 * @param {Object} ballA        - Ball A reference: { x, y, diameter }
 * @param {Object} ballB        - Ball B reference: { x, y, diameter }
 * @param {Object} defaults     - Optional overrides for distractor params
 * @returns {Array<Object>}     - Array of distractor config objects
 */
export function generateDistractors(n, seed, ballA, ballB, defaults = {}) {
    const rng = makeRng(seed);

    const MARGIN = 0.05;

    const baseDefaults = {
        diameter: 0.125,
        types: 'kinematic',
        restitution: 0.75,
        density: 1.74,
        drag: 2.0,
        overlap: 1.0,
        egress: 0.0,
        temporal: 0,
    };

    const params = { ...baseDefaults, ...defaults };
    const radius = params.diameter * 0.5;

    // Bounds for center placement
    const lo = MARGIN + radius;
    const hi = 1.0 - MARGIN - radius;

    // Reference objects for overlap checking: balls + previously placed distractors
    const placed = [
        { x: ballA.x, y: ballA.y, radius: ballA.diameter * 0.5 },
        { x: ballB.x, y: ballB.y, radius: ballB.diameter * 0.5 },
    ];

    const result = [];

    for (let i = 0; i < n; i++) {
        let x, y;
        let attempts = 0;
        let valid = false;

        while (attempts < 200) {
            x = lo + rng() * (hi - lo);
            y = lo + rng() * (hi - lo);
            attempts++;

            valid = true;
            for (const ref of placed) {
                const dx = x - ref.x;
                const dy = y - ref.y;
                const dist = Math.sqrt(dx * dx + dy * dy);
                if (dist < (radius + ref.radius) * 1.5) {
                    valid = false;
                    break;
                }
            }

            if (valid) break;
        }

        // Use last attempted position even if overlap not resolved after 200 tries
        const vx = (rng() * 0.04) - 0.02;   // [-0.02, 0.02]
        const vy = (rng() * 0.02) - 0.01;   // [-0.01, 0.01]

        const config = {
            name: `dist_${i}`,
            startX: x,
            startY: y,
            startVx: vx,
            startVy: vy,
            diameter: params.diameter,
            types: params.types,
            restitution: params.restitution,
            density: params.density,
            drag: params.drag,
            overlap: params.overlap,
            egress: params.egress,
            temporal: params.temporal,
        };

        result.push(config);

        // Add to placed list so subsequent distractors avoid this one
        placed.push({ x, y, radius });
    }

    return result;
}
