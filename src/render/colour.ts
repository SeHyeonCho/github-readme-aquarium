// Python colorsys + fish2.ramp, ported exactly (truncating int(), float modulo).
type RGB = [number, number, number];
const fmod1 = (x: number) => ((x % 1) + 1) % 1;
export const hexToRgb = (h: string): RGB => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)) as RGB;
export const rgbToHex = (c: RGB) => '#' + c.map((v) => v.toString(16).padStart(2, '0')).join('');
function rgbToHls(r: number, g: number, b: number): RGB {
  const maxc = Math.max(r, g, b), minc = Math.min(r, g, b);
  const sumc = maxc + minc, rangec = maxc - minc, l = sumc / 2;
  if (minc === maxc) return [0, l, 0];
  const s = l <= 0.5 ? rangec / sumc : rangec / (2 - maxc - minc);
  const rc = (maxc - r) / rangec, gc = (maxc - g) / rangec, bc = (maxc - b) / rangec;
  let h = r === maxc ? bc - gc : g === maxc ? 2 + rc - bc : 4 + gc - rc;
  h = fmod1(h / 6);
  return [h, l, s];
}
function v(m1: number, m2: number, hue: number) {
  hue = fmod1(hue);
  if (hue < 1 / 6) return m1 + (m2 - m1) * hue * 6;
  if (hue < 0.5) return m2;
  if (hue < 2 / 3) return m1 + (m2 - m1) * (2 / 3 - hue) * 6;
  return m1;
}
function hlsToRgb(h: number, l: number, s: number): RGB {
  if (s === 0) return [l, l, l];
  const m2 = l <= 0.5 ? l * (1 + s) : l + s - l * s, m1 = 2 * l - m2;
  return [v(m1, m2, h + 1 / 3), v(m1, m2, h), v(m1, m2, h - 1 / 3)];
}
export function adj(c: RGB, l = 0, s = 0, hshift = 0): RGB {
  const [H, L, S] = rgbToHls(c[0] / 255, c[1] / 255, c[2] / 255);
  const out = hlsToRgb(fmod1(H + hshift), Math.max(0, Math.min(1, L + l)), Math.max(0, Math.min(1, S + s)));
  return out.map((x) => Math.trunc(x * 255)) as RGB;
}
export function ramp(hex: string) {
  const b = hexToRgb(hex);
  return { dk: rgbToHex(adj(b, -0.16, 0, 0.01)), b: rgbToHex(b), lt: rgbToHex(adj(b, 0.16, -0.05, -0.01)) };
}
/** scene3.blend */
export function blend(a: string, b: string, t: number): string {
  const x = hexToRgb(a), y = hexToRgb(b);
  return rgbToHex([0, 1, 2].map((i) => Math.trunc(x[i] * (1 - t) + y[i] * t)) as RGB);
}
