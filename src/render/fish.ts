// One swimming fish: sprite strip + cruise/bob/flip keyframes + its trait effect (tank4.fish / motion2).
import { SPECIES as ART, EVENT_FISH, CLASS_W } from '../assets/generated/species';
import { LUCKY, LUCKY_PAD, LUCKY_FRAMES, LUCKY_MS } from '../assets/generated/lucky';
import { BUDDY } from '../assets/generated/buddy';
import { BUDDY_LUCKY } from '../assets/generated/buddyLucky';
import { sha256 } from '../lib/sha256';
import { EFFECTS } from '../assets/generated/effects';
import { href, num } from './svg';
import { snappedCruise } from './motion';
import type { Prng } from '../lib/prng';
import type { Buddy } from '../engine/buddy';

export type Cls = 'S' | 'M' | 'T' | 'L' | 'X';
const SPEED: Record<Cls, number> = { S: 6, M: 5, T: 4.5, L: 4.2, X: 3.2 };
const FLAP: Record<Cls, number> = { S: 0.55, M: 0.7, T: 0.8, L: 0.9, X: 1.5 };

export interface FishArt { key: string; no: number; cls: Cls; w: number; h: number; strip: string; bottom: boolean; gap: number; anemone: boolean; look?: string; flap?: number }
const ART_BY_ID = new Map(ART.map((s) => [s.id as string, s]));
const EVENT_BY_ID = new Map(EVENT_FISH.map((s) => [s.id as string, s]));

export function artFor(id: string, buddy?: Buddy): FishArt {
  if (id === 'buddy' && buddy) {
    const [w, h] = buddy.stage === 'fry' ? BUDDY.fryWH : buddy.stage === 'young' ? BUDDY.youngWH : BUDDY.adultWH;
    const strip = buddy.stage === 'fry' ? BUDDY.fry[buddy.pair] : (BUDDY[buddy.stage] as Record<string, string>)[buddy.look];
    return { key: 'buddy', no: 0, cls: buddy.stage === 'adult' ? 'M' : 'S', w, h, strip, bottom: false, gap: 1, anemone: false, look: buddy.stage === 'adult' ? buddy.look : undefined };
  }
  const s = ART_BY_ID.get(id);
  if (s) return { key: id, no: s.no, cls: s.cls as Cls, w: s.w, h: s.h, strip: s.strip, bottom: s.bottom, gap: s.gap, anemone: id === 'clownfish' };
  const e = EVENT_BY_ID.get(id)!;
  return { key: id, no: -1, cls: e.cls as Cls, w: e.w, h: e.h, strip: e.strip, bottom: e.bottom, gap: e.gap, anemone: false, flap: e.flap || undefined };
}
export const classWidth = (a: FishArt) => CLASS_W[a.cls];

/** The buddy's lucky colour pair (myshiny.shiny_pair): picked from its look, skipping pairs that share a colour with it. */
export function buddyLuckyLook(look: string): string {
  const pairs = BUDDY.pairs as readonly (readonly string[])[];
  const own = pairs[+look[2]];
  let k = sha256(`${look}:lucky`)[0] % pairs.length;
  while (pairs[k].some((c) => own.includes(c))) k = (k + 1) % pairs.length;
  return `${look[0]}${look[1]}${k}${look[3]}`;
}

export interface Geo { XL: number; XR: number; TOP: number; SAND: number }

/** Lane y for each fish (tank4.lanes): bottom dwellers on the sand, the rest spread top to bottom, the biggest first.
 * Every lane puts the sprite's top edge on a whole pixel row. */
export function lanes(arts: FishArt[], g: Geo, rnd: Prng): number[] {
  const out: number[] = new Array(arts.length);
  const free: number[] = [];
  arts.forEach((a, i) => { if (a.bottom) out[i] = g.SAND - a.h / 2 - a.gap; else free.push(i); });
  free.sort((a, b) => classWidth(arts[b]) - classWidth(arts[a]));
  const k = free.length;
  const ys = Array.from({ length: k }, (_, j) => g.TOP + 8 + ((g.SAND - 14 - g.TOP - 8) * j) / Math.max(1, k - 1));
  const order = [...ys.slice(0, 1), ...rnd.shuffle(ys.slice(1))];
  free.forEach((idx, j) => { const h2 = arts[idx].h / 2; out[idx] = Math.round(order[j] - h2) + h2; });
  return out;
}

export interface FishOut { css: string; root: string; body: string }

/** i = draw index (also the CSS name suffix). lucky 0..4 swaps the sprite for the animated shine strip. */
/** Where a fish is when the picture opens: u = 0..1 across the swim range, right = heading right. */
export interface Start { u: number; right: boolean }

/** Phase (0..1 of the cruise) at which a fish sits at u heading left or right. The cruise is R->L over 0-45%,
 *  a pause, L->R over 50-95%, a pause. */
export function phaseAt(s: Start): number {
  const u = Math.min(1, Math.max(0, s.u));
  return s.right ? 0.5 + 0.45 * u : 0.45 * (1 - u);
}

export function fishMarkup(i: number, a: FishArt, cy: number, lucky: number, th: 'day' | 'night', g: Geo, rnd: Prng, start?: Start): FishOut {
  const { w, h } = a;
  const flap = a.flap ?? FLAP[a.cls];   // seconds for the 4 swim frames
  const css: string[] = [];
  css.push(`@keyframes s${i}{to{transform:translateX(-${4 * w}px)}}.s${i}{animation:s${i} ${flap}s steps(4) ${num(-rnd.random())}s infinite}`);
  let sprite = `<svg x="${num(-w / 2)}" y="${num(-h / 2)}" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" overflow="hidden">`
    + `<image class="s${i}" width="${4 * w}" height="${h}" href="${href(a.strip)}"/></svg>`;
  type LuckyCell = readonly [number, number, string];
  const cell = a.no > 0 && lucky > 0 ? (LUCKY as unknown as Record<string, readonly { day: LuckyCell; night: LuckyCell | 0 }[]>)[String(a.no)]?.[Math.min(lucky, 4) - 1] : undefined;
  const lk = cell ? (th === 'night' && cell.night ? cell.night : cell.day) : undefined;
  if (lk) {
    // Lucky: the 12-frame shine strip (fins, glow, rainbow edge, sparkles and stars all move), shinyswim timing.
    const [fw, fh, png] = lk;
    const dur = (LUCKY_FRAMES * LUCKY_MS) / 1000;
    css.push(`@keyframes l${i}{to{transform:translateX(-${LUCKY_FRAMES * fw}px)}}.l${i}{animation:l${i} ${num(dur)}s steps(${LUCKY_FRAMES}) ${num(-rnd.random() * dur)}s infinite}`);
    sprite = `<svg x="${num(-w / 2 - LUCKY_PAD)}" y="${num(-h / 2 - LUCKY_PAD)}" width="${fw}" height="${fh}" viewBox="0 0 ${fw} ${fh}" overflow="hidden">`
      + `<image class="l${i}" width="${LUCKY_FRAMES * fw}" height="${fh}" href="${href(png)}"/></svg>`;
  }

  if (a.key === 'buddy' && a.look && lucky > 0) {
    // Lucky buddy (lucky2.buddy option A): glow ring under, its adult sprite in the lucky colours, shine over. The body
    // steps through its 4 fins in the shine's 12-frame order (frame i shows fin (i // 2) % 4).
    const [fw, fh] = BUDDY_LUCKY.WH;
    const lv = Math.min(lucky, 4);
    const st = a.look.slice(0, 2) as keyof typeof BUDDY_LUCKY.under;
    const bodyStrip = (BUDDY.adult as Record<string, string>)[buddyLuckyLook(a.look)];
    const dur = (LUCKY_FRAMES * LUCKY_MS) / 1000, dl = num(-rnd.random() * dur);
    const seq = Array.from({ length: LUCKY_FRAMES }, (_, k) => `${num(+(k / LUCKY_FRAMES * 100).toFixed(2))}%{transform:translateX(${Math.floor(k / 2) % 4 ? `-${(Math.floor(k / 2) % 4) * w}px` : '0'})}`).join('');
    css.push(`@keyframes l${i}{to{transform:translateX(-${LUCKY_FRAMES * fw}px)}}.l${i}{animation:l${i} ${num(dur)}s steps(${LUCKY_FRAMES}) ${dl}s infinite}`
      + `@keyframes lb${i}{${seq}}.lb${i}{animation:lb${i} ${num(dur)}s step-end ${dl}s infinite}`);
    const layer = (png: string) => `<image class="l${i}" width="${LUCKY_FRAMES * fw}" height="${fh}" href="${href(png)}"/>`;
    sprite = `<svg x="${num(-w / 2 - LUCKY_PAD)}" y="${num(-h / 2 - LUCKY_PAD)}" width="${fw}" height="${fh}" viewBox="0 0 ${fw} ${fh}" overflow="hidden">`
      + (lv >= 3 ? layer(BUDDY_LUCKY.under[st][th]) : '')
      + `<svg x="${LUCKY_PAD}" y="${LUCKY_PAD}" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" overflow="hidden"><image class="lb${i}" width="${4 * w}" height="${h}" href="${href(bodyStrip)}"/></svg>`
      + layer(BUDDY_LUCKY.over[st][String(lv === 3 ? 2 : lv) as '1' | '2' | '4'])
      + '</svg>';
  }

  const L = g.XL + w / 2, R = g.XR - w / 2;
  const T = Math.round(((2 * (R - L)) / SPEED[a.cls] / 0.9) * rnd.uniform(0.9, 1.15) * 100) / 100;
  const r = rnd.random();
  // With a start (spread across the tank by the caller) the swim begins there; otherwise anywhere at random.
  const dl = -Math.round((start ? phaseAt(start) : r) * T * 100) / 100;
  const ox = w / 2 % 1, oy = h / 2 % 1;   // grid offset so the sprite's corner, not its centre, sits on a cell
  const stops = [{ p: 0, x: R, y: cy }, { p: 45, x: L, y: cy }, { p: 50, x: L, y: cy }, { p: 95, x: R, y: cy }, { p: 100, x: R, y: cy }];
  css.push(`@keyframes m${i}{${snappedCruise(stops, ox, oy)}}`
    + `.m${i}{animation:m${i} ${T}s linear ${dl}s infinite}`
    + `@keyframes f${i}{0%{transform:scale(1,1)}47.5%{transform:scale(-1,1)}97.5%{transform:scale(1,1)}}`
    + `.f${i}{animation:f${i} ${T}s step-end ${dl}s infinite}`);
  const P = Math.round(rnd.uniform(3.2, 5.0) * 100) / 100;
  // Bob between two rows, 0 and 1 px, never in between.
  css.push(`@keyframes o${i}{0%{transform:translateY(0)}100%{transform:translateY(1px)}}.o${i}{animation:o${i} ${P}s steps(2,jump-none) ${num(-rnd.random() * P)}s infinite alternate}`);

  let before = '', after = '', inM = '', root = '';
  const fx = a.no > 0 ? (EFFECTS as Record<string, { css: string; defs: string; before: string; after: string; inM: string; wrapOpen: string; flash: boolean; body: string; luckyCss?: string; luckyBody?: string }>)[String(a.no)] : undefined;
  if (fx) {
    const fill = (s: string) => s
      .replaceAll('@N@', String(i))
      .replaceAll('@GROUND@', num(g.SAND - cy - 1))
      .replaceAll('@NT0@', num(-(cy - g.TOP)))
      .replaceAll('@NT1@', num(-(cy - g.TOP) + 1))
      .replaceAll('@DARKY@', num(g.SAND - 19));
    const luckyBody = fx.body && lk && fx.luckyBody;   // the lucky ribbon eel waves its whole shine strip instead
    css.push(fill(luckyBody ? fx.luckyCss! : fx.css));
    root = fill(fx.defs);
    before = fill(fx.before); after = fill(fx.after); inM = fill(fx.inM);
    // A body effect (ribbon eel) cuts the sprite into 1-cell slices that wave on their own; a lucky one cuts its whole
    // shine strip (lucky2.eel option A). The strip is defined once and each slice points at it, so it is embedded once.
    if (luckyBody && lk) {
      const [fw, fh, png] = lk;
      sprite = `<defs><image id="sp${i}" width="${LUCKY_FRAMES * fw}" height="${fh}" href="${href(png)}"/></defs>`
        + fill(luckyBody).replaceAll('<!--S-->', `<use class="l${i}" href="#sp${i}"/>`);
    } else if (fx.body && !lk) {
      sprite = `<defs><image id="sp${i}" width="${4 * w}" height="${h}" href="${href(a.strip)}"/></defs>`
        + fill(fx.body).replaceAll('<!--S-->', `<use class="s${i}" href="#sp${i}"/>`);
    }
    if (fx.wrapOpen) sprite = `${fill(fx.wrapOpen)}${sprite}</g>`;
    if (fx.flash) sprite = `<g class="br">${sprite}</g>`;
    if (before.includes('<!--E-->') || after.includes('<!--E-->') || inM.includes('<!--E-->')) {
      before = before.replaceAll('<!--E-->', sprite); after = after.replaceAll('<!--E-->', sprite); inM = inM.replaceAll('<!--E-->', sprite);
    }
  }
  const body = `<g class="m${i}">${inM}<g class="o${i}"><g class="f${i}">${before}${sprite}${after}</g></g></g>`;
  return { css: css.join(''), root, body };
}
