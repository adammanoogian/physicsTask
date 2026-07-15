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
 *
 * ── SCEN-06: schema-driven path loading ─────────────────────────────────
 * Column template grammar: `path<n>_<entity>_<axis>`, e.g. `path0_objA_x`,
 * `path12_objB_y`. `<n>` is a non-negative integer trial index, `<entity>`
 * is any alphanumeric token identifying a moving object (not limited to
 * `objA`/`objB` — a single-entity scenario like Pendulum may ship only
 * `objA`, and future scenarios may ship more than two entities), `<axis>`
 * is `x` or `y`. `discoverPathSchema()` parses the CSV's own header row to
 * recover the trial indices present and, per trial, which entity tokens
 * exist — the loader never hardcodes `objA`/`objB` or a `<=80` trial count.
 *
 * Back-compat aliasing: for any trial where `objA`/`objB` are present (the
 * existing reduced_paths.csv / full_paths.csv schema), the returned
 * per-trial object ALSO exposes `ax`/`ay`/`bx`/`by` — the exact keys every
 * existing consumer (physics-trial.js precomputed mode, extractTrueEndpoints)
 * already reads. Single/N-entity designs additionally get a generic
 * `entities` view: `paths[n].entities = { objA: { x: [...], y: [...] }, ... }`.
 */

import { CONFIG } from '../config.js';

/**
 * Parse a CSV header's field names into a trial/entity schema descriptor.
 *
 * Column names follow the template `path<n>_<entity>_<axis>` (axis is `x`
 * or `y`). This is the schema-driven replacement for the old hardcoded
 * `for (n=0; n<=80; n++)` + literal `objA`/`objB` column templates
 * (SCEN-06 / Pitfall 10).
 *
 * @param {string[]} fieldNames - CSV header field names (PapaParse's
 *   `result.meta.fields`).
 * @returns {{trialIndices: number[], entitiesByTrial: Object.<number, string[]>}}
 *   `trialIndices` is the sorted list of trial indices present in the
 *   header. `entitiesByTrial[n]` is the sorted list of entity tokens
 *   present for trial `n` (e.g. `['objA', 'objB']` or just `['objA']`).
 */
export function discoverPathSchema(fieldNames) {
  const COLUMN_RE = /^path(\d+)_([A-Za-z0-9]+)_(x|y)$/;
  const trialEntitySets = new Map();

  for (const name of fieldNames || []) {
    const match = COLUMN_RE.exec(name);
    if (!match) continue;
    const n = Number(match[1]);
    const entity = match[2];
    if (!trialEntitySets.has(n)) {
      trialEntitySets.set(n, new Set());
    }
    trialEntitySets.get(n).add(entity);
  }

  const trialIndices = Array.from(trialEntitySets.keys()).sort((a, b) => a - b);
  /** @type {Object.<number, string[]>} */
  const entitiesByTrial = {};
  for (const n of trialIndices) {
    entitiesByTrial[n] = Array.from(trialEntitySets.get(n)).sort();
  }

  return { trialIndices, entitiesByTrial };
}

/**
 * Build one trial's path object from parsed CSV rows and its discovered
 * entity list.
 *
 * @param {Array<Object>} rows - Parsed CSV rows (PapaParse's `result.data`).
 * @param {number} n - Trial index.
 * @param {string[]} entities - Entity tokens present for this trial (from
 *   `discoverPathSchema().entitiesByTrial[n]`).
 * @returns {Object} Per-trial path object. Always has `entities: {token: {x,y}}`.
 *   When `objA`/`objB` are present, also has the back-compat `ax/ay/bx/by`
 *   aliases.
 */
function buildTrialPathObject(rows, n, entities) {
  /** @type {{entities: Object.<string, {x: number[], y: number[]}>}} */
  const trial = { entities: {} };

  for (const entity of entities) {
    trial.entities[entity] = {
      x: rows.map(row => row[`path${n}_${entity}_x`]),
      y: rows.map(row => row[`path${n}_${entity}_y`]),
    };
  }

  // Back-compat aliasing: objA -> a, objB -> b.
  if (trial.entities.objA) {
    trial.ax = trial.entities.objA.x;
    trial.ay = trial.entities.objA.y;
  }
  if (trial.entities.objB) {
    trial.bx = trial.entities.objB.x;
    trial.by = trial.entities.objB.y;
  }

  return trial;
}

/**
 * Build the full per-trial paths object from parsed CSV rows and a
 * discovered schema. Pure/hermetic — no fetch/network access — so it is
 * directly testable in bare Node.
 *
 * @param {Array<Object>} rows - Parsed CSV rows (PapaParse's `result.data`).
 * @param {{trialIndices: number[], entitiesByTrial: Object.<number, string[]>}} schema
 *   As returned by `discoverPathSchema()`.
 * @returns {Object.<number, Object>} Object indexed by trial index; each
 *   value is a per-trial path object (see `buildTrialPathObject`).
 */
export function buildPathsFromRows(rows, schema) {
  /** @type {Object.<number, Object>} */
  const paths = {};
  for (const n of schema.trialIndices) {
    paths[n] = buildTrialPathObject(rows, n, schema.entitiesByTrial[n]);
  }
  return paths;
}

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
 * The trial indices and per-trial entity list are discovered from the
 * CSV's own header row (see `discoverPathSchema`), not hardcoded. For the
 * existing two-entity (`objA`/`objB`) schema, each trial index n maps to
 * an object with four Float64 arrays — `{ ax, ay, bx, by }` — where each
 * array contains 300 values (one per animation frame); this shape is
 * byte-identical to the pre-SCEN-06 loader. Every trial's object also
 * exposes a generic `entities` view (`{ entities: { <token>: {x,y} } }`)
 * for single/N-entity designs. NaN entries are preserved — they represent
 * occluded frames.
 *
 * Column name template: `path<n>_<entity>_<axis>` (axis is `x` or `y`),
 * e.g. `path0_objA_x`, `path0_objA_y`, `path0_objB_x`, `path0_objB_y`.
 *
 * @param {string} csvUrl - URL of reduced_paths.csv relative to index.html.
 * @returns {Promise<Object.<number, Object>>}
 *   Object indexed by discovered trial index; each value is a path data
 *   object (see above).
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

  const schema = discoverPathSchema(result.meta && result.meta.fields);
  const paths = buildPathsFromRows(result.data, schema);

  // Validate first path length as a sanity check (schema-driven: uses
  // whichever trial/entity the header actually contains, not a hardcoded
  // trial 0 / objA).
  const firstTrial = schema.trialIndices[0];
  if (firstTrial !== undefined) {
    const firstEntity = schema.entitiesByTrial[firstTrial][0];
    const firstPathLen = paths[firstTrial].entities[firstEntity].x.length;
    if (firstPathLen !== CONFIG.NUM_FRAMES) {
      console.warn(
        `CSV loader: paths[${firstTrial}].entities.${firstEntity}.x.length === ${firstPathLen}, ` +
          `expected ${CONFIG.NUM_FRAMES}`
      );
    }

    // NaN values in the second entity's columns indicate occlusion frames —
    // verify they are preserved. Only checked when a back-compat "bx" alias
    // exists (i.e. an objB-bearing trial), preserving the original check's
    // exact semantics for the existing two-entity schema.
    // (dynamicTyping: true keeps empty cells as null; NaN strings parse to NaN.)
    if (paths[firstTrial].bx) {
      const hasNullOrNaN = paths[firstTrial].bx.some(
        v => v === null || (typeof v === 'number' && isNaN(v))
      );
      if (!hasNullOrNaN) {
        console.warn(
          `CSV loader: no null/NaN values found in paths[${firstTrial}].bx — ` +
            'occlusion frames may not have been preserved correctly.'
        );
      }
    }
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
 * The trial indices and per-trial entity list are discovered from the CSV's
 * own header row (see `discoverPathSchema`), not hardcoded. For the existing
 * two-entity (`objA`/`objB`) schema, each trial index n maps to an object
 * with four arrays — `{ ax, ay, bx, by }` — byte-identical to the
 * pre-SCEN-06 loader. Every trial's object also exposes a generic
 * `entities` view for single/N-entity designs.
 *
 * Column name template: `path<n>_<entity>_<axis>` (axis is `x` or `y`),
 * e.g. `path0_objA_x`, `path0_objA_y`, `path0_objB_x`, `path0_objB_y`.
 *
 * @param {string} csvUrl - URL of full_paths.csv relative to index.html.
 * @returns {Promise<Object.<number, Object>>}
 *   Object indexed by discovered trial index; each value is a path data
 *   object (see above).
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

  const schema = discoverPathSchema(result.meta && result.meta.fields);
  const fullPaths = buildPathsFromRows(result.data, schema);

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
