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

const EASE: Record<string, (t: number) => number> = {
  linear: (t) => t, ease: bezier(0.25, 0.1, 0.25, 1), 'ease-in': bezier(0.42, 0, 1, 1), 'ease-out': bezier(0, 0, 0.58, 1), 'ease-in-out': EASE_IN_OUT,
};
function easeOf(fn: string): ((t: number) => number) | null {
  if (EASE[fn]) return EASE[fn];
  const m = fn.replace(/ /g, '').match(/^cubic-bezier\(([-\d.]+),([-\d.]+),([-\d.]+),([-\d.]+)\)$/);
  return m ? bezier(+m[1], +m[2], +m[3], +m[4]) : null;
}
/** Python's round(): halves go to the even neighbour, so the Worker matches the design files exactly. */
function pyRound(v: number, digits = 0): number {
  const f = 10 ** digits, x = v * f, r = Math.round(x);
  const out = Math.abs(x - Math.trunc(x)) === 0.5 && r % 2 !== 0 ? r - 1 : r;
  return (out / f) || 0;
}
function parseTranslate(t: string): [number, number] {
  let x = 0, y = 0;
  for (const m of t.matchAll(/(translate[XY]?)\(([^)]*)\)/g)) {
    const v = m[2].split(',').map((u) => parseFloat(u.replace(/px/g, '')));
    if (m[1] === 'translateX') x += v[0]; else if (m[1] === 'translateY') y += v[0]; else { x += v[0]; y += v.length > 1 ? v[1] : 0; }
  }
  return [x, y];
}

/** snap.explode: rewrite a small move as step-end keyframes on whole pixels (opacity to 0.1). null when it can't. */
export function explode(kf: string, fn: string, limit = 60): string | null {
  if (/@N|animation-timing-function/.test(kf)) return null;
  const rests = new Set([...kf.matchAll(/transform:([^;}]*)/g)].map((m) => m[1].replace(/translate[XY]?\([^)]*\)/g, '').trim()));
  if (rests.size !== 1) return null;
  let rest = [...rests][0]; rest = rest ? ` ${rest}` : '';
  const e = easeOf(fn);
  if (!e) return null;
  const frames: { pc: number; props: Record<string, string> }[] = [];
  for (const m of kf.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const props: Record<string, string> = {};
    for (const p of m[2].matchAll(/([\w-]+)\s*:\s*([^;]+)/g)) props[p[1]] = p[2];
    if (Object.keys(props).some((k) => k !== 'transform' && k !== 'opacity')) return null;
    for (let sp of m[1].split(',')) {
      sp = sp.trim();
      frames.push({ pc: sp === 'from' ? 0 : sp === 'to' ? 100 : parseFloat(sp.replace(/%$/, '')), props });
    }
  }
  frames.sort((a, b) => a.pc - b.pc);
  type V = number | [number, number];
  const track = (key: string, conv: (s: string) => V): [number, V][] | null => {
    const pts: [number, V][] = frames.filter((f) => key in f.props).map((f) => [f.pc, conv(f.props[key])]);
    if (!pts.length) return null;
    if (pts[0][0] > 0) pts.unshift([0, conv(key === 'transform' ? 'none' : '1')]);
    if (pts[pts.length - 1][0] < 100) pts.push([100, conv(key === 'transform' ? 'none' : '1')]);
    return pts;
  };
  const trk = track('transform', (t) => (t.trim() === 'none' ? [0, 0] : parseTranslate(t)));
  if (!trk) return null;
  const opk = track('opacity', (o) => parseFloat(o));
  const at = (pts: [number, V][], pc: number): V => {
    for (let k = 0; k + 1 < pts.length; k++) {
      const [a, va] = pts[k], [b, vb] = pts[k + 1];
      if (a <= pc && pc <= b) {
        if (b === a) return vb;
        const t = e((pc - a) / (b - a));
        if (Array.isArray(va)) { const w = vb as [number, number]; return [va[0] + (w[0] - va[0]) * t, va[1] + (w[1] - va[1]) * t]; }
        return va + ((vb as number) - va) * t;
      }
    }
    return pts[pts.length - 1][1];
  };
  const out: [number, number, number, number | null][] = [];
  let last = '';
  const N = 400;
  for (let i = 0; i <= N; i++) {
    const pc = (100 * i) / N;
    const [x, y] = at(trk, pc) as [number, number];
    const st: [number, number, number | null] = [pyRound(x), pyRound(y), opk ? pyRound(at(opk, pc) as number, 1) : null];
    const key = st.join(',');
    if (key !== last) { out.push([pc, ...st]); last = key; }
  }
  if (out.length > limit) return null;
  // The class timing becomes step-end, so the stops need no timing of their own (same picture as snap.py's output,
  // compacted the way the exporter's compact_steps() does it).
  const op = (o: number | null) => (o === null ? '' : `;opacity:${o}`);
  const px = (v: number) => (v === 0 ? '0' : `${v}px`);
  const pct = (v: number) => String(+v.toFixed(2));
  let body = '';
  for (const [pc, x, y, o] of out) body += `${pct(pc)}%{transform:translate(${px(x)},${px(y)})${rest}${op(o)}}`;
  const [lpc, lx, ly, lo] = out[out.length - 1];
  if (lpc < 100) body += `100%{transform:translate(${px(lx)},${px(ly)})${rest}${op(lo)}}`;
  return body;
}

/**
 * snap.snap step 3 for everything else (bubbles, specks, effects whose numbers are filled in at render time): a translate
 * animation with one timing becomes step-end keyframes on whole pixels when that takes 60 stops or fewer, otherwise a
 * one-axis whole-pixel move gets steps(cells). Effects without placeholders were already snapped by the exporter.
 */
/** Bubbles, specks and placeholder effects repeat across requests in one isolate, so their snapped stops are kept. */
const MEMO = new Map<string, string | null>();
export function snapCss(css: string): string {
  // One pass to learn each animation's timing, one to rewrite keyframes, one to rewrite the class timings: render-time CPU
  // matters on the free plan, so no per-animation scans of the whole stylesheet.
  const KF = /@keyframes ([\w-]+)\{((?:[^{}]*\{[^{}]*\})*)\}/g;
  const USE = /(\.[\w-]+\{animation:)([\w-]+)( [\d.]+s )([\w-]+(?:\([^)]*\))?)/g;
  const fns = new Map<string, Set<string>>();
  for (const u of css.matchAll(USE)) {
    const set = fns.get(u[2]) ?? new Set<string>(); set.add(u[4]); fns.set(u[2], set);
  }
  const retime = new Map<string, string>();
  const out = css.replace(KF, (all, name: string, kf: string) => {
    if (/^[mo]\d+$/.test(name) || !kf.includes('translate')) return all;   // the cruise and bob are snapped by hand
    const set = fns.get(name);
    if (!set || set.size !== 1) return all;
    const fn = [...set][0];
    if (fn.startsWith('step')) return all;   // already snapped (pre-snapped effects, sprite frames)
    const key = `${fn}|${kf}`;
    let body = MEMO.get(key);
    if (body === undefined) { body = explode(kf, fn); if (MEMO.size < 512) MEMO.set(key, body); }
    if (body !== null) { retime.set(name, 'step-end'); return `@keyframes ${name}{${body}}`; }
    if (/scale|rotate|@N/.test(kf)) return all;
    const xs = [...kf.matchAll(/transform:([^;}]*)/g)].map((t) => parseTranslate(t[1]));
    if (xs.length && xs.every(([x, y]) => Number.isInteger(x) && Number.isInteger(y)) && (xs.every(([x]) => x === 0) || xs.every(([, y]) => y === 0))) {
      const d = Math.max(...xs.map(([x, y]) => Math.max(Math.abs(x), Math.abs(y))));
      if (d >= 1) retime.set(name, `steps(${d})`);
    }
    return all;
  });
  if (!retime.size) return out;
  return out.replace(USE, (all, a: string, name: string, dur: string) => (retime.has(name) ? `${a}${name}${dur}${retime.get(name)}` : all));
}
