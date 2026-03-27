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
    metadata[n] = {
      cueSizeA: row['cueSizeA'],
      cueSizeB: row['cueSizeB'],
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
