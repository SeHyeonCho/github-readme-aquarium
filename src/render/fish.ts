// One swimming fish: sprite strip + cruise/bob/flip keyframes + its trait effect (tank4.fish / motion2).
import { SPECIES as ART, EVENT_FISH, CLASS_W } from '../assets/generated/species';
import { LUCKY, LUCKY_PAD } from '../assets/generated/lucky';
import { BUDDY } from '../assets/generated/buddy';
import { EFFECTS } from '../assets/generated/effects';
import { href, num } from './svg';
import type { Prng } from '../lib/prng';
import type { Buddy } from '../engine/buddy';

export type Cls = 'S' | 'M' | 'T' | 'L' | 'X';
const SPEED: Record<Cls, number> = { S: 6, M: 5, T: 4.5, L: 4.2, X: 3.2 };
const FLAP: Record<Cls, number> = { S: 0.55, M: 0.7, T: 0.8, L: 0.9, X: 1.5 };

export interface FishArt { key: string; no: number; cls: Cls; w: number; h: number; strip: string; bottom: boolean; anemone: boolean }
const ART_BY_ID = new Map(ART.map((s) => [s.id as string, s]));
const EVENT_BY_ID = new Map(EVENT_FISH.map((s) => [s.id as string, s]));

export function artFor(id: string, buddy?: Buddy): FishArt {
  if (id === 'buddy' && buddy) {
    const [w, h] = buddy.stage === 'fry' ? BUDDY.fryWH : buddy.stage === 'young' ? BUDDY.youngWH : BUDDY.adultWH;
    const strip = buddy.stage === 'fry' ? BUDDY.fry[buddy.pair] : (BUDDY[buddy.stage] as Record<string, string>)[buddy.look];
    return { key: 'buddy', no: 0, cls: buddy.stage === 'adult' ? 'M' : 'S', w, h, strip, bottom: false, anemone: false };
  }
  const s = ART_BY_ID.get(id);
  if (s) return { key: id, no: s.no, cls: s.cls as Cls, w: s.w, h: s.h, strip: s.strip, bottom: s.bottom, anemone: id === 'clownfish' };
  const e = EVENT_BY_ID.get(id)!;
  return { key: id, no: -1, cls: e.cls as Cls, w: e.w, h: e.h, strip: e.strip, bottom: false, anemone: false };
}
export const classWidth = (a: FishArt) => CLASS_W[a.cls];

export interface Geo { XL: number; XR: number; TOP: number; SAND: number }

/** Lane y for each fish (tank4.lanes): bottom dwellers on the sand, the rest spread top to bottom, the biggest first. */
export function lanes(arts: FishArt[], g: Geo, rnd: Prng): number[] {
  const out: number[] = new Array(arts.length);
  const free: number[] = [];
  arts.forEach((a, i) => { if (a.bottom) out[i] = g.SAND - a.h / 2 - 1; else free.push(i); });
  free.sort((a, b) => classWidth(arts[b]) - classWidth(arts[a]));
  const k = free.length;
  const ys = Array.from({ length: k }, (_, j) => g.TOP + 8 + ((g.SAND - 14 - g.TOP - 8) * j) / Math.max(1, k - 1));
  const order = [...ys.slice(0, 1), ...rnd.shuffle(ys.slice(1))];
  free.forEach((idx, j) => { out[idx] = Math.round(order[j] * 10) / 10; });
  return out;
}

export interface FishOut { css: string; root: string; body: string }

/** i = draw index (also the CSS name suffix). lucky 0..4 swaps the sprite for the glowing still. */
export function fishMarkup(i: number, a: FishArt, cy: number, lucky: number, th: 'day' | 'night', g: Geo, rnd: Prng): FishOut {
  const { w, h } = a;
  const flap = FLAP[a.cls];
  const css: string[] = [];
  css.push(`@keyframes s${i}{to{transform:translateX(-${4 * w}px)}}.s${i}{animation:s${i} ${flap}s steps(4) ${num(-rnd.random())}s infinite}`);
  let sprite = `<svg x="${num(-w / 2)}" y="${num(-h / 2)}" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" overflow="hidden">`
    + `<image class="s${i}" width="${4 * w}" height="${h}" href="${href(a.strip)}"/></svg>`;
  const lk = a.no > 0 && lucky > 0 ? (LUCKY as Record<string, readonly { day: readonly [number, number, string]; night: readonly [number, number, string] }[]>)[String(a.no)]?.[Math.min(lucky, 4) - 1]?.[th] : undefined;
  if (lk) sprite = `<image x="${num(-w / 2 - LUCKY_PAD)}" y="${num(-h / 2 - LUCKY_PAD)}" width="${lk[0]}" height="${lk[1]}" href="${href(lk[2])}"/>`;

  const L = g.XL + w / 2, R = g.XR - w / 2;
  const T = Math.round(((2 * (R - L)) / SPEED[a.cls] / 0.9) * rnd.uniform(0.9, 1.15) * 100) / 100;
  const dl = -Math.round(rnd.random() * T * 100) / 100;
  const tr = (x: number) => `translate(${num(x)}px,${num(cy)}px)`;
  css.push(`@keyframes m${i}{0%{transform:${tr(R)}}45%{transform:${tr(L)}}50%{transform:${tr(L)}}95%{transform:${tr(R)}}100%{transform:${tr(R)}}}`
    + `.m${i}{animation:m${i} ${T}s ease-in-out ${dl}s infinite}`
    + `@keyframes f${i}{0%{transform:scale(1,1)}47.5%{transform:scale(-1,1)}97.5%{transform:scale(1,1)}}`
    + `.f${i}{animation:f${i} ${T}s step-end ${dl}s infinite}`);
  const P = Math.round(rnd.uniform(3.2, 5.0) * 100) / 100;
  css.push(`@keyframes o${i}{0%{transform:translateY(-0.8px)}100%{transform:translateY(0.8px)}}.o${i}{animation:o${i} ${P}s ease-in-out ${num(-rnd.random() * P)}s infinite alternate}`);

  let before = '', after = '', inM = '', root = '';
  const fx = a.no > 0 ? (EFFECTS as Record<string, { css: string; defs: string; before: string; after: string; inM: string; wrapOpen: string; flash: boolean }>)[String(a.no)] : undefined;
  if (fx) {
    const fill = (s: string) => s
      .replaceAll('@N@', String(i))
      .replaceAll('@GROUND@', num(g.SAND - cy - 1))
      .replaceAll('@NT0@', num(-(cy - g.TOP)))
      .replaceAll('@NT1@', num(-(cy - g.TOP) + 1))
      .replaceAll('@DARKY@', num(g.SAND - 19));
    css.push(fill(fx.css));
    root = fill(fx.defs);
    before = fill(fx.before); after = fill(fx.after); inM = fill(fx.inM);
    if (fx.wrapOpen) sprite = `${fill(fx.wrapOpen)}${sprite}</g>`;
    if (fx.flash) sprite = `<g class="br">${sprite}</g>`;
    if (before.includes('<!--E-->') || after.includes('<!--E-->') || inM.includes('<!--E-->')) {
      before = before.replaceAll('<!--E-->', sprite); after = after.replaceAll('<!--E-->', sprite); inM = inM.replaceAll('<!--E-->', sprite);
    }
  }
  const body = `<g class="m${i}">${inM}<g class="o${i}"><g class="f${i}">${before}${sprite}${after}</g></g></g>`;
  return { css: css.join(''), root, body };
}
