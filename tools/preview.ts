// Render fixtures to SVG + PNG for a quick look: `npm run preview` (writes test/__preview__/).
// PNGs freeze the animation (resvg plays no CSS), so fish are placed along their path like mock_users.still.
import { writeFileSync, mkdirSync } from 'node:fs';
import { Resvg } from '@resvg/resvg-js';
import { PROFILES } from '../test/fixtures/snapshots';
import { computeState } from '../src/engine/state';
import { renderAquarium } from '../src/render/aquarium';
import { renderCollection } from '../src/render/collection';

const out = process.argv[2] ?? 'test/__preview__';
mkdirSync(out, { recursive: true });
export function freeze(svg: string): string {
  // The cruise is cell-snapped (many stops); the first stop is the right end, the 45% stop the left end.
  for (const m of svg.matchAll(/@keyframes m(\d+)\{((?:[^{}]*\{[^{}]*\})*)\}/g)) {
    const [, i, kf] = m;
    const R = kf.match(/^0%\{transform:translate\(([-\d.]+)px,([-\d.]+)px\)/);
    const L = kf.match(/(?:^|\})45%\{transform:translate\(([-\d.]+)px/);
    if (!R || !L) continue;
    const x = Math.round(+L[1] + (+R[1] - +L[1]) * ((+i * 0.37 + 0.1) % 1) - 0.5) + 0.5 * (+R[1] % 1 !== 0 ? 1 : 0);
    svg = svg.replace(`<g class="m${i}">`, `<g transform="translate(${x},${R[2]})">`);
  }
  return svg;
}
for (const [key, p] of Object.entries(PROFILES)) {
  const state = computeState(p.snap, p.today);
  for (const theme of ['day', 'night'] as const) {
    const t0 = performance.now();
    const { svg, shown, more } = renderAquarium(state, { theme, scale: 3, seedId: p.snap.id });
    const ms = performance.now() - t0;
    writeFileSync(`${out}/${key}_${theme}.svg`, svg);
    let s = svg; s = freeze(s);
    const png = new Resvg(s, { fitTo: { mode: 'width', value: 744 }, imageRendering: 1 }).render().asPng();
    writeFileSync(`${out}/${key}_${theme}.png`, png);
    console.log(key, theme, `tier ${state.tank.tier} ${state.tank.water}`, `fish ${shown}+${more}`, `${(svg.length / 1024).toFixed(1)}KB`, `${ms.toFixed(1)}ms`);
  }
  for (const theme of ['day', 'night'] as const) {
    const svg = renderCollection(state, { theme, scale: 3, seedId: p.snap.id });
    writeFileSync(`${out}/${key}_collection_${theme}.svg`, svg);
    writeFileSync(`${out}/${key}_collection_${theme}.png`, new Resvg(svg, { fitTo: { mode: 'width', value: 744 }, imageRendering: 1 }).render().asPng());
    console.log(key, 'collection', theme, `${(svg.length / 1024).toFixed(1)}KB`);
  }
}

// CPU estimate for one request on the biggest fixture: state + aquarium picture, median of 50 warm runs.
{
  const p = PROFILES.heavy; const times: number[] = [];
  for (let i = 0; i < 60; i++) {
    const t0 = performance.now();
    renderAquarium(computeState(p.snap, p.today), { theme: 'day', scale: 2, seedId: p.snap.id });
    if (i >= 10) times.push(performance.now() - t0);
  }
  times.sort((a, b) => a - b);
  console.log(`heavy: state+render median ${times[25].toFixed(2)}ms, p90 ${times[45].toFixed(2)}ms`);
}
