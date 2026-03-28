// solver — ported from physicsTask/core/engine.py lines 285-408

import OnBounce from './OnBounce.js';

export default class solver {
    /**
     * Physics solver for collision resolution.
     *
     * Supports:
     * - Circular collisions with mass-dependent momentum transfer
     * - Egress angle manipulation (artificial physics)
     * - Temporal delays
     * - Catch zones
     * - Boundary bounces
     */

    /**
     * Resolve collision between two entities.
     *
     * Dispatch order:
     * 1. If entity.temporal_counter > 0 → resolve_temporal
     * 2. else by collisionType: 'circ' | 'catch' | 'side' | 'vert'
     */
    static resolve(player, entity, collision_type) {

        function resolve_circle(player, entity) {
            // Resolve circular collision with momentum conservation.
            // Source: engine.py lines 301-349
            const p12 = [entity.x - player.x, entity.y - player.y];
            const v12 = [player.vx - entity.vx, player.vy - entity.vy];
            const dot = v12[0] * p12[0] + v12[1] * p12[1];
            const mag_sq = p12[0] * p12[0] + p12[1] * p12[1];

            let d_player, d_entity;
            if (player.mass === entity.mass) {
                // Equal-mass: epsilon 0.000001 in denominator to avoid division by zero
                const scale = dot / (mag_sq + 0.000001);
                d_player = [scale * p12[0], scale * p12[1]];
                d_entity = [scale * p12[0], scale * p12[1]];
            } else {
                // Unequal-mass: NO epsilon, divide by mag_sq directly
                const scaleA = (2 * entity.mass / (player.mass + entity.mass)) * (dot / mag_sq);
                d_player = [scaleA * p12[0], scaleA * p12[1]];
                const scaleB = (2 * player.mass / (player.mass + entity.mass)) * (dot / mag_sq);
                d_entity = [scaleB * p12[0], scaleB * p12[1]];
            }

            // Apply egress rotation to player's delta (vx -= d_player or d_egress)
            if (player.egress !== 0) {
                const angle_rad = player.egress * (Math.PI / 180);
                const cos_a = Math.cos(angle_rad);
                const sin_a = Math.sin(angle_rad);
                const d_egress = [
                    d_player[0] * cos_a - d_player[1] * sin_a,
                    d_player[0] * sin_a + d_player[1] * cos_a,
                ];
                player.vx -= d_egress[0];
                player.vy -= d_egress[1];
            } else {
                player.vx -= d_player[0];
                player.vy -= d_player[1];
            }

            // Apply egress rotation to entity's delta (vx += d_entity or d_egress)
            // NOTE: sign is += for entity, -= for player
            if (entity.egress !== 0) {
                const angle_rad = entity.egress * (Math.PI / 180);
                const cos_a = Math.cos(angle_rad);
                const sin_a = Math.sin(angle_rad);
                const d_egress = [
                    d_entity[0] * cos_a - d_entity[1] * sin_a,
                    d_entity[0] * sin_a + d_entity[1] * cos_a,
                ];
                entity.vx += d_egress[0];
                entity.vy += d_egress[1];
            } else {
                entity.vx += d_entity[0];
                entity.vy += d_entity[1];
            }
        }

        function resolve_catch(player, entity) {
            // Stop entity movement (catch zone).
            // Source: engine.py lines 351-358
            player.vx = 0;
            player.vy = 0;
            player.gravityX = 0;
            player.gravityY = 0;
            player.redu_vx = false;
            player.redu_vy = false;
        }

        function resolve_temporal(player, entity) {
            // Handle temporal delay collision.
            // Source: engine.py lines 360-393
            // Save states on first call (when temporal_state is null)
            if (player.temporal_state === null) {
                player.temporal_state = {
                    x: player.x,
                    y: player.y,
                    vx: player.vx,
                    vy: player.vy,
                };
            }
            if (entity.temporal_state === null) {
                entity.temporal_state = {
                    x: entity.x,
                    y: entity.y,
                    vx: entity.vx,
                    vy: entity.vy,
                };
            }
            entity.temporal_counter -= 1;
            if (entity.temporal_counter === 0) {
                // Restore both entities from saved states
                player.x = player.temporal_state.x;
                player.y = player.temporal_state.y;
                player.vx = player.temporal_state.vx;
                player.vy = player.temporal_state.vy;
                player.temporal_state = null;
                entity.x = entity.temporal_state.x;
                entity.y = entity.temporal_state.y;
                entity.vx = entity.temporal_state.vx;
                entity.vy = entity.temporal_state.vy;
                entity.temporal_state = null;
            } else {
                // Freeze both while counter counts down
                player.vx = 0;
                player.vy = 0;
                entity.vx = 0;
                entity.vy = 0;
            }
        }

        // Dispatch: temporal check first, then by collision type
        if (entity.temporal_counter !== undefined && entity.temporal_counter > 0) {
            resolve_temporal(player, entity);
            return;
        }
        if (collision_type === 'circ') {
            resolve_circle(player, entity);
        } else if (collision_type === 'catch') {
            resolve_catch(player, entity);
        } else if (collision_type === 'side') {
            OnBounce.side(player, entity);
        } else if (collision_type === 'vert') {
            OnBounce.vert(player, entity);
        }
    }
}
