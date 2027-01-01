// /aquarium: the 248x136 card (tiers.svg + ui4.layers, ported). Pure: state + options in, SVG string out.
import { BACKGROUNDS, CLIP, GEO, BUBX, MURK } from '../assets/generated/backgrounds';
import { DECOR, DECOR_POOL, DECOR_SETS, DECOR_ENV, DECOR_SLOTS as DECOR_SLOT_X } from '../assets/generated/decor';
import { THEME, PLUS_ICON, MINI_STAR } from '../assets/generated/ui';
import { SPECIES as ART, EVENT_FISH, ANEMONE } from '../assets/generated/species';
import { image, num, PixelLayer, PIXEL_IMAGE_CSS } from './svg';
import { drawText, textWidth, FONT_DIGITS } from './text';
import { drawLanguagePlants } from './plants';
import { blend } from './colour';
import { snapCss } from './motion';
import { artFor, classWidth, lanes, fishMarkup, type Geo } from './fish';
import { seasonBack, seasonDrift, snowShadow } from './season';
import { Prng } from '../lib/prng';
import { pickSlots, type PinItem } from '../engine/slots';
import type { AquariumState } from '../engine/state';
import type { Tier } from '../engine/tank';
import type { Season } from '../engine/season';

export type Theme = 'day' | 'night';
export interface AquariumOptions { theme: Theme; scale: 2 | 3 | 4; pins?: PinItem[]; luckyCap?: number; seedId: number | string; season?: Season }

const W = 248, H = 136;
type Crop = { x: number; y: number; w: number; h: number; png: string } | null;
const cropImg = (c: Crop, extra = '') => (c ? image(c.png, c.x, c.y, c.w, c.h, extra) : '');
export const commas = (n: number) => String(Math.trunc(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');

const ICON_BY_ID = new Map<string, readonly [number, number, string]>([
  ...ART.map((s) => [s.id as string, s.icon] as const),
  ...EVENT_FISH.map((s) => [s.id as string, s.icon] as const),
]);
const LUCKY_ICON_BY_ID = new Map<string, readonly [number, number, string]>(ART.map((s) => [s.id as string, s.iconLucky] as const));
const AROUND = [[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1]] as const;

/** Free space in the NEW cell after n fish: how many more contributions until the next one, as a number and a 5-step bar. */
function drawNextFish(ui: PixelLayer, n: number, left: number, y0: number, t: (typeof THEME)[Theme]) {
  const x = 7 + n * 20;
  if (n === 3) {      // one free space: no room for the bar
    drawText(ui, x + 2, y0 + 9, 'NEXT', t.muted);
    drawText(ui, x + 6, y0 + 15, String(left), t.text, FONT_DIGITS);
    return;
  }
  const label = 'NEXT FISH';
  drawText(ui, x + 1, y0 + 9, label, t.muted);
  drawText(ui, Math.min(x + 1 + textWidth(label) + 4, 84), y0 + 8, String(left), t.text, FONT_DIGITS);   // 84: inside the cell with two fish
  for (let q = 0; q < 5; q++) ui.rect(x + 1 + q * 7, y0 + 17, x + 7 + q * 7, y0 + 20, q < 5 - left ? t.barfill : t.lock);
}

export function renderAquarium(state: AquariumState, opt: AquariumOptions): { svg: string; shown: number; more: number } {
  const th = opt.theme, t = THEME[th];
  const { tier, water } = state.tank;
  const [XL, XR, TOP, SAND] = GEO[tier] as readonly number[];
  const g: Geo = { XL, XR, TOP, SAND };
  const bg = (BACKGROUNDS as Record<string, { back: string; front: Crop; glare: Crop }>)[`${tier}-${th}-${water}`];
  const rnd = new Prng(`${opt.seedId}:render`);
  const css: string[] = [
    PIXEL_IMAGE_CSS,
    '.b{animation:up 6s linear infinite}@keyframes up{from{transform:translateY(0)}to{transform:translateY(-58px)}}',
    '.w{animation:wob 1.6s steps(2,jump-none) infinite alternate}@keyframes wob{from{transform:translateX(0)}to{transform:translateX(1px)}}',
  ];
  const body: string[] = [`<defs><clipPath id="water">${(CLIP as Record<string, string>)[tier]}</clipPath></defs>`];

  // 1. card + tank back (static UI chrome is baked in)
  body.push(image(bg.back, 0, 0, W, H));
  // 2. language plants, then the sand in front of them
  const plants = new PixelLayer();
  drawLanguagePlants(plants, tier, th, state.tank.plants);
  body.push(plants.toSvg());
  body.push(cropImg(bg.front));
  if (opt.season) body.push(seasonBack(opt.season, tier, th));
  // 3. decor: still items now, moving ones inside the water (behind the fish)
  const env = (DECOR_ENV as Record<string, string>)[tier];
  const set = (DECOR_SETS as Record<string, Record<string, string>>)[env];
  const layers = (DECOR as Record<string, Record<string, { anim: string | null; frames: readonly number[] }>>)[`${tier}-${th}-${water}`];
  const pool = DECOR_POOL as unknown as [number, number, number, number, string][];
  const poolImg = (idx: number, extra = '') => { if (idx < 0) return ''; const [x, y, w, h, png] = pool[idx]; return image(png, x, y, w, h, extra); };
  const moving: { anim: string; frames: readonly number[]; dl: number }[] = [];
  const slotXs = (DECOR_SLOT_X as Record<string, readonly number[]>)[tier];
  let snow = '';
  state.tank.decor.slice(0, slotXs.length).forEach((d, si) => {
    const lay = layers[`${set[d.record]}:${si}:${d.step}`];
    if (!lay) return;
    if (opt.season === 'winter') snow += snowShadow(tier, si, slotXs[si], `${set[d.record]}:${d.step}`, th);
    if (lay.anim) moving.push({ anim: lay.anim, frames: lay.frames, dl: -0.7 * si });
    else body.push(poolImg(lay.frames[0]));
  });
  if (!moving.length) body.push(snow);
  if (state.tank.boat > 0 && set.orgs) {
    const lay = layers[`${set.orgs}:surf:${state.tank.boat}`];
    if (lay?.anim) moving.push({ anim: 'bob', frames: lay.frames, dl: -0.3 });
    else if (lay) body.push(poolImg(lay.frames[0]));
  }
  // 4. NEW cell, grade counts, stats (labels and panels are baked; values are drawn here)
  const ui = new PixelLayer();
  const y0 = 84;
  state.recent.forEach((f, i) => {
    const ic = (f.lucky ? LUCKY_ICON_BY_ID.get(f.id) : undefined) ?? ICON_BY_ID.get(f.id);
    if (!ic) return;
    const x = 7 + i * 20;
    body.push(image(ic[2], x + Math.floor((19 - ic[0]) / 2), y0 + 8 + Math.floor((14 - ic[1]) / 2), ic[0], ic[1]));
    if (f.lucky === 1) {            // it started to shine: a small star on the corner
      MINI_STAR.forEach((row, j) => { for (let k = 0; k < row.length; k++) if (row[k] !== '.') ui.put(x + 14 + k, y0 + 7 + j, row[k] === 'a' ? t.star2 : t.star); });
    } else if (f.lucky > 1) {       // it went up a level: the new level, outlined so it reads over a tail
      for (const [dx, dy] of AROUND) drawText(ui, x + 15 + dx, y0 + 16 + dy, String(f.lucky), t.panel);
      drawText(ui, x + 15, y0 + 16, String(f.lucky), t.star2);
    }
  });
  if (state.recent.length < 4) drawNextFish(ui, state.recent.length, state.numbers.toNextFish, y0, t);
  state.byRarity.forEach(({ got, total }, k) => {
    const x = 92 + k * 38, v = `${got}/${total}`;
    drawText(ui, x + Math.floor((36 - textWidth(v, FONT_DIGITS)) / 2), y0 + 9, v, t.text, FONT_DIGITS);
    if (got) ui.rect(x + 5, y0 + 18, x + 5 + Math.max(1, Math.trunc((26 * got) / total)), y0 + 19, t.barfill);
  });
  const stats: [number, string][] = [[5, commas(state.numbers.total)], [82, commas(state.numbers.thisYear)], [159, `${state.numbers.species}/${state.numbers.speciesMax}`]];
  for (const [x, v] of stats) drawText(ui, x + 15, 110 + 10, v, t.text, FONT_DIGITS);
  body.push(ui.toSvg());

  // 5. inside the water
  body.push('<g clip-path="url(#water)">');
  const nr = state.tank.rays;
  if (nr) {
    let op = { clear: 0.34, normal: 0.26, murky: 0.12 }[water] * (state.tank.raysFull ? 1.25 : 1);
    if (th === 'night') op *= 0.4;
    css.push('.sb{animation:sb 5s ease-in-out infinite alternate}@keyframes sb{from{opacity:.5}to{opacity:1}}');
    const span = XR - XL - 60;
    for (let k = 0; k < nr; k++) {
      const x = Math.trunc(XL + 14 + (span * (k + 0.5)) / nr);
      body.push(`<polygon class="sb" style="animation-delay:${num(-k * 1.3)}s" points="${x},${TOP - 6} ${x + 12},${TOP - 6} ${x + 40},${SAND} ${x + 18},${SAND}" fill="${th === 'night' ? '#cfe0ff' : '#ffffff'}" fill-opacity="${op.toFixed(2)}"/>`);
    }
  }
  if (opt.season) {             // behind the decor and the fish
    const drift = seasonDrift(opt.season, g, th, new Prng(`${opt.seedId}:${opt.season}`));
    css.push(drift.css); body.push(drift.body);
  }
  const xs: number[] = [];
  for (let x = XL + 6; x < XR; x += 9) xs.push(x);
  const ng = Math.min(state.tank.glints, xs.length);
  if (ng) {
    css.push('.gl{animation:gl 2.4s steps(1) infinite}@keyframes gl{0%{opacity:1}50%{opacity:.35}}');
    for (let k = 0; k < ng; k++) {
      const x = xs[Math.trunc((k * xs.length) / ng)];
      const gold = state.tank.glintGold && k % 3 === 1;
      body.push(`<rect class="gl" style="animation-delay:${num(-(k % 5) * 0.48)}s" x="${x}" y="${tier !== 4 ? TOP - 2 : 7}" width="${gold ? 3 : 2}" height="1" fill="${gold ? '#ffe27a' : '#ffffff'}" fill-opacity=".85"/>`);
    }
  }
  if (moving.length) {
    css.push('.dbob{animation:dbob 2.4s steps(1) infinite}@keyframes dbob{0%{transform:translateY(0)}50%{transform:translateY(1px)}}'
      + '.dz1,.dz2{opacity:0}.dz0{animation:dz0 3.2s steps(1) infinite}@keyframes dz0{0%{opacity:1}25%{opacity:0}50%{opacity:1}75%{opacity:0}}'
      + '.dz1{animation:dz1 3.2s steps(1) infinite}@keyframes dz1{0%{opacity:0}25%{opacity:1}50%{opacity:0}}'
      + '.dz2{animation:dz2 3.2s steps(1) infinite}@keyframes dz2{0%{opacity:0}75%{opacity:1}}');
    for (const m of moving) {
      if (m.anim === 'bob') body.push(poolImg(m.frames[0], ` class="dbob" style="animation-delay:${num(m.dl)}s"`));
      else m.frames.forEach((fr, j) => body.push(poolImg(fr, ` class="dz${j}" style="animation-delay:${num(m.dl)}s"`)));
    }
    body.push(snow);
  }
  // fish: big ones first (behind)
  const { shown, more } = pickSlots(state, tier as Tier, { pins: opt.pins ?? [], luckyCap: opt.luckyCap });
  const arts = shown.map((f) => artFor(f.id, state.buddy));
  const ly = lanes(arts, g, rnd);
  const order = shown.map((_, i) => i).sort((a, b) => classWidth(arts[b]) - classWidth(arts[a]));
  // Spread the starting spots: k fish get k even slices of the width (in a shuffled order, each a little off centre)
  // so they don't open bunched up on one side. Seeded, so the same account always gets the same picture.
  const slots = rnd.shuffle(shown.map((_, j) => j));
  const starts = slots.map((s) => ({ u: (s + 0.2 + 0.6 * rnd.random()) / Math.max(1, shown.length), right: rnd.random() < 0.5 }));
  let anemoneDone = false;
  order.forEach((idx, i) => {
    const f = shown[idx], a = arts[idx];
    const out = fishMarkup(i, a, ly[idx], f.lucky, th, g, rnd, starts[idx]);   // the buddy shines too (lucky2 option A)
    css.push(out.css);
    body.push(out.root);
    if (a.anemone && !anemoneDone) { anemoneDone = true; body.push(`<g transform="translate(120,${SAND - 41})">${ANEMONE}</g>`); }
    body.push(out.body);
  });
  // bubbles
  const nb = state.tank.bubbles || { clear: 10, normal: 6, murky: 2 }[water];
  const allCols = (BUBX as Record<string, readonly number[]>)[tier];
  const cols = water !== 'murky' ? allCols : allCols.slice(0, 1);
  for (let k = 0; k < nb; k++) {
    const r = k % 3 === 0 ? `<rect width="1" height="1" fill="${t.bubble}"/>` : `<rect width="2" height="2" fill="${t.bub2}"/><rect width="1" height="1" fill="${t.bubble}"/>`;
    const bx = cols[k % cols.length] + (Math.floor(k / cols.length) % 2);
    body.push(`<g transform="translate(${bx},${SAND - 4})"><g class="b" style="animation-delay:${num((-k * 6) / nb)}s"><g class="w" style="animation-delay:${num(-k * 0.5)}s">${r}</g></g></g>`);
  }
  if (water === 'clear') {
    css.push('.tw{animation:tw 3s steps(1) infinite;opacity:0}@keyframes tw{0%{opacity:0}10%{opacity:1}22%{opacity:0}}');
    const r2 = new Prng(7);
    for (let k = 0; k < 12; k++) {
      const x = r2.int(XL + 10, XR - 10), y = r2.int(TOP + 2, SAND - 14), c = k % 3 === 0 ? '#fff3a8' : '#ffffff';
      body.push(`<g class="tw" style="animation-delay:${num(-k * 0.25)}s" transform="translate(${x},${y})"><rect x="-1" width="3" height="1" fill="${c}"/><rect y="-1" width="1" height="3" fill="${c}"/></g>`);
    }
  }
  if (water === 'murky') {
    const mc = (MURK as Record<string, string>)[th];
    body.push(`<rect x="0" y="0" width="${W}" height="${H}" fill="${mc}" opacity="0.13"/>`);
    css.push('.sp{animation:sp 14s linear infinite}@keyframes sp{from{transform:translate(0,0)}to{transform:translate(18px,10px)}}');
    const r2 = new Prng(5), speck = blend(mc, th === 'day' ? '#5a6446' : '#5a786e', 0.5);
    for (let k = 0; k < 16; k++) {
      const x = r2.int(XL, XR), y = r2.int(TOP, SAND - 6);
      body.push(`<g transform="translate(${x},${y})"><rect class="sp" style="animation-delay:${num(-k * 0.9)}s" width="1" height="1" fill="${speck}"/></g>`);
    }
  }
  body.push('</g>');
  // 6. glass glare and the "+N" tag above the fish
  body.push(cropImg(bg.glare));
  if (more > 0) {
    const s = `+${more}`, tx = 4 + 240 - 4 - textWidth(s) - 12;
    const tag = new PixelLayer();
    const x0 = tx - 2, y0t = 11, x1 = 240, y1 = 20;
    tag.rect(x0 + 1, y0t, x1 - 1, y1, t.panel); tag.rect(x0, y0t + 1, x1, y1 - 1, t.panel);
    drawText(tag, tx + 9, 13, s, t.text);
    body.push(tag.toSvg(), image(PLUS_ICON, tx - 1, 13, 8, 5));
  }
  css.push('@media (prefers-reduced-motion:reduce){*{animation:none!important}}');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W * opt.scale}" height="${H * opt.scale}" viewBox="0 0 ${W} ${H}" shape-rendering="crispEdges">`
    + `<style>${snapCss(css.join(''))}</style>${body.join('')}</svg>`;
  return { svg, shown: shown.length, more };
}
