/**
 * Coordinate conversion utilities for the Physics Prediction Task.
 *
 * Coordinate systems:
 *
 *   PsychoPy "height" units (norm):
 *     - Origin at screen centre
 *     - y+ upward
 *     - Scale: 1 unit == screen height (canvasHeight pixels)
 *     - Aspect ratio handled via x offset: aspectRatio = canvasWidth / canvasHeight
 *
 *   Canvas pixels (px):
 *     - Origin at top-left corner
 *     - y+ downward
 *     - Units: pixels
 *
 * These two systems are related by:
 *   px  = (normX + aspectRatio / 2) * canvasHeight
 *   py  = (0.5 - normY) * canvasHeight          // y-axis flip
 *
 * and the exact inverse:
 *   normX = px / canvasHeight - aspectRatio / 2
 *   normY = 0.5 - py / canvasHeight
 */

/**
 * Convert a PsychoPy height-unit position to canvas pixel coordinates.
 *
 * @param {number} normX       - x position in height units (origin = screen centre)
 * @param {number} normY       - y position in height units (y+ up)
 * @param {number} canvasWidth  - canvas width in pixels
 * @param {number} canvasHeight - canvas height in pixels
 * @returns {{ px: number, py: number }} Pixel position (origin = top-left, y+ down)
 */
function normToPixel(normX, normY, canvasWidth, canvasHeight) {
  const aspectRatio = canvasWidth / canvasHeight;
  const px = (normX + aspectRatio / 2) * canvasHeight;
  const py = (0.5 - normY) * canvasHeight;
  return { px, py };
}

/**
 * Convert a canvas pixel position back to PsychoPy height-unit coordinates.
 * Exact inverse of normToPixel.
 *
 * @param {number} px          - x position in pixels (origin = top-left)
 * @param {number} py          - y position in pixels (y+ down)
 * @param {number} canvasWidth  - canvas width in pixels
 * @param {number} canvasHeight - canvas height in pixels
 * @returns {{ normX: number, normY: number }} Height-unit position (y+ up)
 */
function pixelToNorm(px, py, canvasWidth, canvasHeight) {
  const aspectRatio = canvasWidth / canvasHeight;
  const normX = px / canvasHeight - aspectRatio / 2;
  const normY = 0.5 - py / canvasHeight;
  return { normX, normY };
}

/**
 * Convert a size expressed in height units to pixels.
 *
 * @param {number} normSize    - size in height units
 * @param {number} canvasHeight - canvas height in pixels
 * @returns {number} Size in pixels
 */
function normSizeToPixel(normSize, canvasHeight) {
  return normSize * canvasHeight;
}

/**
 * Validate that normToPixel and pixelToNorm are exact inverses within a
 * floating-point tolerance of 1e-10.
 *
 * Logs any failures to the console.
 *
 * @param {number} canvasWidth  - canvas width in pixels (e.g. 1920)
 * @param {number} canvasHeight - canvas height in pixels (e.g. 1080)
 * @returns {boolean} true if all test points round-trip within tolerance
 */
function validateCoordinateRoundTrip(canvasWidth, canvasHeight) {
  const TOL = 1e-10;
  const testPoints = [
    [0, 0],
    [0.3, 0.4],
    [-0.2, -0.3],
    [0.5, 0.45],
    [-0.5, -0.5],
  ];

  let allPassed = true;

  for (const [x, y] of testPoints) {
    const { px, py } = normToPixel(x, y, canvasWidth, canvasHeight);
    const { normX, normY } = pixelToNorm(px, py, canvasWidth, canvasHeight);

    const errX = Math.abs(normX - x);
    const errY = Math.abs(normY - y);

    if (errX > TOL || errY > TOL) {
      console.error(
        `validateCoordinateRoundTrip FAIL at (${x}, ${y}): ` +
          `got (${normX}, ${normY}), errX=${errX}, errY=${errY}`
      );
      allPassed = false;
    }
  }

  return allPassed;
}

/**
 * Rectangle hit test using height-unit, centre-based coordinates.
 * Used for catch zone detection.
 *
 * @param {number} normX      - test point x (height units)
 * @param {number} normY      - test point y (height units)
 * @param {number} rectCenterX - rectangle centre x (height units)
 * @param {number} rectCenterY - rectangle centre y (height units)
 * @param {number} rectW      - rectangle full width (height units)
 * @param {number} rectH      - rectangle full height (height units)
 * @returns {boolean} true if the point is inside (or on the boundary of) the rectangle
 */
function hitTestRect(normX, normY, rectCenterX, rectCenterY, rectW, rectH) {
  const halfW = rectW / 2;
  const halfH = rectH / 2;
  return (
    normX >= rectCenterX - halfW &&
    normX <= rectCenterX + halfW &&
    normY >= rectCenterY - halfH &&
    normY <= rectCenterY + halfH
  );
}

/**
 * Circle hit test using height-unit coordinates.
 * Used for ball click detection.
 *
 * @param {number} normX         - test point x (height units)
 * @param {number} normY         - test point y (height units)
 * @param {number} circleCenterX - circle centre x (height units)
 * @param {number} circleCenterY - circle centre y (height units)
 * @param {number} radius        - circle radius (height units)
 * @returns {boolean} true if the point is inside (or on the boundary of) the circle
 */
function hitTestCircle(normX, normY, circleCenterX, circleCenterY, radius) {
  const dx = normX - circleCenterX;
  const dy = normY - circleCenterY;
  return dx * dx + dy * dy <= radius * radius;
}

export {
  normToPixel,
  pixelToNorm,
  normSizeToPixel,
  validateCoordinateRoundTrip,
  hitTestRect,
  hitTestCircle,
};
