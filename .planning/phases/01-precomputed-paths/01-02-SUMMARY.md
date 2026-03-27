---
phase: 01-precomputed-paths
plan: 02
subsystem: data
tags: [papaparse, csv, es-modules, fetch-api, async]

# Dependency graph
requires:
  - phase: 01-precomputed-paths/01-01
    provides: config.js with PATHS_CSV_URL, METADATA_CSV_URL, NUM_FRAMES=300, NUM_TRIALS=81
provides:
  - loadPaths(csvUrl): parses reduced_paths.csv into paths[0..80] with {ax, ay, bx, by} arrays of 300 floats
  - loadMetadata(csvUrl): parses trial_metadata.csv into metadata[path_number] = {cueSizeA, cueSizeB}
  - loadAllTrialData(pathsUrl, metadataUrl): parallel convenience loader returning {paths, metadata}
affects:
  - 01-precomputed-paths/01-03 (physics trial plugin will call loadAllTrialData)
  - 01-precomputed-paths/01-04 (experiment orchestrator loads trial data at startup)
  - 01-precomputed-paths/01-05 (integration tests verify loader output)

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "PapaParse global reference (window.Papa) pattern for no-bundler ES module projects"
    - "Parallel Promise.all fetch for independent CSV resources"
    - "Warn-on-mismatch rather than throw for row counts (non-blocking validation)"
    - "Separate fetchText() helper for DRY error handling across multiple loaders"

key-files:
  created:
    - jspsych/src/utils/csv-loader.js
  modified: []

key-decisions:
  - "Reference Papa as global (not import) — PapaParse loaded via script tag in index.html per no-bundler constraint"
  - "Return metadata as object indexed by path_number for O(1) lookup rather than array"
  - "NaN/null occlusion frames preserved via dynamicTyping: true; validated with console.warn rather than throw to avoid crashing on valid occlusion-heavy paths"

patterns-established:
  - "fetchText() helper: wraps fetch with network error + HTTP status error messages including URL"
  - "Validation pattern: warn on row count mismatch, throw only on truly empty parse result"

# Metrics
duration: 3min
completed: 2026-03-27
---

# Phase 1 Plan 02: CSV Loader Summary

**PapaParse-based async loader building paths[0..80]/{ax,ay,bx,by}[300] and metadata[path_number]/{cueSizeA,cueSizeB} from reduced_paths.csv and trial_metadata.csv**

## Performance

- **Duration:** 3 min
- **Started:** 2026-03-27T09:28:13Z
- **Completed:** 2026-03-27T09:31:48Z
- **Tasks:** 1 completed
- **Files modified:** 1

## Accomplishments

- `loadPaths()` fetches and parses reduced_paths.csv; iterates n=0..80 building paths[n] with ax/ay/bx/by arrays from template-literal column names
- `loadMetadata()` fetches and parses trial_metadata.csv; indexes rows by path_number for O(1) lookup
- `loadAllTrialData()` fetches both CSVs in parallel via Promise.all and returns combined {paths, metadata}
- NaN/null occlusion frames preserved without conversion (dynamicTyping: true leaves them intact)
- Descriptive error messages include failing URL for fetch failures and HTTP status codes

## Task Commits

Each task was committed atomically:

1. **Task 1: Create CSV loader with path indexing and metadata parsing** - `38d69cc` (feat)

**Plan metadata:** (docs commit follows)

## Files Created/Modified

- `jspsych/src/utils/csv-loader.js` - loadPaths, loadMetadata, loadAllTrialData async functions; references Papa global

## Decisions Made

- Papa is referenced as a global (`Papa.parse`) not imported — this is the correct pattern for no-bundler projects where PapaParse is loaded via `<script>` tag in index.html. Import would fail in plain ES module context.
- Metadata returned as object indexed by path_number (`metadata[n]`) rather than an array to allow O(1) lookup by trial number without a find/search.
- Row-count mismatches trigger `console.warn` rather than `throw` — an off-by-one difference (e.g., 299 or 301 rows) should not crash the experiment; only zero rows is fatal.

## Deviations from Plan

None - plan executed exactly as written.

## Issues Encountered

None.

## User Setup Required

None - no external service configuration required.

## Next Phase Readiness

- csv-loader.js exports are ready for import by the physics trial plugin (01-03)
- CONFIG.PATHS_CSV_URL and CONFIG.METADATA_CSV_URL are the correct URLs to pass to loadAllTrialData
- PapaParse must remain loaded via script tag in index.html before any module that calls loadPaths/loadMetadata executes
- No blockers

---
*Phase: 01-precomputed-paths*
*Completed: 2026-03-27*
