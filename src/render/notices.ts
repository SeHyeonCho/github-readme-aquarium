// USER NOT FOUND / CHANGING THE WATER cards: still pictures, always sent with 200.
// Drawn as <path> pixels from run-length data, not as a scaled PNG <image>: browsers may smooth a scaled
// <image> in an SVG shown through <img> (GitHub README), which made these cards look blurry.
import { NOTICES } from '../assets/generated/notices';
import { PixelLayer } from './svg';
import type { Theme } from './aquarium';
export type NoticeKind = 'notFound' | 'outage';

type Rle = { w: number; h: number; pal: readonly string[]; runs: string };
const drawn = new Map<string, string>();

/** Run-length pixels (tools/export/rle.py) -> one <path> per colour. */
export function rlePaths(a: Rle): string {
  const layer = new PixelLayer();
  let x = 0, y = 0;
  for (let i = 0; i < a.runs.length; i += 2) {
    const c = a.runs.charCodeAt(i) - 48, n = a.runs.charCodeAt(i + 1) - 48;
    if (c > 0) layer.rect(x, y, x + n, y + 1, a.pal[c - 1]);
    x += n;
    if (x >= a.w) { x = 0; y++; }
  }
  return layer.toSvg();
}

export function renderNotice(kind: NoticeKind, theme: Theme, scale: 2 | 3 | 4): string {
  const key = `${kind}-${theme}`;
  let art = drawn.get(key);
  if (art === undefined) { art = rlePaths(NOTICES[kind][theme] as Rle); drawn.set(key, art); }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${248 * scale}" height="${136 * scale}" viewBox="0 0 248 136" shape-rendering="crispEdges">${art}</svg>`;
}
