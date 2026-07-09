/**
 * disc-geometry.js
 *
 * Pure geometry primitives for the Phase 6 radial disc arena: spawn-angle
 * computation, circle-exit test, exit-angle recovery, and the analytic
 * alpha-Gaussian collision-rate calibration.
 *
 * All functions are pure and take radians / a caller-supplied coordinate
 * space (tests use a unit circle; the runtime trial generator passes engine
 * [0, 1] space). No CONFIG import, no side effects.
 */

/**
 * Compute a spawn angle from a base position index plus per-trial jitter.
 *
 * Mirrors the 12-fixed-position-plus-jitter design: numPositions base
 * positions evenly spaced around the circle, each shifted by a caller-
 * supplied jitter (kept pure/deterministic by not drawing randomness here).
 *
 * @param {number} spawnIndex   - 0..numPositions-1
 * @param {number} numPositions - number of evenly-spaced base positions
 * @param {number} jitterRad    - additional angular offset, radians
 * @returns {number} angle in radians
 */
export function spawnAngle(spawnIndex, numPositions, jitterRad) {
  const base = spawnIndex * ((2 * Math.PI) / numPositions);
  return base + jitterRad;
}

/**
 * Test whether a ball has reached/crossed the disc-arena boundary.
 *
 * Pure geometric test: true iff dist(pos, center) >= R - r. This is a
 * frame-by-frame check with NO spawn guard — the moving ball spawns at
 * dist == R, so this predicate is already true on the spawn frame. The
 * consumer (occlusion/animation loop) is responsible for guarding against
 * this premature trigger by not polling checkDiscExit until the ball has
 * first moved inward. See disc-trial-generator.test.mjs for the mandatory
 * spawn-guard test that exercises this contract.
 *
 * @param {number} x  - ball x position
 * @param {number} y  - ball y position
 * @param {number} r  - ball radius
 * @param {number} cx - arena center x
 * @param {number} cy - arena center y
 * @param {number} R  - arena radius
 * @returns {boolean}
 */
export function checkDiscExit(x, y, r, cx, cy, R) {
  const dx = x - cx;
  const dy = y - cy;
  const dist = Math.sqrt(dx * dx + dy * dy);
  return dist >= (R - r);
}

/**
 * Recover the world-coordinate exit angle for a point relative to center.
 *
 * @param {number} x  - point x
 * @param {number} y  - point y
 * @param {number} cx - arena center x
 * @param {number} cy - arena center y
 * @returns {number} angle in radians, via atan2 (range (-PI, PI])
 */
export function exitAngle(x, y, cx, cy) {
  return Math.atan2(y - cy, x - cx);
}

/**
 * Compute the critical impact-parameter angle threshold: a straight
 * radial-inward trajectory offset by angle alpha collides with the center
 * ball iff |alpha| <= criticalAlpha.
 *
 * Impact parameter b = Rspawn * sin(alpha); collision iff
 * b <= rMoving + rCenter, so alphaThreshold = asin((rMoving+rCenter)/Rspawn).
 *
 * @param {number} rMoving - moving ball radius
 * @param {number} rCenter - center ball radius
 * @param {number} Rspawn  - arena/spawn radius
 * @returns {number} alpha threshold in radians
 */
export function criticalAlpha(rMoving, rCenter, Rspawn) {
  return Math.asin((rMoving + rCenter) / Rspawn);
}

/**
 * Standard-normal CDF via the Abramowitz-Stegun 7.1.26 erf approximation.
 * Precision ~1e-7, well within the ~1e-4 tolerance needed for calibration.
 *
 * @param {number} z
 * @returns {number} P(Z <= z) for Z ~ N(0, 1)
 */
export function gaussianCdf(z) {
  // erf approximation (Abramowitz & Stegun 7.1.26)
  const sign = z < 0 ? -1 : 1;
  const x = Math.abs(z) / Math.SQRT2;

  const a1 = 0.254829592;
  const a2 = -0.284496736;
  const a3 = 1.421413741;
  const a4 = -1.453152027;
  const a5 = 1.061405429;
  const p = 0.3275911;

  const t = 1 / (1 + p * x);
  const y = 1 - (((((a5 * t + a4) * t) + a3) * t + a2) * t + a1) * t * Math.exp(-x * x);

  const erf = sign * y;
  return 0.5 * (1 + erf);
}

/**
 * Probability that alpha ~ N(0, sigma) falls within [-alphaThreshold, alphaThreshold].
 *
 * @param {number} sigma          - standard deviation of the alpha-Gaussian
 * @param {number} alphaThreshold - collision threshold (radians)
 * @returns {number} P(|alpha| <= alphaThreshold)
 */
export function collisionProb(sigma, alphaThreshold) {
  return gaussianCdf(alphaThreshold / sigma) - gaussianCdf(-alphaThreshold / sigma);
}

/**
 * Solve (via bisection) for the sigma whose collisionProb equals targetRate.
 *
 * @param {number} targetRate      - desired collision rate, e.g. 0.5
 * @param {number} alphaThreshold  - collision threshold (radians)
 * @returns {number} calibrated sigma
 */
export function calibrateSigma(targetRate, alphaThreshold) {
  let lo = 1e-4;
  let hi = 10;
  const maxIter = 200;

  // collisionProb is monotonically DECREASING in sigma (larger spread ->
  // smaller fraction within a fixed threshold), so bisect accordingly.
  for (let i = 0; i < maxIter; i++) {
    const mid = (lo + hi) / 2;
    const prob = collisionProb(mid, alphaThreshold);
    if (Math.abs(prob - targetRate) < 1e-4) {
      return mid;
    }
    if (prob > targetRate) {
      // too much mass within threshold -> need larger sigma to spread out
      lo = mid;
    } else {
      hi = mid;
    }
  }
  return (lo + hi) / 2;
}
