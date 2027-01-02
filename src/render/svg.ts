// Small string helpers for the render layer. Everything here returns strings; nothing reads the clock or the network.
export const num = (v: number): string => {
  const r = Math.round(v * 100) / 100;
  return Object.is(r, -0) ? '0' : String(r);
};
/** CSS for pixel-art <image>s. Order matters: the last value a browser understands wins. Chrome reads
 *  optimizeSpeed as smooth scaling, so it must come first and pixelated last (Chrome, Safari, Firefox 93+);
 *  crisp-edges covers older Firefox. */
export const PIXEL_IMAGE_CSS = 'image{image-rendering:optimizeSpeed;image-rendering:crisp-edges;image-rendering:pixelated}';
export const href = (b64: string) => `data:image/png;base64,${b64}`;
export function image(b64: string, x: number, y: number, w: number, h: number, extra = ''): string {
  return `<image${extra} x="${num(x)}" y="${num(y)}" width="${w}" height="${h}" href="${href(b64)}"/>`;
}
export const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

/** Pixels (x,y,colour) -> one <path> per colour, horizontal runs merged. Later pixels win, like PIL putpixel. */
const GRID = 256;   // every card fits in 256x256 viewBox units (aquarium 248x136, collection 248x224 with 54 species; 10 rows of 7 still fit)
export class PixelLayer {
  // Dense grid of palette indexes (0 = empty): far cheaper than a Map when a card fills big rectangles.
  private grid = new Uint16Array(GRID * GRID);
  private colours: string[] = [''];
  private index = new Map<string, number>();
  private count = 0;
  private maxY = -1;
  put(x: number, y: number, c: string) {
    if (x < 0 || y < 0 || x >= GRID || y >= GRID) return;
    let i = this.index.get(c);
    if (i === undefined) { i = this.colours.length; this.colours.push(c); this.index.set(c, i); }
    const k = y * GRID + x;
    if (this.grid[k] === 0) this.count++;
    this.grid[k] = i;
    if (y > this.maxY) this.maxY = y;
  }
  rect(x0: number, y0: number, x1: number, y1: number, c: string) {     // x1/y1 exclusive (scene3.rect)
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) this.put(x, y, c);
  }
  get size() { return this.count; }
  toSvg(extra = ''): string {
    const parts: string[][] = this.colours.map(() => []);
    const g = this.grid;
    for (let y = 0; y <= this.maxY; y++) {
      const row = y * GRID;
      for (let x = 0; x < GRID; ) {
        const c = g[row + x];
        if (c === 0) { x++; continue; }
        let n = 1;
        while (x + n < GRID && g[row + x + n] === c) n++;
        parts[c].push(`M${x},${y}h${n}v1h-${n}z`);
        x += n;
      }
    }
    let out = '';
    for (let c = 1; c < parts.length; c++) if (parts[c].length) out += `<path${extra} fill="${this.colours[c]}" d="${parts[c].join('')}"/>`;
    return out;
  }
}
