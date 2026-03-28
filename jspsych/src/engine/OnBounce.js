// OnBounce — ported from physicsTask/core/engine.py lines 251-282

import { STICKY_THRESHOLD } from './constants.js';

export default class OnBounce {
    /**
     * Handle bounce physics for boundary collisions.
     * Uses global STICKY_THRESHOLD = 0.004, NOT the per-entity stickyThreshold = 0.99.
     */

    /**
     * Check if horizontal velocity is below sticky threshold.
     * Zeros vx/gravityX/redu_vx when abs(vx) < STICKY_THRESHOLD (0.004).
     */
    static check_sticky_x(player) {
        if (Math.abs(player.vx) < STICKY_THRESHOLD) {
            player.vx = 0;
            player.gravityX = 0;
            player.redu_vx = false;
        }
    }

    /**
     * Check if vertical velocity is below sticky threshold.
     * Zeros vy/gravityY/redu_vy when abs(vy) < STICKY_THRESHOLD (0.004).
     */
    static check_sticky_y(player) {
        if (Math.abs(player.vy) < STICKY_THRESHOLD) {
            player.vy = 0;
            player.gravityY = 0;
            player.redu_vy = false;
        }
    }

    /**
     * Handle side (left/right) boundary collision.
     * Negates vx, preserves vy sign (both scaled by restitution), then checks sticky x.
     */
    static side(player, entity) {
        player.vx = -player.vx * entity.restitution;
        player.vy = player.vy * entity.restitution;
        OnBounce.check_sticky_x(player);
    }

    /**
     * Handle vertical (top/bottom) boundary collision.
     * Preserves vx sign, negates vy (both scaled by restitution), then checks sticky y.
     */
    static vert(player, entity) {
        player.vx = player.vx * entity.restitution;
        player.vy = -player.vy * entity.restitution;
        OnBounce.check_sticky_y(player);
    }
}
