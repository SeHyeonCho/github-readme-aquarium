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

The art source lives in the design repo (`design-src/tank3`). `npm run assets` re-exports it. All nine high-grade trait effects are final (12-18). An effect normally draws around the sprite; the ribbon eel's `body` template cuts the sprite into 1-cell slices instead. Lucky fish use a 12-frame shine strip per species, level and theme. The lucky ribbon eel cuts that whole strip into 1-cell slices that wave (`luckyBody`). The buddy shines from 100/200/300/500 contributions: its adult sprite in a lucky colour pair (picked from its look, never sharing a colour with it) between an under layer (glow ring) and an over layer (stars, sparkles, rainbow edge) kept per shape and tail in `buddyLucky.ts`; the exporter checks the stack against the design's picture. In the collection card a lucky fish that fits its 20x16 box swims in its lucky colours (`luckyStrip`); bigger ones stay still. The shine needs 7px of room around the body, so the cell shows the level as the gold star and dots.


Pixel art stays sharp when GitHub scales the picture up. The USER NOT FOUND and CHANGING THE WATER cards are stored as run-length pixels (`tools/export/rle.py`) and drawn as `<path>`s, so no browser can smooth them. Everything else is a PNG `<image>` with `image-rendering:pixelated` as the last value in the CSS: Chrome reads `optimizeSpeed` as smooth scaling, so it must not come after `pixelated`. Pre-scaled PNGs would also stay sharp in old Safari, but they would push the Worker past the free plan's 3 MB bundle limit. resvg doesn't know `pixelated`, so the preview tool renders with `imageRendering: 1` (nearest).
Motion is cell-snapped (`src/render/motion.ts`, design `tank3/snap.py`): the cruise is split into short legs that land on whole pixels and move with `steps()`, the bob alternates between 0 and 1 px, and any other single-timing translate animation is sampled and written out as `step-end` stops on whole pixels (opacity in 0.1 steps) when that takes 60 stops or fewer, otherwise a one-axis whole-pixel move gets `steps(cells)`. Effects are snapped once by the exporter with the design's own `snap.py`; bubbles, specks and effects whose numbers are filled in at render time go through the TypeScript port at render time (memoised per isolate). Both write the stops in the same compact form (timing `step-end` on the class). A sprite's top-left corner, not its centre, is what sits on the grid, so odd-sized sprites use half-pixel centres.

## Query parameters

| param | values | default |
|---|---|---|
| `username` | GitHub login | required |
| `theme` | `auto`, `day`, `night` | `auto` (by `tz`, 06:00–18:00 is day) |
| `tz` | IANA zone, e.g. `Asia/Seoul` | `UTC` |
| `scale` | `2`, `3`, `4` | `2` (496×272) |
| `pin` | `0,12,31:2,H1` (max 14) | none |
| `lucky` | `1`–`4`: show lucky fish up to this level | all levels |
