// Language plants: a port of scene3.plant (checked against test/fixtures/plants.json).
import { ramp, blend } from './colour';
import type { PixelLayer } from './svg';
import type { Tier } from '../engine/tank';

export type PlantKind = 'grass' | 'kelp' | 'sword' | 'round';
/** Python round(): halves go to the even neighbour. */
export function pyRound(x: number): number {
  const f = Math.floor(x), d = x - f;
  if (Math.abs(d - 0.5) < 1e-12) return f % 2 === 0 ? f : f + 1;
  return Math.round(x);
}
const int = Math.trunc;

/** Calls put(x, y, role) like scene3.plant calls px. role: 'dk' | 'b' | 'lt'. */
export function plantPixels(x: number, base: number, h: number, kind: PlantKind, put: (x: number, y: number, role: 'dk' | 'b' | 'lt') => void) {
  if (kind === 'grass') {
    const blades: [number, number][] = [[0, 1.0], [2, 0.8], [-2, 0.7], [4, 0.55], [-4, 0.5], [1, 0.4], [-1, 0.85]];
    blades.forEach(([off, ln], k) => {
      const hh = int(h * ln);
      for (let j = 0; j < hh; j++) {
        const xx = x + off + int(pyRound(Math.sin(j / 4 + k) * 1.2));
        put(xx, base - j, j > hh - 3 ? 'lt' : k % 2 ? 'dk' : 'b');
      }
    });
  } else if (kind === 'kelp') {
    for (let j = 0; j < h; j++) {
      const xx = x + int(pyRound(Math.sin(j / 5) * 1.5));
      put(xx, base - j, 'dk'); put(xx + 1, base - j, 'b');
      if (j % 4 === 2 && j > 2) {
        const d = Math.floor(j / 4) % 2 ? 1 : -1;
        for (let k = 1; k < 4; k++) put(xx + (d > 0 ? k * d : -k + 1) + (d > 0 ? 1 : -1), base - j + (k > 1 ? 1 : 0), k === 1 ? 'lt' : 'b');
      }
    }
  } else if (kind === 'sword') {
    [-0.9, -0.5, -0.15, 0.2, 0.55, 0.95].forEach((ang, k) => {
      const ln = h * (1 - Math.abs(ang) * 0.35);
      for (let j = 0; j < int(ln); j++) {
        const f = j / ln;
        const xx = x + int(pyRound(Math.sin(ang) * j * 0.55 + ang * f * f * 6));
        const yy = base - int(j * Math.cos(ang * 0.6));
        put(xx, yy, f > 0.85 ? 'lt' : k % 2 ? 'dk' : 'b');
        if (f > 0.25 && f < 0.8) put(xx + (ang >= 0 ? 1 : -1), yy, k % 2 ? 'b' : 'lt');
      }
    });
  } else {
    for (let j = 0; j < h; j++) {
      put(x, base - j, 'dk');
      if (j % 5 === 3) {
        for (const [dx, dy] of [[-1, 0], [-2, 0], [-2, -1], [-3, -1], [-1, -1]]) put(x + dx, base - j + dy, 'b');
        put(x - 2, base - j - 1, 'lt');
      }
      if (j % 5 === 0 && j > 0) {
        for (const [dx, dy] of [[1, 0], [2, 0], [2, -1], [3, -1], [1, -1]]) put(x + dx, base - j + dy, 'b');
        put(x + 2, base - j - 1, 'lt');
      }
    }
    for (const dx of [-1, 0, 1]) put(x + dx, base - h, 'lt');
  }
}
export function drawPlant(layer: PixelLayer, x: number, base: number, h: number, colour: string, kind: PlantKind) {
  const R = ramp(colour);
  plantPixels(x, base, h, kind, (px, py, role) => layer.put(px, py, R[role]));
}

export interface PlantSpec { color: string; kind: PlantKind; share: number }
const dune = (x: number) => int(71 + 2 * Math.sin(x / 17) + Math.sin(x / 7));

/** Where each tier puts its language plants (tiers.py / bgpolish.py). */
export function drawLanguagePlants(layer: PixelLayer, tier: Tier, th: 'day' | 'night', plants: PlantSpec[]) {
  if (tier === 1) {
    const p = plants[0];
    if (p) drawPlant(layer, 70, 74, p.kind === 'kelp' ? 30 : p.kind === 'sword' ? 14 : 18, p.color, p.kind);
  } else if (tier === 2) {
    const xs = [16, 6 + int(236 * 0.33), 6 + int(236 * 0.5), 6 + int(236 * 0.9)];
    plants.slice(0, 4).forEach((p, i) => {
      const h = p.kind === 'sword' ? int(10 + p.share * 0.9 * 55) : int(10 + p.share * 1.5 * 55);
      drawPlant(layer, xs[i], 73, h, p.color, p.kind);
    });
  } else if (tier === 3) {
    const xs = [14, 80, 214, 234];
    plants.slice(0, 4).forEach((p, i) => {
      const x = xs[i];
      const hh = { kelp: 48 - (x % 5), sword: 20, grass: 14, round: 12 }[p.kind];
      drawPlant(layer, x, 69, hh, p.color, p.kind);
    });
  } else {
    // tier 4: the kelp forest on the right takes the language colours (or plain green with none)
    const green = th === 'day' ? '#2f9e58' : '#1f6e48';
    ([[200, 60], [212, 66], [226, 54], [236, 40]] as const).forEach(([x, hh], i) => {
      const kc = plants.length ? blend(plants[i % plants.length].color, green, 0.45) : green;
      drawPlant(layer, x, dune(x), hh, kc, 'kelp');
    });
  }
}
