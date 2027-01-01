import { describe, it, expect } from 'vitest';
import { Resvg } from '@resvg/resvg-js';
import { PROFILES } from '../fixtures/snapshots';
import { computeState } from '../../src/engine/state';
import { renderAquarium } from '../../src/render/aquarium';
import { renderCollection } from '../../src/render/collection';
import { SPECIES } from '../../src/assets/generated/species';
import { FONT_DIGITS } from '../../src/render/text';
import { renderNotice, rlePaths } from '../../src/render/notices';
import { SEASONS } from '../../src/engine/season';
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
  // Fish, effects, seasons and bubbles share one stylesheet: a class or keyframe name used twice breaks the earlier one.
  const names = [...svg.matchAll(/(\.[\w-]+)\{[^}]*animation:|@keyframes ([\w-]+)\{/g)].map((m) => m[1] ?? m[2]);
  expect(names.filter((n, i) => names.indexOf(n) !== i)).toEqual([]);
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
  for (const key of ['new-user', 'student', 'veteran'] as const) {
    it(`${key}: every season, day and night`, () => {
      const p = PROFILES[key]; const s = computeState(p.snap, p.today);
      for (const theme of ['day', 'night'] as const) {
        const plain = renderAquarium(s, { theme, scale: 2, seedId: p.snap.id }).svg;
        for (const season of SEASONS) {
          const { svg } = renderAquarium(s, { theme, scale: 2, seedId: p.snap.id, season });
          checks(svg, 140_000);
          expect(svg.length - plain.length, season).toBeLessThan(8_000);
          // the fish swim the same way in every season
          const cruise = (v: string) => v.match(/@keyframes m\d+\{.*?\}\}/g)!.join('');
          expect(cruise(svg)).toBe(cruise(plain));
          // petals, leaves and snow fall a whole cell at a time
          for (const m of svg.matchAll(/@keyframes s[fs]\{((?:[^{}]*\{[^{}]*\})*)\}/g)) expect(m[1]).not.toMatch(/\d\.\d+px/);
          if (season !== 'summer') expect(svg).toMatch(/\.sf\{animation:sf \d+s steps\((\d+)\) infinite\}@keyframes sf\{from\{transform:translateY\(0\)\}to\{transform:translateY\(\1px\)\}\}/);
        }
      }
    });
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
  it('NEW cell: lucky colours with a star or the new level, and the count to the next fish in the free space', () => {
    const p = PROFILES.student, base = computeState(p.snap, p.today);
    const draw = (recent: typeof base.recent, toNextFish = 3) =>
      renderAquarium({ ...base, recent, numbers: { ...base.numbers, toNextFish } }, { theme: 'day', scale: 2, seedId: 1 }).svg;
    const icon = (id: string, k: 'icon' | 'iconLucky') => SPECIES.find((s) => s.id === id)![k];
    const has = (svg: string, x: number, y: number, fill: string) => {       // is pixel (x, y) painted in that colour?
      for (const m of svg.matchAll(/<path fill="([^"]+)" d="([^"]+)"/g)) {
        if (m[1] === fill) for (const r of m[2].matchAll(/M(\d+),(\d+)h(\d+)/g)) if (+r[2] === y && x >= +r[1] && x < +r[1] + +r[3]) return true;
      }
      return false;
    };
    const full = draw([{ id: 'goldfish', lucky: 3 }, { id: 'neon-tetra', lucky: 1 }, { id: 'turtle', lucky: 0 }, { id: 'guppy', lucky: 2 }]);
    for (const [id, k] of [['goldfish', 'iconLucky'], ['neon-tetra', 'iconLucky'], ['turtle', 'icon'], ['guppy', 'iconLucky']] as const) expect(full).toContain(icon(id, k)[2]);
    expect(full).not.toContain(icon('goldfish', 'icon')[2]);
    expect(has(full, 27 + 16, 93, '#f6c43c')).toBe(true);                     // the star's centre, second cell
    expect(has(full, 7 + 15, 100, '#d6961e')).toBe(true);                     // the 3, first cell
    expect(has(full, 47 + 15, 100, '#d6961e')).toBe(false);                   // a plain new species has no mark
    const bar = (svg: string, n: number) => [0, 1, 2, 3, 4].map((q) => (has(svg, 8 + n * 20 + q * 7, 102, '#38a4d6') ? 1 : has(svg, 8 + n * 20 + q * 7, 102, '#b2c4d0') ? 0 : -1));
    expect(bar(full, 0)).toEqual([-1, -1, -1, -1, -1]);
    expect(bar(draw([], 5), 0)).toEqual([0, 0, 0, 0, 0]);
    expect(bar(draw([{ id: 'turtle', lucky: 0 }], 4), 1)).toEqual([1, 0, 0, 0, 0]);
    expect(bar(draw([{ id: 'turtle', lucky: 0 }, { id: 'guppy', lucky: 0 }], 1), 2)).toEqual([1, 1, 1, 1, 0]);
    // Nothing is drawn past the cell (x 5-88) on the way to the next one (from x 92).
    for (let n = 0; n < 4; n++) for (let y = 90; y < 106; y++) for (const x of [89, 90, 91]) {
      const svg = draw([{ id: 'turtle', lucky: 0 }, { id: 'guppy', lucky: 0 }, { id: 'koi', lucky: 0 }].slice(0, n));
      for (const c of ['#1e2c36', '#708492', '#b2c4d0', '#38a4d6']) if (has(svg, x, y, c)) throw new Error(`n=${n} (${x},${y}) ${c}`);
    }
  });
  it('a lucky icon is the same size as the plain one', () => {
    for (const s of SPECIES) expect(s.iconLucky.slice(0, 2)).toEqual(s.icon.slice(0, 2));
  });
});

describe('swim speed', () => {
  it('a holiday fish can swim at its own pace; the others keep the pace of their size', () => {
    const st = computeState(PROFILES.starter.snap, PROFILES.starter.today);
    const day = st.collection[0].day;
    st.collection = [{ ...st.collection[0], id: 'pouch-puffer', ref: 'H3', rar: 0, kind: 'event', day, lucky: 0 }, { ...st.collection[0], id: 'angelfish', ref: '26', rar: 2, kind: 'gacha', day, lucky: 0 }];
    const svg = renderAquarium(st, { theme: 'day', scale: 2, seedId: 1, pins: [{ ref: 'H3' }, { ref: '26' }] }).svg;
    const times = [...svg.matchAll(/\.s\d+\{animation:s\d+ ([\d.]+)s steps\(4\)/g)].map((m) => m[1]);
    expect(times).toContain('1.2');   // pouch puffer: slow enough to see it puff up
    expect(times).toContain('0.8');   // angelfish: size T
    expect(renderCollection(st, { theme: 'day', scale: 2, seedId: 1 })).toMatch(/\.d\d+\{animation:d\d+ 1\.2s steps\(4\)/);
  });
});
