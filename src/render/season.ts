// The season's look: one picture laid over the empty tank (water tint, surface, ground and one prop) and a few
// things that drift in front of it. Everything moves a whole cell at a time, like the rest of the tank.
import { SEASON_ART, SNOW_BASE, SNOW_SHADOW } from '../assets/generated/seasons';
import { image, num } from './svg';
import { Prng } from '../lib/prng';
import type { Season } from '../engine/season';
import type { Geo } from './fish';

type Theme = 'day' | 'night';
/** Over the sand, under the decor. The same picture fits every water state. */
export function seasonBack(season: Season, tier: number, th: Theme): string {
  const c = (SEASON_ART as Record<string, { x: number; y: number; w: number; h: number; png: string }>)[`${tier}-${th}-${season}`];
  return image(c.png, c.x, c.y, c.w, c.h);
}

/** Decor shadows are blended with the sand under them, so on snow they would read as sandy plates: repaint those cells. */
export function snowShadow(tier: number, slot: number, slotX: number, item: string, th: Theme): string {
  const rows = (SNOW_SHADOW as unknown as Record<string, Record<string, readonly string[]>>)[tier][item];
  const base = (SNOW_BASE as unknown as Record<string, readonly number[]>)[tier][slot];
  if (!rows || !base) return '';
  const [near, far] = th === 'day' ? ['#a9c4dc', '#c6daec'] : ['#4e6ea6', '#6484bc'];
  return `<g transform="translate(${slotX},${base})"><path fill="${near}" d="${rows[0]}"/><path fill="${far}" d="${rows[1]}"/></g>`;
}

const TINT: Record<Theme, Record<Season, readonly string[]>> = {
  day: { spring: ['#ff9cc8', '#ffd6e8', '#ffffff'], summer: ['#ffffff', '#fff3a8'], autumn: ['#d8452e', '#f08a24', '#f4c22c'], winter: ['#ffffff'] },
  night: { spring: ['#c47ab0', '#d8b0d0', '#c8d4f0'], summer: ['#cfe6ff', '#a8d0ff'], autumn: ['#a03c44', '#b8643c', '#b89040'], winter: ['#c4dcf8'] },
};
// Cells of one drifting piece, as a path: a petal, a small leaf in two poses, a snowflake.
const PETAL = ['M0,0h2v1h-2z', 'M1,0h1v1h-1zM0,1h1v1h-1z'];
const LEAF = ['M1,0h1v1h-1zM0,1h3v1h-3zM1,2h1v1h-1z', 'M0,0h2v1h-2zM1,1h2v1h-2zM0,2h1v1h-1z'];
const FALL: Record<Exclude<Season, 'summer'>, { n: number; secs: number; spread: number; sway: number }> = {
  spring: { n: 10, secs: 17, spread: 5, sway: 3 },
  autumn: { n: 6, secs: 21, spread: 6, sway: 4 },
  winter: { n: 18, secs: 15, spread: 6, sway: 1 },
};

/** Petals, leaves or snow that sink through the water, or glitter on the surface in summer. */
export function seasonDrift(season: Season, g: Geo, th: Theme, rnd: Prng): { css: string; body: string } {
  const c = TINT[th][season];
  if (season === 'summer') {
    let body = '';
    for (let k = 0; k < 9; k++) {
      const x = g.XL + 8 + Math.floor(((g.XR - g.XL - 20) * (k + rnd.random() * 0.8)) / 9), y = g.TOP - 3 + (k % 3);
      body += `<path class="sg" style="animation-delay:${num(-k * 0.7)}s" transform="translate(${x},${y})" fill="${c[k % 2]}" d="M1,0h1v3h-1zM0,1h3v1h-3z"/>`;
    }
    return { css: '.sg{animation:sg 4.2s steps(1) infinite;opacity:0}@keyframes sg{0%{opacity:1}14%{opacity:0}28%{opacity:1}36%{opacity:0}}', body };
  }
  const f = FALL[season], drop = g.SAND - g.TOP + 4, s = f.sway;
  const sway = s === 1 ? '0%{transform:translateX(0)}50%{transform:translateX(1px)}'
    : Array.from({ length: 2 * s }, (_, k) => `${num((k * 50) / s)}%{transform:translateX(${k <= s ? k : 2 * s - k}px)}`).join('');
  let css = `.sf{animation:sf ${f.secs}s steps(${drop}) infinite}@keyframes sf{from{transform:translateY(0)}to{transform:translateY(${drop}px)}}`
    + `.ss{animation:ss ${s === 1 ? 2.4 : 4.8}s steps(1) infinite}@keyframes ss{${sway}}`;
  const flip = season !== 'winter';
  if (flip) css += '.sq0{animation:sq0 2.4s steps(1) infinite}@keyframes sq0{0%{opacity:1}50%{opacity:0}}.sq1{opacity:0;animation:sq1 2.4s steps(1) infinite}@keyframes sq1{0%{opacity:0}50%{opacity:1}}';
  let body = '';
  for (let k = 0; k < f.n; k++) {
    const x = g.XL + 4 + Math.floor(((g.XR - g.XL - 12) * (k + rnd.random() * 0.9)) / f.n);
    const start = -((((k * 7) % f.n) + rnd.random()) / f.n) * (f.secs + (k % 3) * f.spread);
    const secs = f.secs + (k % 3) * f.spread, fill = c[k % c.length], d1 = num(-rnd.random() * 4.8);
    const [a, b] = season === 'spring' ? PETAL : LEAF;
    const piece = flip ? `<path class="sq0" style="animation-delay:${d1}s" fill="${fill}" d="${a}"/><path class="sq1" style="animation-delay:${d1}s" fill="${fill}" d="${b}"/>`
      : `<rect width="${k % 4 ? 1 : 2}" height="${k % 4 ? 1 : 2}" fill="${fill}"/>`;
    body += `<g transform="translate(${x},${g.TOP - 3})"><g class="sf" style="animation-duration:${secs}s;animation-delay:${num(start)}s"><g class="ss" style="animation-delay:${d1}s">${piece}</g></g></g>`;
  }
  return { css, body };
}
