// Deterministic render randomness (lanes, timing). Seeded from SHA-256 so a user's tank never jumps between requests.
import { sha256 } from './sha256';
export class Prng {
  private s: number;
  constructor(seed: string | number) {
    if (typeof seed === 'number') this.s = seed >>> 0 || 1;
    else { const h = sha256(seed); this.s = ((h[0] << 24) | (h[1] << 16) | (h[2] << 8) | h[3]) >>> 0 || 1; }
  }
  /** mulberry32 */
  random(): number {
    let t = (this.s = (this.s + 0x6d2b79f5) >>> 0);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  uniform(a: number, b: number) { return a + (b - a) * this.random(); }
  int(a: number, b: number) { return a + Math.floor(this.random() * (b - a + 1)); }   // inclusive, like randint
  shuffle<T>(xs: T[]): T[] {
    const a = [...xs];
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(this.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  }
}
