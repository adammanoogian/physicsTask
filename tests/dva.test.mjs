/**
 * dva.test.mjs
 *
 * Node.js unit tests for degrees-of-visual-angle (DVA) <-> height-unit
 * conversion utilities.
 *
 * Usage:
 *   node --test tests/dva.test.mjs
 *   node --test tests/       (runs alongside all other test files)
 */

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  degToSizeNorm,
  sizeNormToDeg,
  diagonalInchesToWidthMm,
} from '../jspsych/src/utils/dva.js';

const TOL = 1e-9;

// A representative "laptop-ish" display/viewing setup used across cases.
const VIEWING_DISTANCE_MM = 600;
const SCREEN_WIDTH_MM = 340;
const CANVAS_WIDTH_PX = 1920;
const CANVAS_HEIGHT_PX = 1080;

describe('degToSizeNorm / sizeNormToDeg round-trip', () => {
  for (const dva of [1, 5, 14.5]) {
    it(`round-trips dva=${dva} through sizeNormToDeg`, () => {
      const sizeNorm = degToSizeNorm(
        dva,
        VIEWING_DISTANCE_MM,
        SCREEN_WIDTH_MM,
        CANVAS_WIDTH_PX,
        CANVAS_HEIGHT_PX
      );
      const roundTripDva = sizeNormToDeg(
        sizeNorm,
        VIEWING_DISTANCE_MM,
        SCREEN_WIDTH_MM,
        CANVAS_WIDTH_PX,
        CANVAS_HEIGHT_PX
      );
      assert.ok(
        Math.abs(roundTripDva - dva) < TOL,
        `expected ${roundTripDva} to be within ${TOL} of ${dva}`
      );
    });
  }
});

describe('degToSizeNorm formula behavior', () => {
  it('matches the explicit formula chain for a known input', () => {
    const dvaDeg = 14.5;
    const sizeMm = 2 * VIEWING_DISTANCE_MM * Math.tan((dvaDeg * Math.PI) / 180 / 2);
    const pxPerMm = CANVAS_WIDTH_PX / SCREEN_WIDTH_MM;
    const sizePx = sizeMm * pxPerMm;
    const expectedSizeNorm = sizePx / CANVAS_HEIGHT_PX;

    const actual = degToSizeNorm(
      dvaDeg,
      VIEWING_DISTANCE_MM,
      SCREEN_WIDTH_MM,
      CANVAS_WIDTH_PX,
      CANVAS_HEIGHT_PX
    );

    assert.ok(
      Math.abs(actual - expectedSizeNorm) < TOL,
      `expected ${actual} to equal ${expectedSizeNorm}`
    );
  });

  it('yields a larger physical size for a larger viewing distance (same dva)', () => {
    const dvaDeg = 14.5;
    const nearSize = degToSizeNorm(
      dvaDeg,
      400,
      SCREEN_WIDTH_MM,
      CANVAS_WIDTH_PX,
      CANVAS_HEIGHT_PX
    );
    const farSize = degToSizeNorm(
      dvaDeg,
      1200,
      SCREEN_WIDTH_MM,
      CANVAS_WIDTH_PX,
      CANVAS_HEIGHT_PX
    );
    assert.ok(
      farSize > nearSize,
      `expected farSize (${farSize}) > nearSize (${nearSize})`
    );
  });
});

describe('diagonalInchesToWidthMm', () => {
  it('produces a plausible physical width for a 24" 16:9 monitor', () => {
    const widthMm = diagonalInchesToWidthMm(24, 1920, 1080);
    // A 24" 16:9 monitor is physically ~531mm wide (widely known reference value).
    assert.ok(
      widthMm > 500 && widthMm < 560,
      `expected widthMm (${widthMm}) to be a plausible 24" 16:9 width`
    );
  });

  it('reconstructs a consistent 16:9 width/height ratio from the diagonal', () => {
    const diagInches = 24;
    const canvasWidthPx = 1920;
    const canvasHeightPx = 1080;
    const widthMm = diagonalInchesToWidthMm(diagInches, canvasWidthPx, canvasHeightPx);

    const aspect = canvasWidthPx / canvasHeightPx;
    const heightMm = widthMm / aspect;
    const diagMm = Math.sqrt(widthMm * widthMm + heightMm * heightMm);
    const expectedDiagMm = diagInches * 25.4;

    assert.ok(
      Math.abs(diagMm - expectedDiagMm) < TOL,
      `expected reconstructed diagonal (${diagMm}) to equal ${expectedDiagMm}`
    );
  });
});
