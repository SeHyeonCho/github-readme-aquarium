import { F35, D46 } from '../assets/generated/ui';
import type { PixelLayer } from './svg';

export type Font = Record<string, readonly string[]>;
export const FONT_SMALL = F35 as unknown as Font;   // 3x5 letters (labels, +N)
/** 4x6 digits (values). The exported comma stops at the baseline and reads as a dot (1.234), so it gets a tail one row below. */
export const FONT_DIGITS: Font = { ...(D46 as unknown as Font), ',': ['00', '00', '00', '00', '01', '01', '10'] };

/** scene3.tw: glyph widths + 1px gaps. Unknown characters count as a space. */
export function textWidth(s: string, font: Font = FONT_SMALL): number {
  let w = 0;
  for (const ch of s) w += (font[ch]?.[0].length ?? 3) + 1;
  return Math.max(0, w - 1);
}
/** scene3.txt into a pixel layer. */
export function drawText(layer: PixelLayer, x: number, y: number, s: string, col: string, font: Font = FONT_SMALL) {
  for (const ch of s) {
    const g = font[ch];
    if (!g) { x += 4; continue; }
    g.forEach((row, j) => { for (let i = 0; i < row.length; i++) if (row[i] === '1') layer.put(x + i, y + j, col); });
    x += g[0].length + 1;
  }
}
