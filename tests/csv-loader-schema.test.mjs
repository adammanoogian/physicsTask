/**
 * csv-loader-schema.test.mjs
 *
 * SCEN-06 lock: the CSV path loader is entity/column-driven (parses the
 * `path<n>_<entity>_<axis>` header template via `discoverPathSchema`),
 * not hardcoded to `objA`/`objB` or a `<=80` trial loop. This test proves:
 *   1. A synthetic single-entity design (Pendulum-shaped: only `objA`, no
 *      `objB`) loads successfully end-to-end through the public `loadPaths`
 *      API, including preserved null/NaN occlusion cells.
 *   2. The existing two-entity (`objA`/`objB`) schema still discovers both
 *      entities and still produces the byte-identical `ax/ay/bx/by`
 *      back-compat alias keys every existing consumer reads.
 *
 * csv-loader.js imports CONFIG from config.js, which reads
 * `window.innerWidth`/`window.innerHeight` at import time, and references
 * the global `Papa` (PapaParse, loaded via <script> tag in the browser —
 * not importable as-is in bare Node). Both are stubbed on `globalThis`
 * before the dynamic import, mirroring the pattern used in
 * tests/config-staircase.test.mjs. `fetch` is also stubbed so the public
 * `loadPaths` can be exercised hermetically against the on-disk fixture,
 * with no real network access.
 *
 * Usage:
 *   node --test tests/csv-loader-schema.test.mjs
 */

import { describe, it, before } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const FIXTURE_PATH = join(__dirname, 'fixtures', 'single_entity_paths.csv');

/**
 * Minimal hand-rolled header-CSV parser standing in for PapaParse's
 * `Papa.parse(text, { header: true, dynamicTyping: true, skipEmptyLines: true })`.
 * Empty cells parse to `null` (matching csv-loader.js's own documented
 * "dynamicTyping: true keeps empty cells as null" behavior); non-empty
 * cells parse as Number.
 *
 * @param {string} text - Raw CSV text.
 * @returns {{data: Array<Object>, meta: {fields: string[]}}} PapaParse-shaped result.
 */
function parseCsvStub(text) {
  const lines = text.split(/\r?\n/).filter(line => line.length > 0);
  const fields = lines[0].split(',');
  const data = lines.slice(1).map(line => {
    const cells = line.split(',');
    const row = {};
    fields.forEach((field, i) => {
      const raw = cells[i];
      row[field] = raw === undefined || raw === '' ? null : Number(raw);
    });
    return row;
  });
  return { data, meta: { fields } };
}

let discoverPathSchema, buildPathsFromRows, loadPaths;

before(async () => {
  if (typeof globalThis.window === 'undefined') {
    globalThis.window = { innerWidth: 1920, innerHeight: 1080 };
  }
  globalThis.Papa = { parse: (text) => parseCsvStub(text) };
  globalThis.fetch = async () => ({
    ok: true,
    status: 200,
    statusText: 'OK',
    text: async () => readFileSync(FIXTURE_PATH, 'utf8'),
  });

  ({ discoverPathSchema, buildPathsFromRows, loadPaths } =
    await import('../jspsych/src/utils/csv-loader.js'));
});

describe('discoverPathSchema — single-entity (Pendulum-shaped) header', () => {
  it('discovers trial indices [0, 1] and entity token objA only, no objB', () => {
    const schema = discoverPathSchema([
      'path0_objA_x', 'path0_objA_y',
      'path1_objA_x', 'path1_objA_y',
    ]);
    assert.deepEqual(schema.trialIndices, [0, 1]);
    assert.deepEqual(schema.entitiesByTrial[0], ['objA']);
    assert.deepEqual(schema.entitiesByTrial[1], ['objA']);
    assert.ok(!schema.entitiesByTrial[0].includes('objB'));
    assert.ok(!schema.entitiesByTrial[1].includes('objB'));
  });
});

describe('discoverPathSchema — 2-entity (objA/objB) regression', () => {
  it('still discovers both entities for a header containing objA and objB', () => {
    const schema = discoverPathSchema([
      'path0_objA_x', 'path0_objA_y', 'path0_objB_x', 'path0_objB_y',
    ]);
    assert.deepEqual(schema.trialIndices, [0]);
    assert.deepEqual(schema.entitiesByTrial[0], ['objA', 'objB']);
  });

  it('buildPathsFromRows still yields the byte-identical ax/ay/bx/by alias keys', () => {
    const schema = { trialIndices: [0], entitiesByTrial: { 0: ['objA', 'objB'] } };
    const rows = [
      { path0_objA_x: 0.1, path0_objA_y: 0.2, path0_objB_x: 0.3, path0_objB_y: 0.4 },
      { path0_objA_x: 0.11, path0_objA_y: 0.21, path0_objB_x: null, path0_objB_y: NaN },
    ];
    const paths = buildPathsFromRows(rows, schema);

    assert.deepEqual(paths[0].ax, [0.1, 0.11]);
    assert.deepEqual(paths[0].ay, [0.2, 0.21]);
    assert.deepEqual(paths[0].bx, [0.3, null]);
    assert.ok(Number.isNaN(paths[0].by[1]));

    // Generic entities view is also present alongside the aliases.
    assert.deepEqual(paths[0].entities.objA.x, [0.1, 0.11]);
    assert.deepEqual(paths[0].entities.objB.x, [0.3, null]);
  });
});

describe('loadPaths — synthetic single-entity CSV (no objB anywhere)', () => {
  it('resolves without throwing and preserves the discovered single-entity shape', async () => {
    const paths = await loadPaths('fixture://single_entity_paths.csv');

    assert.deepEqual(Object.keys(paths).map(Number).sort(), [0, 1]);

    // No objA/objB alias keys should appear — this design has no objB.
    assert.equal(paths[0].bx, undefined);
    assert.equal(paths[0].by, undefined);

    // Generic entities view holds the single entity's data.
    assert.deepEqual(paths[0].entities.objA.x, [0.1, 0.15, 0.2]);
    assert.deepEqual(paths[0].entities.objA.y, [0.2, 0.25, 0.3]);
    assert.deepEqual(paths[1].entities.objA.x, [0.5, null, 0.55]);

    // Blank cell (row 2, path1_objA_x) preserved as null — occlusion frame
    // is not silently dropped or coerced to a number.
    assert.equal(paths[1].entities.objA.x[1], null);
  });
});
