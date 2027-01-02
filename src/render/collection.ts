// /collection: the dex card (dex_pin.dex, ported). #0 buddy, every species, then this user's event fish.
import { SPECIES as ART, EVENT_FISH } from '../assets/generated/species';
import { BUDDY } from '../assets/generated/buddy';
import { THEME, GOLD } from '../assets/generated/ui';
import { SECRET_FISH } from '../content/achievements';
import { image, href, PixelLayer, PIXEL_IMAGE_CSS } from './svg';
import { drawText, textWidth, FONT_DIGITS } from './text';
import { Prng } from '../lib/prng';
import type { AquariumState } from '../engine/state';
import type { Theme } from './aquarium';

const COLS = 7, CW = 34, CH = 22, X0 = 6, Y0 = 20, W = 248;
const BOX_W = CW - 14, BOX_H = CH - 6;

export function renderCollection(state: AquariumState, opt: { theme: Theme; scale: 2 | 3 | 4; seedId: number | string }): string {
  const th = opt.theme, t = THEME[th], gold = GOLD[th];
  const rnd = new Prng(`${opt.seedId}:dex`);
  const owned = new Map(state.collection.map((f) => [f.id, f]));
  type Cell = { label: string; labelFont: 'digits' | 'small'; art?: { strip?: string; flap?: number; still?: string; w: number; h: number }; q?: boolean; lucky: number };
  const cells: Cell[] = [];
  const b = state.buddy;
  const [bw, bh] = b.stage === 'fry' ? BUDDY.fryWH : b.stage === 'young' ? BUDDY.youngWH : BUDDY.adultWH;
  cells.push({ label: '0', labelFont: 'digits', art: { strip: b.stage === 'fry' ? BUDDY.fry[b.pair] : (BUDDY[b.stage] as Record<string, string>)[b.look], w: bw, h: bh }, lucky: b.lucky });
  for (const s of ART) {
    const f = owned.get(s.id);
    const label = String(s.no);
    if (!f) {
      if (SECRET_FISH.has(s.id)) cells.push({ label, labelFont: 'digits', q: true, lucky: 0 });
      else cells.push({ label, labelFont: 'digits', art: { still: s.dexSil[th], w: s.dex[0], h: s.dex[1] }, lucky: 0 });
    } else if (f.lucky > 0) {
      // lucky fish swim in their lucky colours when they fit the box, like the plain ones (design 01: swimming fish + shine level).
      // The shine itself needs 7px of room around the body, more than a 34x22 cell has, so the level shows as the gold star and dots.
      const fits = s.w <= BOX_W && s.h <= BOX_H;
      cells.push({ label, labelFont: 'digits', art: fits ? { strip: s.luckyStrip, w: s.w, h: s.h } : { still: s.dexLucky[2], w: s.dexLucky[0], h: s.dexLucky[1] }, lucky: f.lucky });
    } else if (s.w <= BOX_W && s.h <= BOX_H) {
      cells.push({ label, labelFont: 'digits', art: { strip: s.strip, w: s.w, h: s.h }, lucky: 0 });
    } else {
      cells.push({ label, labelFont: 'digits', art: { still: s.dex[2], w: s.dex[0], h: s.dex[1] }, lucky: 0 });
    }
  }
  EVENT_FISH.forEach((e, k) => {
    if (!owned.has(e.id)) return;          // event cells only for fish this user got
    const fits = e.w <= BOX_W && e.h <= BOX_H;
    cells.push({ label: `H${k + 1}`, labelFont: 'small', art: fits ? { strip: e.strip, w: e.w, h: e.h, flap: e.flap || undefined } : { still: e.dex[2], w: e.dex[0], h: e.dex[1] }, lucky: 0 });
  });

  const rows = Math.ceil(cells.length / COLS), H = Y0 + rows * CH + 6;
  const px = new PixelLayer();
  // card background (scene3.card: rounded panel with an edge)
  px.rect(1, 1, W - 1, H - 1, t.card);
  px.rect(1, 0, W - 1, 1, t.edge); px.rect(1, H - 1, W - 1, H, t.edge); px.rect(0, 1, 1, H - 1, t.edge); px.rect(W - 1, 1, W, H - 1, t.edge);
  for (const [x, y] of [[1, 1], [W - 2, 1], [1, H - 2], [W - 2, H - 2]]) px.put(x, y, t.edge);
  drawText(px, 7, 6, 'COLLECTION', t.star2);
  drawText(px, 7 + textWidth('COLLECTION') + 6, 6, `${state.numbers.species}/${state.numbers.speciesMax}`, t.text, FONT_DIGITS);
  const lk = `LUCKY ${state.numbers.lucky}`;
  drawText(px, W - 8 - textWidth(lk), 6, lk, t.muted);
  const css: string[] = [PIXEL_IMAGE_CSS];
  const sprites: string[] = [];
  cells.forEach((c, k) => {
    const cx = X0 + (k % COLS) * CW, cy = Y0 + Math.floor(k / COLS) * CH;
    const x1 = cx + CW - 2, y1 = cy + CH - 2;
    px.rect(cx + 1, cy, x1 - 1, y1, t.panel); px.rect(cx, cy + 1, x1, y1 - 1, t.panel);
    drawText(px, cx + 2, cy + 2, c.label, t.muted, c.labelFont === 'digits' ? FONT_DIGITS : undefined);
    if (c.q) {
      drawText(px, cx + Math.floor((CW - 2 - 3) / 2) + 3, cy + Math.floor((CH - 2 - 5) / 2), '?', t.muted);
    } else if (c.art) {
      const { w, h } = c.art;
      const x = cx + CW - 3 - w - Math.floor((BOX_W - w) / 2), y = cy + Math.floor((CH - 2 - h) / 2);
      if (c.art.strip) {
        const i = sprites.length;
        css.push(`@keyframes d${i}{to{transform:translateX(-${4 * w}px)}}.d${i}{animation:d${i} ${c.art.flap ?? 0.7}s steps(4) ${-(Math.round(rnd.random() * 100) / 100)}s infinite}`);
        sprites.push(`<svg x="${x}" y="${y}" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" overflow="hidden"><image class="d${i}" width="${4 * w}" height="${h}" href="${href(c.art.strip)}"/></svg>`);
      } else if (c.art.still) {
        sprites.push(image(c.art.still, x, y, w, h));
      }
    }
    if (c.lucky > 0) {   // small gold star + one dot pair per level
      const sx = cx + CW - 6, sy = cy + 2;
      for (const [dx, dy] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) px.put(sx + dx, sy + 1 + dy, gold);
      for (let d = 0; d < c.lucky; d++) { px.put(cx + 3 + d * 2, cy + CH - 5, gold); px.put(cx + 3 + d * 2, cy + CH - 6, gold); }
    }
  });
  css.push('@media (prefers-reduced-motion:reduce){*{animation:none!important}}');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W * opt.scale}" height="${H * opt.scale}" viewBox="0 0 ${W} ${H}" shape-rendering="crispEdges">`
    + `<style>${css.join('')}</style>${px.toSvg()}${sprites.join('')}</svg>`;
}
