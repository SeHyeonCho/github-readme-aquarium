# Development

Cloudflare Worker (Hono + TypeScript). No database: every request reads the user's public GitHub data with one token, computes the tank, and returns an animated SVG. The last good answer per user stays in Workers KV for 30 days, only for when GitHub doesn't answer. Workers Cache sits in front of the Worker (`wrangler.jsonc` → `cache.enabled`).

## Layout

```
src/
  github/    GraphQL queries and the fetch client -> GitHubSnapshot, and the last copy in KV (the only I/O)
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
cp .dev.vars.example .dev.vars   # put a classic GitHub token with no scopes here
npm run dev                      # http://localhost:8787/aquarium?username=<login>
```

`wrangler dev` keeps its own local KV. Without a token the image routes answer with the "temporarily unavailable" picture (HTTP 200, 5 min cache). `.dev.vars` is gitignored. In production the token is a Worker secret (`wrangler secret put GITHUB_TOKEN`); it never goes into code, config or logs. Use a classic token: some of the GraphQL queries refuse fine-grained ones.

## GitHub limits and failures

- One picture costs 3 to 6 GraphQL requests, and all users share the token's 5,000 points per hour. `reuseSnapshots` (`src/routes/common.ts`) keeps one person's data in the Worker instance's memory for 10 minutes, so opening `/pick` and pressing preview a few times usually costs one lookup. It is best effort: another instance starts empty.
- When GitHub returns an error only for values that decorate the tank (followers, organizations, stars and languages, reviews in the last year), the tank is drawn without them and cached for 5 minutes. An error in anything that decides which fish a user owns counts as GitHub being down.
- When GitHub is down, out of budget or refuses the token, the tank is drawn from that user's last copy (`src/github/copies.ts`, KV binding `SNAPSHOTS`) as of the day it was taken, and cached for 5 minutes. Pictures use the copy after 2.5 seconds without an answer, because GitHub's image proxy doesn't wait much longer. Only a user without a copy sees CHANGING THE WATER.
- A copy is the `GitHubSnapshot`, 5 to 30 KB: daily contribution counts, totals, achievement dates, top languages and the names of other people's public repositories they contributed to. It is written when the contribution total moved and the last copy is an hour old, or once a week, and KV drops it 30 days after the last write. The free plan allows 1,000 KV writes a day; past that, the picture is still drawn and only the copy is skipped.
- The log line keeps the real reason in `result` (`outage`, `rate_limited`, `token_invalid`, `slow`) and adds `copy` with the copy's date, so a dead token still shows up in the logs while the tanks look fine.

## /pick script

The page loads `/pick.js?v=<hash of the script>`. Browsers keep that version for a day; a new script gets a new address, so a page never runs an older script. The script reads the visitor's time zone and adds `tz` to the preview and the README line. That line can be the tank or the collection card, as Markdown or as a `<picture>` that follows GitHub's dark mode.

## Achievement progress

`/pick` shows how far each achievement is. `achievementProgress` (`src/engine/achievements.ts`) counts from the same snapshot as the judges, and only `/pick` calls it, so the image routes don't pay for it. A new achievement needs a judge, a count there and a line in `COUNTING` (`src/content/achievements.ts`); a test fails when the count and the judge disagree. Secret achievements have no `COUNTING` line: the page only says how many of them are done until they are unlocked.

## Checks

```sh
npm run typecheck
npm test                 # engine, SVG, client and route tests
npm run preview -- out/  # fixture pictures + CPU timing on the heaviest fixture
```

GitHub Actions runs the type check and the tests on every push and pull request (`.github/workflows/test.yml`). It doesn't hold back a deploy: Cloudflare Workers Builds deploys `main` on its own.

If an engine change moves a golden file, that is a rule change for every existing user: bump `RULES_VERSION` in `src/content/rules.ts` on purpose, or fix the change.

## Adding a species

Append it at the end of the list (`SPECIES_ADDED` in the art source's `tank3/additions.py`, then `npm run assets`). A new ★ or ★★ species also needs the day it goes live in `ADDED_ON` (`src/content/species.ts`): pulls up to and including that day keep choosing from the older species, so nobody loses a fish or a lucky level, and pulls after it can land on the new one. A test fails if the date is missing. ★★★ and Legendary species come from achievements and don't need one. The Korean name comes with the art; add the English one to `src/content/names.ts`, which `/pick` uses.

## Adding a holiday fish

Add a round to `EVENTS` (`src/content/events.ts`) before its first day, with the year, the dates and the fish. Lunar holidays move, so every round has its own dates. Append the fish to `EVENT_FISH_ORDER` and, in the art source, to `EVENT_ADDED` (`tank3/additions.py`) in the same order; the last value there is how many seconds its four swim frames take. Never touch a round whose window has started: people already have that fish. Rounds so far end with Christmas 2027 and Seollal 2027; a year without a round gives no fish. `/pick` announces the next round 60 days ahead (`holidayNotice` in `src/pick/page.ts`), so a round that is written early is also announced early.

## Seasons

`seasonOf` (`src/engine/season.ts`) turns today's date in `tz` into a season: March, June, September and December start a new one, half a year apart for time zones in the temperate south. `&season=` fixes one or turns it off. The look is one transparent picture per tier, theme and season (`src/assets/generated/seasons.ts`, drawn by `tank3/season.py`), laid over the finished background and under the decor, so all three water states share it. Petals, leaves, snow and the summer glitter are drawn by `seasonDrift` (`src/render/season.ts`) with their own random numbers, so the fish swim the same way in every season. Decor shadows are blended with sand, so in winter `snowShadow` repaints those cells in snow colours.

## Assets

The art source lives in the design repo (`design-src/tank3`). `npm run assets` re-exports it. The water inside every tank comes from pixelcore-engine renders kept in `tools/export/engbg/` (MIT, see its README); the exporter pastes them in before it cuts decor and the notice cards. All nine high-grade trait effects are final (12-18). An effect normally draws around the sprite; the ribbon eel's `body` template cuts the sprite into 1-cell slices instead. Lucky fish use a 12-frame shine strip per species, level and theme. The lucky ribbon eel cuts that whole strip into 1-cell slices that wave (`luckyBody`). The buddy shines from 100/200/300/500 contributions: its adult sprite in a lucky colour pair (picked from its look, never sharing a colour with it) between an under layer (glow ring) and an over layer (stars, sparkles, rainbow edge) kept per shape and tail in `buddyLucky.ts`; the exporter checks the stack against the design's picture. In the collection card a lucky fish that fits its 20x16 box swims in its lucky colours (`luckyStrip`); bigger ones stay still. The shine needs 7px of room around the body, so the cell shows the level as the gold star and dots. The NEW cell shows the 4 species with the latest news (`state.recent`): a new species as is, one that started to shine in its lucky colours with a star, one that went up a level with the level number (`iconLucky`). Free space shows the contributions left until the next fish.


Pixel art stays sharp when GitHub scales the picture up. The USER NOT FOUND and CHANGING THE WATER cards are stored as run-length pixels (`tools/export/rle.py`) and drawn as `<path>`s, so no browser can smooth them. Everything else is a PNG `<image>` with `image-rendering:pixelated` as the last value in the CSS: Chrome reads `optimizeSpeed` as smooth scaling, so it must not come after `pixelated`. Pre-scaled PNGs would also stay sharp in old Safari, but they would push the Worker past the free plan's 3 MB bundle limit. resvg doesn't know `pixelated`, so the preview tool renders with `imageRendering: 1` (nearest).
Motion is cell-snapped (`src/render/motion.ts`, design `tank3/snap.py`): the cruise is split into short legs that land on whole pixels and move with `steps()`, the bob alternates between 0 and 1 px, and any other single-timing translate animation is sampled and written out as `step-end` stops on whole pixels (opacity in 0.1 steps) when that takes 60 stops or fewer, otherwise a one-axis whole-pixel move gets `steps(cells)`. Effects are snapped once by the exporter with the design's own `snap.py`; bubbles, specks and effects whose numbers are filled in at render time go through the TypeScript port at render time (memoised per isolate). Both write the stops in the same compact form (timing `step-end` on the class). A sprite's top-left corner, not its centre, is what sits on the grid, so odd-sized sprites use half-pixel centres.

## Query parameters

| param | values | default |
|---|---|---|
| `username` | GitHub login | required |
| `theme` | `auto`, `day`, `night` | `auto` (by `tz`, 06:00–18:00 is day) |
| `tz` | IANA zone, e.g. `Asia/Seoul` | `UTC` |
| `scale` | `2`, `3`, `4` | `2` (496×272) |
| `season` | `auto`, `spring`, `summer`, `autumn`, `winter`, `off` | `auto` (by today's date in `tz`) |
| `pin` | `0,12,31:2,H1` (max 14) | none |
| `lucky` | `1`–`4`: show lucky fish up to this level | all levels |
