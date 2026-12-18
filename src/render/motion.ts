// Cell-snapped motion (design tank3/snap.py, option B chosen 12-18): a sprite never rests between two pixel cells.
import { num } from './svg';

/** cubic-bezier(p1x,p1y,p2x,p2y) as y(t), solved by bisection like snap.bez. */
function bezier(p1x: number, p1y: number, p2x: number, p2y: number) {
  return (t: number): number => {
    let lo = 0, hi = 1;
    for (let k = 0; k < 40; k++) {
      const s = (lo + hi) / 2;
      const x = 3 * (1 - s) ** 2 * s * p1x + 3 * (1 - s) * s * s * p2x + s ** 3;
      if (x < t) lo = s; else hi = s;
    }
    const s = (lo + hi) / 2;
    return 3 * (1 - s) ** 2 * s * p1y + 3 * (1 - s) * s * s * p2y + s ** 3;
  };
}
const EASE_IN_OUT = bezier(0.42, 0, 0.58, 1);
const SEG = 12;
// The eased curve is the same for every fish, so it is worked out once.
const EASED = Array.from({ length: SEG }, (_, k) => EASE_IN_OUT(k / SEG));

/** A keyframe stop of the cruise: percent and a position in px. */
export interface Stop { p: number; x: number; y: number }

/**
 * Snap one ease-in-out cruise to whole cells. Each moving leg becomes 12 linear pieces whose ends sit on the eased curve,
 * rounded to the grid, and each piece moves with steps(cells) so every frame lands on a cell. ox/oy put the grid under the
 * sprite's top-left corner (half a cell for an odd width or height), not under the fish's centre.
 */
export function snappedCruise(stops: Stop[], ox: number, oy: number): string {
  const rx = (v: number) => Math.round(v - ox) + ox, ry = (v: number) => Math.round(v - oy) + oy;
  const pts: { p: number; x: number; y: number; hold: boolean }[] = [];
  for (let k = 0; k + 1 < stops.length; k++) {
    const a = stops[k], b = stops[k + 1];
    if (a.x === b.x && a.y === b.y) { pts.push({ p: a.p, x: rx(a.x), y: ry(a.y), hold: true }); continue; }
    for (let j = 0; j < SEG; j++) {
      const e = EASED[j];
      pts.push({ p: a.p + ((b.p - a.p) * j) / SEG, x: rx(a.x + (b.x - a.x) * e), y: ry(a.y + (b.y - a.y) * e), hold: false });
    }
  }
  const last = stops[stops.length - 1];
  pts.push({ p: last.p, x: rx(last.x), y: ry(last.y), hold: false });
  let out = '';
  pts.forEach((q, i) => {
    let fn = '';
    if (i + 1 < pts.length) {
      const n = q.hold ? 0 : Math.round(Math.max(Math.abs(pts[i + 1].x - q.x), Math.abs(pts[i + 1].y - q.y)));
      fn = n ? `steps(${n})` : 'step-end';
    }
    out += `${num(Math.round(q.p * 1000) / 1000)}%{transform:translate(${num(q.x)}px,${num(q.y)}px)${fn ? `;animation-timing-function:${fn}` : ''}}`;
  });
  return out;
}

/**
 * snap.fix for everything else: a continuous animation whose keyframes only translate by whole pixels gets steps(largest move),
 * so bubbles, specks and trait effects also move a cell at a time. Animations that scale or rotate, or move by part of a pixel,
 * keep their timing, as in the design files.
 */
export function snapCss(css: string): string {
  const todo = new Map<string, number>();
  for (const m of css.matchAll(/@keyframes ([\w-]+)\{((?:[^{}]*\{[^{}]*\})*)\}/g)) {
    const [, name, kf] = m;
    if (/^[mo]\d+$/.test(name) || /scale|rotate/.test(kf)) continue;   // the cruise and bob are snapped by hand
    const vals: number[] = [];
    for (const g of kf.matchAll(/translate[XY]?\(([^)]*)\)/g)) for (const v of g[1].matchAll(/-?[\d.]+/g)) vals.push(Number(v[0]));
    if (!vals.length || vals.some((v) => !Number.isInteger(v))) continue;
    const d = Math.max(...vals.map(Math.abs));
    if (d >= 2) todo.set(name, d);
  }
  if (!todo.size) return css;
  return css.replace(/(\.[\w-]+\{animation:([\w-]+) [\d.]+s )(ease-in-out|ease-out|ease-in|linear|ease|cubic-bezier\([^)]*\))/g,
    (all, head: string, name: string) => (todo.has(name) ? `${head}steps(${todo.get(name)})` : all));
}
