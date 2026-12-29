# CIN & LLPIN Checker

A responsive, privacy-first tool to validate and decode Indian business identifiers in bulk. Paste one CIN or LLPIN per line, or import a CSV/TXT file, and check up to 10,000 entries at once.

## Run locally

No third-party libraries, API credentials, or database required.

```sh
npm start
```

Open http://localhost:4173. Alternatively, run `npm run build` and open `dist/index.html` directly in your browser. The built standalone file works offline.

```sh
npm test
npm run build
```

## What it does

- CIN: validates length and each of the six segments, decodes listing status, state, incorporation year and company type, retaining industry and registration codes.
- LLPIN: validates the three letters, hyphen, and four digits; displays non-encoded fields explicitly.
- Reports multiple independent errors for malformed identifiers without blocking other rows. CIN-like entries with internal spaces or separators retain CIN-specific diagnostics without silently repairing the submitted characters.
- Preserves line numbers and flags repeated normalized inputs, with separate unique-entry and row counts.
- Recognizes common adjacent identifier shapes (PAN, GSTIN, FCRN, DIN) without claiming to validate them.
- Highlights invalid CIN segments and removes common invisible copy-paste marks.
- Shows batch statistics, result filters, line/error search, and pagination. Copy, CSV and JSON export include all matching rows across pages.
- Imports TXT lists or CSV files with one identifier column (CIN, LLPIN, Identifier); ambiguous files are rejected. CSV source files can be up to 20 MiB, while the extracted list is limited to 10,000 nonblank entries and 1,000,000 characters. Other CSV columns are not retained. A successful import replaces the list and clears old results; a failed import preserves them.
- Supports desktop and mobile layouts, a line-numbered editor, illustrative sample lists, explicit trim/uppercase/deduplicate controls, keyboard navigation and status feedback.
- Checks everything locally; no identifier submissions, tracking scripts, API calls, or storage.

## Architecture

```
Textarea / CSV or TXT import (one identifier per line)
        |
        v
checkBatch (input limits + line splitting)
        |
        v
decodeIdentifier (format + segment validation)
        |                 |
        |                 +-- codes.js: state and type maps
        v
Structured results + field-specific errors
        |
        +-- app.js: DOM rendering, filters, pagination, CSV export
        +-- Node unit tests: pure validation logic
```

The parser is independent of the DOM and can be tested without a browser. The UI renders user input as text rather than HTML. Pagination renders at most 100 rows at once to avoid a large DOM. A small static architecture was chosen because the task is a deterministic format decoder: a backend or live API would add complexity, latency, and privacy risk without improving the supported decoding.

## Hosting

The recommended deployment is Vercel Hobby. Import this repository in Vercel, select the **Other** framework preset, and use the repository root. The checked-in `vercel.json` uses these settings:

| Setting | Value |
|---|---|
| Install command | `npm ci --ignore-scripts --no-audit --no-fund` |
| Build command | `npm test && npm run build` |
| Output directory | `dist` |

The production build runs the automated tests before deployment. Only the generated `dist/` directory is served by the deployed site; source code, tests and documentation are not deployed as public website files. No environment variables or server-side services are required. The generated build is ignored by Git because it is reproducible from source.

The site can also run on GitHub Pages, Netlify or other static hosts. For GitHub Pages, publish the repository root; the original HTML uses relative assets and modules.

## Interface design

The responsive interface adapts the revised Google Stitch tactile developer-ledger design into local HTML and CSS. The generated view was corrected to require eight-character LLPINs (including the hyphen), preserve listing status as its own decoded field, and count duplicates separately because they overlap valid and invalid rows. The imported design uses a rounded-card workspace, line-numbered editor and color-coded segments. Its generated validator, speculative auto-fixes, external CSS/fonts and mock results were not adopted: the tested decoder remains the sole source of results. Export controls sit below the results, not over them, and respect search and filters.

## Research and limitations

[Research notes and source links](docs/research.md) document the mappings and decisions. "Valid" means a supported, plausible identifier format; it does not mean an entity is registered, active, compliant, or verified by MCA. LLPIN does not encode state or incorporation year.

## Project structure

- `index.html`, `styles.css`: accessible responsive interface.
- `src/codes.js`: documented state and company-type mappings.
- `src/identifier.js`: pure decoder, batch checks and CSV export.
- `src/app.js`: browser interaction and rendering.
- `tests/identifier.test.js`: decoder and batch regression tests.
- `tests/build.test.js`: standalone build, security-hash and simulated browser interaction tests.
- `scripts/build.mjs`: dependency-free standalone HTML build.
- `docs/research.md`: validation sources and scope.
- `vercel.json`: repeatable Vercel install, test and build configuration.
