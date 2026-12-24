import { describe, it, expect } from 'vitest';
import { Resvg } from '@resvg/resvg-js';
import { PROFILES } from '../fixtures/snapshots';
import { computeState } from '../../src/engine/state';
import { renderAquarium } from '../../src/render/aquarium';
import { renderCollection } from '../../src/render/collection';
import { SPECIES } from '../../src/assets/generated/species';
import { FONT_DIGITS } from '../../src/render/text';
import { renderNotice, rlePaths } from '../../src/render/notices';
import { NOTICES } from '../../src/assets/generated/notices';

function checks(svg: string, maxBytes: number) {
  expect(svg.startsWith('<svg')).toBe(true);
  expect(svg).not.toMatch(/<script|\son[a-z]+=|javascript:/i);
  for (const m of svg.matchAll(/href="([^"]*)"/g)) expect(m[1]).toMatch(/^data:image\/png;base64,|^#/);
  // pixelated must be the last image-rendering value: Chrome reads optimizeSpeed as smooth scaling.
  expect(svg).toContain('image-rendering:pixelated}');
  expect(svg).not.toMatch(/image-rendering:pixelated;image-rendering:optimizeSpeed/);
  expect(svg.indexOf('image-rendering:optimizeSpeed')).toBeLessThan(svg.indexOf('image-rendering:pixelated'));
  expect(svg).toContain('prefers-reduced-motion');
  expect(new TextEncoder().encode(svg).length).toBeLessThanOrEqual(maxBytes);
  // Elements moved by CSS transform animations must not carry their own transform attribute (it would be overridden).
  const moving = new Set([...svg.matchAll(/@keyframes ([\w-]+)\{((?:[^{}]*\{[^{}]*\})*)\}/g)].filter((m) => m[2].includes('transform')).map((m) => m[1]));
  const animated = new Set([...svg.matchAll(/\.([a-z][\w-]*)\{animation:([\w-]+)/g)].filter((m) => moving.has(m[2])).map((m) => m[1]));
  expect(moving.size).toBeGreaterThan(0);
  for (const m of svg.matchAll(/<[a-z]+ [^>]*class="([^"]+)"[^>]*>/g)) {
    if (m[1].split(' ').some((c) => animated.has(c))) expect(m[0]).not.toMatch(/ transform="/);
  }
  const png = new Resvg(svg).render(); // throws on invalid XML
  expect(png.width).toBeGreaterThan(0);
}

describe('svg', () => {
  for (const [key, p] of Object.entries(PROFILES)) {
    const s = computeState(p.snap, p.today);
    for (const theme of ['day', 'night'] as const) {
      // 140 KB: the 1-cell motion rule writes small moves out as stops (the design's own example grew 76 → 102 KB).
      it(`${key} ${theme}: aquarium`, () => checks(renderAquarium(s, { theme, scale: 2, seedId: p.snap.id }).svg, 140_000));
      it(`${key} ${theme}: collection`, () => checks(renderCollection(s, { theme, scale: 2, seedId: p.snap.id }), 250_000));
    }
  }
  it('same state, same picture', () => {
    const p = PROFILES.veteran; const s = computeState(p.snap, p.today);
    expect(renderAquarium(s, { theme: 'day', scale: 3, seedId: 1 }).svg).toBe(renderAquarium(s, { theme: 'day', scale: 3, seedId: 1 }).svg);
  });
  it('scale only changes width/height', () => {
    const p = PROFILES.student; const s = computeState(p.snap, p.today);
    const a = renderAquarium(s, { theme: 'day', scale: 2, seedId: 1 }).svg;
    const b = renderAquarium(s, { theme: 'day', scale: 4, seedId: 1 }).svg;
    expect(a).toMatch(/width="496" height="272"/); expect(b).toMatch(/width="992" height="544"/);
    expect(a.replace(/width="\d+" height="\d+"/, '')).toBe(b.replace(/width="\d+" height="\d+"/, ''));
  });
  it('a thousands comma has a tail below the baseline, so 1,234 does not read as 1.234', () => {
    const comma = FONT_DIGITS[','], digit = FONT_DIGITS['0'];
    expect(comma.length).toBe(digit.length + 1);
    expect(comma[comma.length - 1]).toBe('10');
    expect(comma[0].length).toBe(2);              // same width as before, so nothing moves
  });
  it('notices are valid pictures', () => {
    for (const k of ['notFound', 'outage'] as const) for (const t of ['day', 'night'] as const) {
      const svg = renderNotice(k, t, 2);
      expect(svg).not.toContain('<image');      // drawn as <path> pixels, so no browser can smooth it
      expect(new Resvg(svg).render().width).toBe(496);
      const a = NOTICES[k][t];
      let px = 0; for (let i = 1; i < a.runs.length; i += 2) px += a.runs.charCodeAt(i) - 48;
      expect(px).toBe(a.w * a.h);                 // every row is whole, so nothing shifts
      expect(rlePaths(a).length).toBeGreaterThan(0);
    }
  });
});

describe('collection lucky cells (design 01: swimming fish + shine level)', () => {
  it('a lucky fish that fits its box swims in lucky colours; a big one stays still', () => {
    const p = PROFILES.heavy, s = computeState(p.snap, p.today);
    const svg = renderCollection(s, { theme: 'day', scale: 2, seedId: p.snap.id });
    let small = 0, big = 0;
    for (const f of s.collection) {
      if (!f.lucky) continue;
      const sp = SPECIES.find((x) => x.id === f.id);
      if (!sp) continue;
      if (sp.w <= 20 && sp.h <= 16) { expect(svg).toContain(sp.luckyStrip); expect(svg).not.toContain(sp.dexLucky[2]); small++; }
      else { expect(svg).toContain(sp.dexLucky[2]); big++; }
    }
    expect(small).toBeGreaterThan(0);
    expect(big).toBeGreaterThan(0);
  });
});
