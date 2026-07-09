/**
 * dva.js
 *
 * Degrees-of-visual-angle (DVA) <-> height-unit ("norm") size conversion
 * utilities for the Phase 6 radial disc arena.
 *
 * These are pure functions with no CONFIG import — all physical parameters
 * (viewing distance, screen width, canvas dimensions) are passed as explicit
 * arguments, mirroring the config-injectable convention already used by
 * jspsych/src/utils/coordinates.js.
 *
 * Coordinate convention: "norm" / height units, as documented in
 * coordinates.js — 1 unit == canvas height in pixels.
 */

/**
 * Convert a target visual angle (in degrees) into an on-screen SIZE
 * expressed in this repo's height-unit ("norm") convention.
 *
 * Formula chain:
 *   sizeMm    = 2 * viewingDistanceMm * tan(dvaDeg_in_radians / 2)
 *   pxPerMm   = canvasWidthPx / screenWidthMm
 *   sizePx    = sizeMm * pxPerMm
 *   sizeNorm  = sizePx / canvasHeightPx
 *
 * @param {number} dvaDeg           - target visual angle, in degrees
 * @param {number} viewingDistanceMm - viewer distance from screen, in mm
 * @param {number} screenWidthMm     - physical screen width, in mm
 * @param {number} canvasWidthPx     - canvas width, in pixels
 * @param {number} canvasHeightPx    - canvas height, in pixels
 * @returns {number} size in height units (norm)
 */
function degToSizeNorm(
  dvaDeg,
  viewingDistanceMm,
  screenWidthMm,
  canvasWidthPx,
  canvasHeightPx
) {
  const dvaRad = (dvaDeg * Math.PI) / 180;
  const sizeMm = 2 * viewingDistanceMm * Math.tan(dvaRad / 2);
  const pxPerMm = canvasWidthPx / screenWidthMm;
  const sizePx = sizeMm * pxPerMm;
  return sizePx / canvasHeightPx;
}

/**
 * Inverse of degToSizeNorm: convert an on-screen size (height units) back
 * into the visual angle it subtends, in degrees. Used for logging/round-trip
 * verification.
 *
 * @param {number} sizeNorm          - size in height units (norm)
 * @param {number} viewingDistanceMm - viewer distance from screen, in mm
 * @param {number} screenWidthMm     - physical screen width, in mm
 * @param {number} canvasWidthPx     - canvas width, in pixels
 * @param {number} canvasHeightPx    - canvas height, in pixels
 * @returns {number} visual angle, in degrees
 */
function sizeNormToDeg(
  sizeNorm,
  viewingDistanceMm,
  screenWidthMm,
  canvasWidthPx,
  canvasHeightPx
) {
  const sizePx = sizeNorm * canvasHeightPx;
  const pxPerMm = canvasWidthPx / screenWidthMm;
  const sizeMm = sizePx / pxPerMm;
  const dvaRad = 2 * Math.atan(sizeMm / (2 * viewingDistanceMm));
  return (dvaRad * 180) / Math.PI;
}

/**
 * Convert a self-reported screen DIAGONAL (inches) into physical screen
 * WIDTH in mm, using the canvas aspect ratio to split the diagonal into
 * width/height components.
 *
 *   diagMm  = diagInches * 25.4
 *   aspect  = canvasWidthPx / canvasHeightPx
 *   widthMm = diagMm * aspect / sqrt(aspect^2 + 1)
 *
 * @param {number} diagInches    - self-reported screen diagonal, in inches
 * @param {number} canvasWidthPx  - canvas width, in pixels
 * @param {number} canvasHeightPx - canvas height, in pixels
 * @returns {number} physical screen width, in mm
 */
function diagonalInchesToWidthMm(diagInches, canvasWidthPx, canvasHeightPx) {
  const diagMm = diagInches * 25.4;
  const aspect = canvasWidthPx / canvasHeightPx;
  return (diagMm * aspect) / Math.sqrt(aspect * aspect + 1);
}

export { degToSizeNorm, sizeNormToDeg, diagonalInchesToWidthMm };
