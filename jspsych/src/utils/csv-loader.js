/**
 * CSV loading utilities for the Physics Prediction Task.
 *
 * Parses reduced_paths.csv and trial_metadata.csv into indexed JavaScript
 * data structures ready for the physics trial plugin.
 *
 * PapaParse dependency: loaded via <script> tag in index.html and available
 * as the global `Papa`. Do NOT import it here — this is a no-bundler project.
 *
 * Coordinate system: PsychoPy "height" units (origin = screen centre, y+ up,
 * 1 unit = screen height). NaN values in path arrays represent occlusion
 * frames where a ball is hidden; they are preserved as-is.
 */

import { CONFIG } from '../config.js';

/**
 * Fetch a URL as text and throw a descriptive error on failure.
 *
 * @param {string} url - Resource URL to fetch.
 * @returns {Promise<string>} Raw response body text.
 * @throws {Error} If the network request fails or the server returns a non-OK status.
 */
async function fetchText(url) {
  let response;
  try {
    response = await fetch(url);
  } catch (err) {
    throw new Error(`CSV loader: network error fetching "${url}": ${err.message}`);
  }
  if (!response.ok) {
    throw new Error(
      `CSV loader: HTTP ${response.status} ${response.statusText} fetching "${url}"`
    );
  }
  return response.text();
}

/**
 * Load and parse reduced_paths.csv into a per-trial path object.
 *
 * Each trial index n (0–80) maps to an object with four Float64 arrays:
 *   { ax, ay, bx, by }
 * where each array contains 300 values (one per animation frame).
 * NaN entries are preserved — they represent occluded frames.
 *
 * Expected column names in the CSV:
 *   path<n>_objA_x, path<n>_objA_y, path<n>_objB_x, path<n>_objB_y
 *
 * @param {string} csvUrl - URL of reduced_paths.csv relative to index.html.
 * @returns {Promise<Object.<number, {ax: number[], ay: number[], bx: number[], by: number[]}>>}
 *   Object indexed 0–80; each value is a path data object with 300-element arrays.
 * @throws {Error} On fetch failure, empty parse result, or row-count mismatch.
 */
export async function loadPaths(csvUrl) {
  const text = await fetchText(csvUrl);

  const result = Papa.parse(text, {
    header: true,
    dynamicTyping: true,
    skipEmptyLines: true,
  });

  if (!result.data || result.data.length === 0) {
    throw new Error(`CSV loader: parsed 0 rows from "${csvUrl}" — file may be empty or malformed`);
  }

  const rowCount = result.data.length;
  if (rowCount !== CONFIG.NUM_FRAMES) {
    console.warn(
      `CSV loader: expected ${CONFIG.NUM_FRAMES} rows in paths CSV but found ${rowCount}. ` +
        `Proceeding with ${rowCount} frames.`
    );
  }

  /** @type {Object.<number, {ax: number[], ay: number[], bx: number[], by: number[]}>} */
  const paths = {};

  for (let n = 0; n <= 80; n++) {
    paths[n] = {
      ax: result.data.map(row => row[`path${n}_objA_x`]),
      ay: result.data.map(row => row[`path${n}_objA_y`]),
      bx: result.data.map(row => row[`path${n}_objB_x`]),
      by: result.data.map(row => row[`path${n}_objB_y`]),
    };
  }

  // Validate first path length as a sanity check.
  const firstPathLen = paths[0].ax.length;
  if (firstPathLen !== CONFIG.NUM_FRAMES) {
    console.warn(
      `CSV loader: paths[0].ax.length === ${firstPathLen}, expected ${CONFIG.NUM_FRAMES}`
    );
  }

  // NaN values in bx/by indicate occlusion frames — verify they are preserved.
  // (dynamicTyping: true keeps empty cells as null; NaN strings parse to NaN.)
  const hasNullOrNaN = paths[0].bx.some(v => v === null || (typeof v === 'number' && isNaN(v)));
  if (!hasNullOrNaN) {
    console.warn(
      'CSV loader: no null/NaN values found in paths[0].bx — ' +
        'occlusion frames may not have been preserved correctly.'
    );
  }

  return paths;
}

/**
 * Load and parse trial_metadata.csv into an indexed metadata object.
 *
 * Returns an object indexed by path_number (0–80):
 *   metadata[n] = { cueSizeA: number, cueSizeB: number }
 *
 * @param {string} csvUrl - URL of trial_metadata.csv relative to index.html.
 * @returns {Promise<Object.<number, {cueSizeA: number, cueSizeB: number}>>}
 *   Object indexed by path_number; each value has cueSizeA and cueSizeB.
 * @throws {Error} On fetch failure, empty parse result, or trial-count mismatch.
 */
export async function loadMetadata(csvUrl) {
  const text = await fetchText(csvUrl);

  const result = Papa.parse(text, {
    header: true,
    dynamicTyping: true,
    skipEmptyLines: true,
  });

  if (!result.data || result.data.length === 0) {
    throw new Error(
      `CSV loader: parsed 0 rows from "${csvUrl}" — file may be empty or malformed`
    );
  }

  const rowCount = result.data.length;
  if (rowCount !== CONFIG.NUM_TRIALS) {
    console.warn(
      `CSV loader: expected ${CONFIG.NUM_TRIALS} rows in metadata CSV but found ${rowCount}.`
    );
  }

  /** @type {Object.<number, {cueSizeA: number, cueSizeB: number}>} */
  const metadata = {};

  for (const row of result.data) {
    const n = row['path_number'];
    if (n === null || n === undefined) {
      console.warn('CSV loader: metadata row missing path_number, skipping:', row);
      continue;
    }

    // ── Phase 5: parse feedback_bias with safe Number coercion ─────────────
    // Default = CONFIG.FEEDBACK.default_bias when column missing/blank.
    // Non-numeric values (e.g., locale-mangled decimals) log a warning and
    // fall back to default_bias.
    const rawBias = row['feedback_bias'];
    let bias;
    if (rawBias === null || rawBias === undefined || rawBias === '') {
      bias = CONFIG.FEEDBACK.default_bias;
    } else {
      const coerced = Number(rawBias);
      if (Number.isFinite(coerced)) {
        bias = coerced;
      } else {
        console.warn(
          `CSV loader: feedback_bias "${rawBias}" not numeric for path ${n}; ` +
            `defaulting to ${CONFIG.FEEDBACK.default_bias}`
        );
        bias = CONFIG.FEEDBACK.default_bias;
      }
    }

    metadata[n] = {
      cueSizeA:      row['cueSizeA'],
      cueSizeB:      row['cueSizeB'],
      feedbackBias:  bias,
      block_type:    row['block_type']    ?? 'michotte',
      michotte_angle: row['michotte_angle'] ?? null,
      speed_factor:  row['speed_factor']  ?? 1.0,
      overlap:       row['overlap']       ?? 1.0,
      egress:        row['egress']        ?? 0.0,
      temporal:      row['temporal']      ?? 0,
      mass:          row['mass']          ?? 1.0,
      size:          row['size']          ?? 1.0,
    };
  }

  const entryCount = Object.keys(metadata).length;
  if (entryCount !== CONFIG.NUM_TRIALS) {
    console.warn(
      `CSV loader: built ${entryCount} metadata entries, expected ${CONFIG.NUM_TRIALS}`
    );
  }

  return metadata;
}

/**
 * Convenience loader: fetches both CSVs in parallel and returns combined data.
 *
 * @param {string} pathsUrl    - URL of reduced_paths.csv.
 * @param {string} metadataUrl - URL of trial_metadata.csv.
 * @returns {Promise<{
 *   paths: Object.<number, {ax: number[], ay: number[], bx: number[], by: number[]}>,
 *   metadata: Object.<number, {cueSizeA: number, cueSizeB: number}>
 * }>} Combined trial data.
 * @throws {Error} If either fetch or parse fails.
 */
export async function loadAllTrialData(pathsUrl, metadataUrl) {
  const [paths, metadata] = await Promise.all([
    loadPaths(pathsUrl),
    loadMetadata(metadataUrl),
  ]);
  return { paths, metadata };
}

/**
 * Load and parse full_paths.csv into a per-trial path object.
 *
 * Full paths contain complete (unoccluded) trajectories — Ball B is visible for
 * all frames, so the last row gives the true landing endpoint. Row count is
 * typically 120 (not 300) and is NOT validated against CONFIG.NUM_FRAMES.
 *
 * Each trial index n (0–80) maps to an object with four arrays:
 *   { ax, ay, bx, by }
 *
 * Expected column names in the CSV:
 *   path<n>_objA_x, path<n>_objA_y, path<n>_objB_x, path<n>_objB_y
 *
 * @param {string} csvUrl - URL of full_paths.csv relative to index.html.
 * @returns {Promise<Object.<number, {ax: number[], ay: number[], bx: number[], by: number[]}>>}
 *   Object indexed 0–80; each value is a path data object.
 * @throws {Error} On fetch failure or empty parse result.
 */
export async function loadFullPaths(csvUrl) {
  const text = await fetchText(csvUrl);

  const result = Papa.parse(text, {
    header: true,
    dynamicTyping: true,
    skipEmptyLines: true,
  });

  if (!result.data || result.data.length === 0) {
    throw new Error(
      `CSV loader: parsed 0 rows from "${csvUrl}" — file may be empty or malformed`
    );
  }

  /** @type {Object.<number, {ax: number[], ay: number[], bx: number[], by: number[]}>} */
  const fullPaths = {};

  for (let n = 0; n <= 80; n++) {
    fullPaths[n] = {
      ax: result.data.map(row => row[`path${n}_objA_x`]),
      ay: result.data.map(row => row[`path${n}_objA_y`]),
      bx: result.data.map(row => row[`path${n}_objB_x`]),
      by: result.data.map(row => row[`path${n}_objB_y`]),
    };
  }

  return fullPaths;
}

/**
 * Extract the true landing endpoint of Ball B for each trial from full path data.
 *
 * Finds the last row where Ball B position is non-NaN and non-null — this is
 * the true endpoint (where it actually lands, before any occlusion).
 *
 * @param {Object.<number, {ax: number[], ay: number[], bx: number[], by: number[]}>} fullPaths
 *   Full path data as returned by loadFullPaths().
 * @param {number} numTrials - Number of trials (e.g. CONFIG.NUM_TRIALS = 81).
 * @returns {Array<{x: number, y: number}>}
 *   Array indexed by trial number (0 to numTrials-1); each value is { x, y }
 *   in PsychoPy height units. Falls back to { x: 0, y: 0 } if all values are NaN.
 */
export function extractTrueEndpoints(fullPaths, numTrials) {
  const endpoints = [];

  for (let n = 0; n < numTrials; n++) {
    const trial = fullPaths[n];
    let endpoint = { x: 0, y: 0 };

    if (trial && trial.bx && trial.by) {
      for (let f = trial.bx.length - 1; f >= 0; f--) {
        const bx = trial.bx[f];
        const by = trial.by[f];
        if (bx !== null && bx !== undefined && !isNaN(bx) &&
            by !== null && by !== undefined && !isNaN(by)) {
          endpoint = { x: bx, y: by };
          break;
        }
      }
    }

    endpoints.push(endpoint);
  }

  return endpoints;
}
