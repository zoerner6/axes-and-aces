# Gold Standard QA: Axes & Aces

Standard: `C:\Users\zoern\OneDrive\Gold Standard Web\Gold Standard QA\GOLD-STANDARD-QA.md`.

## Layer 1 (runs on every commit and push)

`npm run check`, run by `.githooks/pre-commit` (enabled with `git config core.hooksPath .githooks`) and by
`.github/workflows/check.yml`:

- `test:coverage`: Node's test runner over `tests/*.test.mjs`, coverage measured on `netlify/functions/**`.
  Floors: lines 95%, branches 90%, functions 90%. Floors only go up.
  - `tests/filter.test.mjs`: the leaderboard word filter (names that must pass and names that must be refused).
  - `tests/functions.test.mjs`: add-score, get-scores, report-score and the mailer, with a stand-in database.
  - `tests/game.test.mjs`: every script in `dev/game.html` parses; the leaderboard's Report and Hide code runs.
- `audit:prod`: `npm audit` on shipped packages.
- `audit:secrets`: secretlint over the repo.

Not yet: mutation testing (`check:nightly`), types and lint. The game itself is one large HTML file; its screens are
checked with `dev/gen/audit.js` and by hand.

## Layers 2 and 3

The `gsw-quality` skill, run in a fresh session before each release.
