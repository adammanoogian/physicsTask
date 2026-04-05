// EntityManager — builds and owns the entities array for N-body physics trials

import PhysicsEntity from './PhysicsEntity.js';
import Boundary from './Boundary.js';

export default class EntityManager {
    /**
     * Builds the entities array from a normalized trial config.
     *
     * Array order: [cubeA, cubeB, ...distractors, boundary]
     * cubeB is always at index 1 — required for true-endpoint capture.
     *
     * @param {Object} config - Normalized trial config
     * @param {Object} config.cubeA         - PhysicsEntity params for Ball A
     * @param {Object} config.cubeB         - PhysicsEntity params for Ball B
     * @param {Array}  config.distractors   - Array of PhysicsEntity params for distractors
     * @param {Object} config.boundary      - Boundary params (optional)
     * @param {boolean} config.distractor_collision_enabled - When true, distractors
     *   collide with cubeA and cubeB. Distractors never collide with each other.
     */
    constructor(config) {
        this.cubeA = new PhysicsEntity({ name: 'cubeA', ...config.cubeA });
        this.cubeB = new PhysicsEntity({ name: 'cubeB', ...config.cubeB });
        this.distractors = (config.distractors || []).map((d, i) =>
            new PhysicsEntity({ name: d.name ?? `dist_${i}`, ...d })
        );
        this.boundary = new Boundary(config.boundary || {});

        // CRITICAL: cubeB always at index 1 for true-endpoint capture
        this.entities = [this.cubeA, this.cubeB, ...this.distractors, this.boundary];

        // Build passthrough pairs. Stored as 'nameA:nameB' strings in a Set for O(1) lookup.
        // Boundary collisions are NEVER skipped — see Engine.step() gate.
        this.passthroughPairs = new Set();

        // Distractors never collide with each other (always passthrough)
        for (let i = 0; i < this.distractors.length; i++) {
            for (let j = i + 1; j < this.distractors.length; j++) {
                this.passthroughPairs.add(`${this.distractors[i].name}:${this.distractors[j].name}`);
                this.passthroughPairs.add(`${this.distractors[j].name}:${this.distractors[i].name}`);
            }
        }

        // When distractor_collision_enabled is false, distractors also pass through A and B
        if (config.distractor_collision_enabled === false) {
            for (const d of this.distractors) {
                this.passthroughPairs.add(`${this.cubeA.name}:${d.name}`);
                this.passthroughPairs.add(`${d.name}:${this.cubeA.name}`);
                this.passthroughPairs.add(`${this.cubeB.name}:${d.name}`);
                this.passthroughPairs.add(`${d.name}:${this.cubeB.name}`);
            }
        }
    }
}
