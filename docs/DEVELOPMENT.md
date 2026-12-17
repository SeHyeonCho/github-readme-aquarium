# Development

Cloudflare Worker (Hono + TypeScript). No database: every request reads the user's public GitHub data with one token, computes the tank, and returns an animated SVG. Workers Cache sits in front of the Worker (`wrangler.jsonc` → `cache.enabled`).

## Layout

```
src/
  github/    GraphQL queries and the fetch client -> GitHubSnapshot (the only I/O)
  engine/    pure functions: calendar, gacha, achievements, buddy, events, slots -> AquariumState
  render/    strings only: aquarium card, collection card, notices
  routes/    /aquarium, /collection, /pick, /pick.js, /healthz
  assets/generated/   sprites and backgrounds as base64 PNG (built, committed)
  content/   species, achievements, rules (append-only ids)
tools/
  export/export_assets.py   rebuilds src/assets/generated from the Python art source
  preview.ts                renders the test fixtures to SVG + PNG
test/
  unit/  routes/  golden/   vitest; golden/ holds the engine state per fixture
```

## Run locally

```sh
npm install
cp .dev.vars.example .dev.vars   # put a fine-grained GitHub token here (public read only)
npm run dev                      # http://localhost:8787/aquarium?username=<login>
```

Without a token the image routes answer with the "temporarily unavailable" picture (HTTP 200, 5 min cache). `.dev.vars` is gitignored. In production the token is a Worker secret (`wrangler secret put GITHUB_TOKEN`); it never goes into code, config or logs.

## Checks

```sh
npm run typecheck
npm test                 # engine, SVG, client and route tests
npm run preview -- out/  # fixture pictures + CPU timing on the heaviest fixture
```

If an engine change moves a golden file, that is a rule change for every existing user: bump `RULES_VERSION` in `src/content/rules.ts` on purpose, or fix the change.

## Assets

The art source lives in the design repo (`design-src/tank3`). `npm run assets` re-exports it. Effects for seven high-grade species are still undecided: they carry `"status":"pending"` in `src/assets/generated/effects.ts`, and each one is a single entry that the exporter can replace without touching the renderer.

## Query parameters

| param | values | default |
|---|---|---|
| `username` | GitHub login | required |
| `theme` | `auto`, `day`, `night` | `auto` (by `tz`, 06:00–18:00 is day) |
| `tz` | IANA zone, e.g. `Asia/Seoul` | `UTC` |
| `scale` | `2`, `3`, `4` | `2` (496×272) |
| `pin` | `0,12,31:2,H1` (max 14) | none |
| `lucky` | `1`–`4`: show lucky fish up to this level | all levels |
