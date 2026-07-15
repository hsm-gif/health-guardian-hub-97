# RTL Visual Regression Tests

Playwright-based visual regression suite that captures each public page in
Arabic / RTL mode and diffs against baselines.

## Layout

- `routes.ts` — list of public routes to snapshot.
- `capture.mjs` — captures screenshots into `screenshots/current/`.
- `compare.mjs` — pixel-diffs `current/` against `baseline/` and writes diffs to `diff/`.
- `run.mjs` — capture + compare in one shot; exits non-zero on regression.
- `screenshots/baseline/` — committed reference images (create by promoting `current/`).
- `screenshots/current/` — latest run (gitignored).
- `screenshots/diff/` — pixel diffs of failing routes (gitignored).

## Usage

```bash
# 1. Dev server must be running on http://localhost:8080

# First-time: capture and promote as baseline
node tests/visual-rtl/capture.mjs
cp -r tests/visual-rtl/screenshots/current/* tests/visual-rtl/screenshots/baseline/

# Regression check
node tests/visual-rtl/run.mjs
```

Every route is loaded with `localStorage.lang = "ar"` so the app boots in RTL.
The script asserts `document.documentElement.dir === "rtl"` before each capture
and fails fast if a page renders LTR.

Tuning: adjust `THRESHOLD` (per-pixel sensitivity) and `MAX_DIFF_RATIO`
(allowed ratio of changed pixels per page) in `compare.mjs`.
