/**
 * debug-hud.js
 *
 * Semi-transparent HUD overlay for the physics debug page.
 *
 * Creates a fixed-position panel (top-left, z-index 9999) that displays
 * real-time physics state: trial type, condition values, ball positions,
 * collision flags, frame count, and FPS.
 *
 * Toggle visibility with the 'h' key.
 */

// ── Module state ─────────────────────────────────────────────────────────────
let hudEl = null;
let visible = true;
let lastFrameTime = performance.now();
let frameCount = 0;
let fps = 0;
let fpsInterval = null;

/**
 * Initialise the HUD overlay. Call once on page load.
 * Creates the DOM element and attaches the toggle keypress listener.
 */
export function initHud() {
  if (hudEl) return; // idempotent

  hudEl = document.createElement('div');
  hudEl.id = 'debug-hud';
  hudEl.style.cssText = [
    'position: fixed',
    'top: 10px',
    'left: 10px',
    'z-index: 9999',
    'font-family: "Consolas", "Courier New", monospace',
    'font-size: 12px',
    'line-height: 1.5',
    'color: #00ff00',
    'background: rgba(0, 0, 0, 0.75)',
    'padding: 10px 14px',
    'border-radius: 6px',
    'border: 1px solid rgba(0, 255, 0, 0.3)',
    'pointer-events: none',
    'white-space: pre',
    'min-width: 320px',
    'max-width: 420px',
  ].join('; ');

  hudEl.textContent = 'DEBUG HUD — press H to toggle';
  document.body.appendChild(hudEl);

  // Toggle on 'h' key
  document.addEventListener('keydown', (e) => {
    if (e.key === 'h' || e.key === 'H') {
      visible = !visible;
      hudEl.style.display = visible ? 'block' : 'none';
    }
  });

  // FPS counter: update every 500ms
  fpsInterval = setInterval(() => {
    fps = Math.round(frameCount * 2); // frameCount per 500ms * 2 = per second
    frameCount = 0;
  }, 500);
}

/**
 * Tick the FPS counter. Call once per requestAnimationFrame.
 */
export function tickFps() {
  frameCount++;
}

/**
 * Update the HUD with current frame data.
 *
 * @param {object} data - State to display. All fields are optional.
 * @param {string} [data.trial_type]     - 'control' | 'egress' | 'overlap'
 * @param {number} [data.egress]         - Egress angle in degrees
 * @param {number} [data.overlap]        - Overlap ratio
 * @param {number} [data.trial_number]   - Current debug trial number
 * @param {number} [data.total_trials]   - Total debug trials
 * @param {number} [data.path_number]    - Path index from CSV
 * @param {string} [data.physics_mode]   - 'precomputed' | 'live'
 * @param {number} [data.frame_count]    - Current animation frame
 * @param {number} [data.ball_a_x]       - Ball A x (norm)
 * @param {number} [data.ball_a_y]       - Ball A y (norm)
 * @param {number} [data.ball_b_x]       - Ball B x (norm)
 * @param {number} [data.ball_b_y]       - Ball B y (norm)
 * @param {string} [data.collision_flag] - Current collision flag
 * @param {string} [data.phase]          - WAITING | ANIMATING | PREDICTING
 */
export function updateHud(data) {
  if (!hudEl || !visible) return;

  tickFps();

  const fmt = (v) => (v !== null && v !== undefined && !isNaN(v))
    ? Number(v).toFixed(4)
    : '---';

  const lines = [
    `--- DEBUG HUD (H to hide) ---`,
    `Trial: ${data.trial_number ?? '?'}/${data.total_trials ?? '?'}  Path: ${data.path_number ?? '?'}`,
    `Type:  ${(data.trial_type ?? '?').toUpperCase()}`,
    `Egress: ${fmt(data.egress)} deg   Overlap: ${fmt(data.overlap)}`,
    `Mode:  ${data.physics_mode ?? '?'}   Phase: ${data.phase ?? '?'}`,
    `Frame: ${data.frame_count ?? 0}`,
    ``,
    `Ball A: (${fmt(data.ball_a_x)}, ${fmt(data.ball_a_y)})`,
    `Ball B: (${fmt(data.ball_b_x)}, ${fmt(data.ball_b_y)})`,
    `Collision: ${data.collision_flag ?? 'none'}`,
    ``,
    `FPS: ${fps}`,
  ];

  hudEl.textContent = lines.join('\n');
}

/**
 * Destroy the HUD overlay and clean up.
 */
export function destroyHud() {
  if (fpsInterval) {
    clearInterval(fpsInterval);
    fpsInterval = null;
  }
  if (hudEl) {
    hudEl.remove();
    hudEl = null;
  }
}
