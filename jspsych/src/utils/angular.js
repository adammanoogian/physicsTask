/**
 * angular.js
 *
 * Wrap-safe circular-angle math for the Phase 6 radial disc arena. All
 * functions operate in radians and are pure (no CONFIG import).
 *
 * These use the standard atan2(sin(d), cos(d)) idiom for wrapping/circular
 * difference, which is numerically robust at the +/-PI boundary (avoids the
 * common off-by-one/sign bugs of modulo-based wrapping).
 */

/**
 * Wrap any real angle (radians) into (-PI, PI].
 *
 * @param {number} theta - angle, in radians
 * @returns {number} wrapped angle in (-PI, PI]
 */
function wrapAngle(theta) {
  return Math.atan2(Math.sin(theta), Math.cos(theta));
}

/**
 * Magnitude of the shortest signed angular difference between two angles,
 * in [0, PI]. This is the circular-statistics (von Mises) convention for
 * angular/circular error, robust to the +/-PI wrap boundary.
 *
 * @param {number} a - first angle, in radians
 * @param {number} b - second angle, in radians
 * @returns {number} angular error, in [0, PI]
 */
function angularError(a, b) {
  const signed = Math.atan2(Math.sin(a - b), Math.cos(a - b));
  return Math.abs(signed);
}

/**
 * Wrap-safe circular interpolation between two angles — the disc-arena
 * twin of the Phase 5 xy bias formula `PV + bias*(PA-PV)`.
 *
 * A naive linear interpolation on raw angle values breaks at the +/-180deg
 * wrap boundary (e.g. pv=170deg, pa=-170deg would naively interpolate
 * through 0deg instead of the correct short way through +/-180deg). This
 * function computes the wrapped shortest signed difference first, then
 * interpolates, then re-wraps the result into (-PI, PI].
 *
 * @param {number} pv   - "predicted" / start angle, in radians
 * @param {number} pa   - "actual" / target angle, in radians
 * @param {number} bias - interpolation factor (0 = pv, 1 = pa)
 * @returns {number} interpolated angle, wrapped into (-PI, PI]
 */
function angleLerp(pv, pa, bias) {
  const diff = Math.atan2(Math.sin(pa - pv), Math.cos(pa - pv));
  return wrapAngle(pv + bias * diff);
}

export { wrapAngle, angularError, angleLerp };
