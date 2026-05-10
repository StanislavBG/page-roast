# Changelog

## 0.1.0 — 2026-05-09

Initial release.

- `roastPage()` programmatic API with `score`, `compare`, and `roast` modes
- `npx @bilkobibitkov/page-roast <url>` CLI
- SSRF-safe page fetcher with DNS rebinding protection, 5 MB limit, 5 max redirects, 15 s timeout
- Gemini-powered 100-point rubric: Hero, Social Proof, Clarity, Conversion Architecture
- Pretty-printed ASCII table + roast lines output with `picocolors`
- `--json` flag for pipe-friendly machine-readable output
- Dual ESM + CJS build via `tsup`
