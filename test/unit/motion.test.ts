import { describe, it, expect } from 'vitest';
import { PROFILES } from '../fixtures/snapshots';
import { computeState, type AquariumState } from '../../src/engine/state';
import { renderAquarium } from '../../src/render/aquarium';
import { snappedCruise, snapCss } from '../../src/render/motion';
import { SPECIES } from '../../src/content/species';
import { EFFECTS } from '../../src/assets/generated/effects';
import { SPECIES as ART } from '../../src/assets/generated/species';

const isInt = (v: number) => Math.abs(v - Math.round(v)) < 1e-9;

/** Every fish in the picture, with its cruise stops and the sprite's corner offset (its first nested <svg x/y>). */
function fishOf(svg: string) {
  const out: { i: string; stops: { x: number; y: number; fn: string }[]; sx: number; sy: number }[] = [];
  for (const m of svg.matchAll(/@keyframes m(\d+)\{((?:[^{}]*\{[^{}]*\})*)\}/g)) {
    const stops = [...m[2].matchAll(/\{transform:translate\(([-\d.]+)px,([-\d.]+)px\)(?:;animation-timing-function:([\w(),-]+))?\}/g)]
      .map((s) => ({ x: +s[1], y: +s[2], fn: s[3] ?? '' }));
    const at = svg.indexOf(`<g class="m${m[1]}">`);
    const sp = svg.slice(at).match(/<svg x="([-\d.]+)" y="([-\d.]+)"/)!;
    out.push({ i: m[1], stops, sx: +sp[1], sy: +sp[2] });
  }
  return out;
}

function allSpecies(): AquariumState {
  const p = PROFILES.heavy; const st = computeState(p.snap, p.today);
  const lucky: Record<number, number> = { 1: 4, 5: 2, 45: 3, 48: 1, 44: 2 };
  st.collection = SPECIES.map((s, k) => ({ id: s.id, ref: String(k + 1), rar: s.rar, kind: 'gacha' as const, day: '2026-01-01', count: 5, lucky: lucky[k + 1] ?? 0 }));
  return st;
}

describe('cell-snapped motion (option B)', () => {
  it('the cruise only stops on whole cells and steps one cell at a time', () => {
    for (const [w, h] of [[16, 10], [13, 7]]) {
      const ox = (w / 2) % 1, oy = (h / 2) % 1;
      const kf = snappedCruise([{ p: 0, x: 200.3, y: 40.2 }, { p: 45, x: 20.7, y: 40.2 }, { p: 50, x: 20.7, y: 40.2 }, { p: 95, x: 200.3, y: 40.2 }, { p: 100, x: 200.3, y: 40.2 }], ox, oy);
      const stops = [...kf.matchAll(/translate\(([-\d.]+)px,([-\d.]+)px\)(?:;animation-timing-function:([\w(),-]+))?/g)].map((s) => ({ x: +s[1], y: +s[2], fn: s[3] }));
      expect(stops.length).toBe(12 * 2 + 3);
      stops.forEach((s, k) => {
        expect(isInt(s.x - w / 2)).toBe(true);
        expect(isInt(s.y - h / 2)).toBe(true);
        if (k + 1 < stops.length) {
          const n = Math.max(Math.abs(stops[k + 1].x - s.x), Math.abs(stops[k + 1].y - s.y));
          expect(s.fn).toBe(n ? `steps(${Math.round(n)})` : 'step-end');
        }
      });
      // still ease-in-out: the legs are short at both ends and long in the middle
      const d = stops.slice(0, 12).map((s, k) => Math.abs(stops[k + 1].x - s.x));
      expect(d[0]).toBeLessThan(d[6]);
      expect(d[11]).toBeLessThan(d[6]);
    }
  });

  it('every fish in every picture sits on the pixel grid', () => {
    const states: [string, AquariumState][] = Object.entries(PROFILES).map(([k, p]) => [k, computeState(p.snap, p.today)]);
    states.push(['all', allSpecies()]);
    for (const [key, s] of states) {
      for (const theme of ['day', 'night'] as const) {
        const pins = key === 'all' ? ['44', '45', '40', '47', '48', '43', '1', '5', '25', '41'].map((ref) => ({ ref })) : [];
        const { svg } = renderAquarium(s, { theme, scale: 2, seedId: 7, pins });
        const fish = fishOf(svg);
        expect(fish.length).toBeGreaterThan(0);
        for (const f of fish) {
          for (const st of f.stops) {
            expect(isInt(st.x + f.sx), `${key} m${f.i} x`).toBe(true);
            expect(isInt(st.y + f.sy), `${key} m${f.i} y`).toBe(true);
          }
        }
        expect(svg).not.toMatch(/\.m\d+\{animation:m\d+ [\d.]+s ease/);
        for (const m of svg.matchAll(/@keyframes o\d+\{([^}]*\}[^}]*\})\}/g)) expect(m[1]).toBe('0%{transform:translateY(0)}100%{transform:translateY(1px)}');
        expect(svg).toMatch(/\.o\d+\{animation:o\d+ [\d.]+s steps\(2,jump-none\)/);
      }
    }
  });

  it('other moves land on whole pixels: short ones as step-end stops, long one-axis ones as steps(cells) (snap.py rule 3)', () => {
    const css = '.b{animation:up 6s linear infinite}@keyframes up{from{transform:translateY(0)}to{transform:translateY(-58px)}}'
      + '.c{animation:cc 3s ease-in-out infinite}@keyframes cc{0%{transform:translate(0,0) scaleX(-1)}50%{transform:translate(3px,-2.6px) scaleX(-1)}100%{transform:translate(0,0) scaleX(-1)}}'
      + '.d{animation:dd 9s linear infinite}@keyframes dd{0%{transform:translateX(0)}100%{transform:translateX(200px)}}'
      + '.r{animation:rr 2s ease-in 0s infinite}@keyframes rr{0%{transform:scale(1)}100%{transform:scale(2) translateX(4px)}}'
      + '.m3{animation:m3 9s linear 0s infinite}@keyframes m3{0%{transform:translate(10px,4px)}100%{transform:translate(2px,4px)}}';
    const out = snapCss(css);
    // Expected strings come from design-src/tank3/snap.py (+ the exporter's compact_steps) run on the same input.
    expect(out).toContain('.b{animation:up 6s step-end infinite}@keyframes up{0%{transform:translate(0,0)}1%{transform:translate(0,-1px)}2.75%{transform:translate(0,-2px)}');
    expect(out.match(/@keyframes up\{(.*?)\}\}/)![1].split('}').filter(Boolean).length).toBe(60); // 59 cells + the 100% stop
    expect(out).toContain('@keyframes cc{0%{transform:translate(0,0) scaleX(-1)}14.25%{transform:translate(1px,0) scaleX(-1)}15.25%{transform:translate(1px,-1px) scaleX(-1)}');
    expect(out).toContain('.d{animation:dd 9s steps(200) infinite}');
    expect(out).not.toMatch(/translate\([^)]*\d\.\d/);
    expect(out).toContain('.r{animation:rr 2s ease-in');
    expect(out).toContain('.m3{animation:m3 9s linear');
  });
});

describe('final high-grade effects (12-18)', () => {
  it('no effect is waiting on a decision', () => {
    expect(JSON.stringify(EFFECTS)).not.toContain('pending');
    for (const no of [23, 25, 40, 41, 43, 44, 45, 47, 48]) expect(EFFECTS[String(no) as keyof typeof EFFECTS], `#${no}`).toBeTruthy();
  });

  it('resized sprites match the design (shrimp 14x8, nautilus 16x12, firefly squid 18x10)', () => {
    const wh = (id: string) => { const s = ART.find((a) => a.id === id)!; return [s.w, s.h]; };
    expect(wh('little-shrimp')).toEqual([14, 8]);
    expect(wh('nautilus')).toEqual([16, 12]);
    expect(wh('firefly-squid')).toEqual([18, 10]);
  });

  it('the ribbon eel waves in slices but embeds its picture once; a lucky fish animates its shine', () => {
    const st = allSpecies();
    st.collection = st.collection.map((f) => (f.ref === '44' ? { ...f, lucky: 0 } : f));
    const { svg } = renderAquarium(st, { theme: 'day', scale: 2, seedId: 3, pins: [{ ref: '44' }, { ref: '1' }] });
    const eel = ART.find((a) => a.id === 'ribbon-eel')!;
    expect(svg.split(eel.strip).length - 1).toBe(1);
    expect((svg.match(/<use class="s(\d+)" href="#sp\1"\/>/g) ?? []).length).toBe(eel.w);
    expect(svg).toMatch(/\.l(\d+)\{animation:l\1 1\.56s steps\(12\)/);
  });
});
