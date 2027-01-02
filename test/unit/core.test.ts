import { describe, it, expect } from 'vitest';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { sha256, unit3 } from '../../src/lib/sha256';
import { ADDED_ON, SPECIES } from '../../src/content/species';
import { RULES, RULES_VERSION } from '../../src/content/rules';
import { ACHIEVEMENTS } from '../../src/content/achievements';
import { plantPixels, type PlantKind } from '../../src/render/plants';
import { ramp, blend } from '../../src/render/colour';
import { parsePins, parseQuery, readLogin, resolveSeason, resolveTheme } from '../../src/params/parse';
import { isSouthern, seasonOf } from '../../src/engine/season';
import { LOGIN_RE } from '../../src/github/client';
import { FISH_NAME } from '../../src/content/names';
import { EVENT_FISH_ORDER } from '../../src/content/events';

describe('sha256', () => {
  it('matches node:crypto', () => {
    for (const s of ['', 'a', '123:0', '583231:4096', 'x'.repeat(55), 'x'.repeat(56), 'x'.repeat(64), '한글:buddy', 'y'.repeat(1000)]) {
      expect(Buffer.from(sha256(s)).toString('hex')).toBe(createHash('sha256').update(s, 'utf8').digest('hex'));
    }
  });
  it('unit3 gives three numbers in [0,1)', () => {
    const [a, b, c] = unit3('1:1');
    for (const u of [a, b, c]) { expect(u).toBeGreaterThanOrEqual(0); expect(u).toBeLessThan(1); }
  });
});

describe('content that must never move', () => {
  it('species order is append-only', () => {
    // Changing anything here changes every user's collection. Add new species only at the end.
    expect(SPECIES.map((s) => s.id).join(' ')).toBe(
      'goldfish white-goldfish black-goldfish neon-tetra guppy blue-guppy betta sky-betta clownfish blue-tang yellow-tang pufferfish discus zebra-danio corydoras catfish koi golden-carp medaka rasbora platy swordtail baby-manta little-shark lanternfish angelfish golden-angel jellyfish pink-jellyfish seahorse crab turtle anglerfish humpback-whale great-white whale-shark salmon cleaner-wrasse flying-fish sturgeon goby-buddy red-sea-bream orca ribbon-eel little-shrimp nautilus hermit-crab firefly-squid oarfish royal-gramma piranha emperor-angelfish mandarinfish clown-triggerfish');
    expect(SPECIES.map((s) => s.no)).toEqual(SPECIES.map((_, i) => i + 1));
  });
  it('a ★ or ★★ species added after launch has the day it was added', () => {
    for (const s of SPECIES.slice(49)) if (s.rar <= 2) expect(s.addedOn ?? `${s.id} is missing in ADDED_ON`).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    for (const s of SPECIES.slice(0, 49)) expect(s.addedOn).toBe(undefined);
    for (const id of Object.keys(ADDED_ON)) expect(SPECIES.some((s) => s.id === id)).toBe(true);
  });
  it('every fish has a Korean and an English name, and the README calls it the same', () => {
    const ids = [...SPECIES.map((s) => s.id), ...EVENT_FISH_ORDER];
    for (const lang of ['ko', 'en'] as const) {
      expect([...FISH_NAME[lang].keys()].sort()).toEqual([...ids].sort());
      expect(new Set(FISH_NAME[lang].values()).size).toBe(ids.length);
      const readme = readFileSync(lang === 'ko' ? 'README.md' : 'README.en.md', 'utf8');
      const shown = [...readme.matchAll(/docs\/fish\/(\d\d)(?:_shadow)?\.\w+" alt="[^"]*"><br><b>([^<]+)<\/b>/g)];
      expect(shown.length).toBe(22);
      for (const [, no, name] of shown) expect(`${no} ${name}`).toBe(`${no} ${FISH_NAME[lang].get(SPECIES[Number(no) - 1].id)}`);
    }
  });
  it('result rules are pinned to RULES_VERSION', () => {
    expect(RULES_VERSION).toBe('2');
    expect(RULES).toMatchInlineSnapshot(`
      {
        "achievementLuckyChance": 0.015625,
        "buddyLuckyAt": [
          100,
          200,
          300,
          500,
        ],
        "buddyStages": [
          10,
          50,
        ],
        "contributionsPerTicket": 5,
        "luckyChance": 0.015625,
        "luckyChanceDuplicate": 0.03125,
        "luckyGuaranteedAt": 12,
        "luckyLevelChance": 0.125,
        "luckyLevelSteps": [
          4,
          12,
          25,
        ],
        "pity": 10,
        "streakBoostAt": 7,
        "twoStarChance": 0.25,
        "twoStarChanceOnStreak": 0.3,
        "weekStartsMonday": true,
      }
    `);
  });
  it('achievement ids are unique and point at real fish', () => {
    const ids = ACHIEVEMENTS.map((a) => a.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const a of ACHIEVEMENTS) expect(SPECIES.some((s) => s.id === a.fish)).toBe(true);
  });
});

describe('plants port', () => {
  const fx: Record<string, [number, number, number][]> = JSON.parse(readFileSync('test/fixtures/plants.json', 'utf8'));
  for (const key of Object.keys(fx)) {
    it(`matches scene3.plant ${key}`, () => {
      const [kind, h] = key.split(':');
      const got = new Map<string, number>();
      const R = { dk: 0, b: 1, lt: 2 } as const;
      plantPixels(0, 0, Number(h), kind as PlantKind, (x, y, role) => got.set(`${x},${y}`, R[role]));
      const want = new Map(fx[key].map(([x, y, r]) => [`${x},${y}`, r]));
      expect(Object.fromEntries(got)).toEqual(Object.fromEntries(want));
    });
  }
  it('ramp matches colorsys for a known colour', () => {
    // reference values printed by fish2.ramp / scene3.blend in Python
    expect(ramp('#3572A5')).toEqual({ dk: '#214367', b: '#3572a5', lt: '#65a0c6' });
    expect(ramp('#f1e05a')).toEqual({ dk: '#e5da13', b: '#f1e05a', lt: '#f4e7a7' });
    expect(ramp('#89e051')).toEqual({ dk: '#55bd21', b: '#89e051', lt: '#bde999' });
    expect(blend('#00add8', '#2f9e58', 0.45)).toBe('#15a69e');
  });
});

describe('URL options', () => {
  it('reads pins the way 01 says', () => {
    expect(parsePins(' 1, 4:2 ,h2,H2,99,abc,0,4,12:9 ')).toEqual([{ ref: '1' }, { ref: '4', level: 2 }, { ref: 'H2' }, { ref: '0' }, { ref: '12' }]);
    expect(parsePins(Array.from({ length: 20 }, (_, i) => i + 1).join(','))).toHaveLength(14);
    expect(parsePins('H9,h0')).toEqual([]);
  });
  it('checks logins without calling GitHub', () => {
    for (const ok of ['a', 'SeHyeonCho', 'a-b', 'x'.repeat(39)]) expect(LOGIN_RE.test(ok)).toBe(true);
    for (const bad of ['', '-a', 'a-', 'a--b', 'x'.repeat(40), 'a_b', 'a b', '../x']) expect(LOGIN_RE.test(bad)).toBe(false);
  });
  it('reads a username out of @name and profile addresses', () => {
    for (const typed of ['octocat', ' @octocat ', 'https://github.com/octocat', 'github.com/octocat/', 'http://www.github.com/octocat/hello?tab=x', 'https://github.com/octocat?tab=repositories']) expect(readLogin(typed)).toBe('octocat');
    for (const typed of ['', 'a_b', 'octo cat', 'https://example.com/octocat']) expect(LOGIN_RE.test(readLogin(typed))).toBe(false);
  });
  it('auto theme caches until the next 6:00/18:00 in tz', () => {
    const at = Date.UTC(2026, 11, 17, 8, 30, 0); // 17:30 in Seoul
    expect(resolveTheme('auto', at, 'Asia/Seoul')).toMatchObject({ theme: 'day', maxAge: 1800, today: '2026-12-17' });
    expect(resolveTheme('auto', Date.UTC(2026, 11, 17, 15, 0, 0), 'Asia/Seoul')).toMatchObject({ theme: 'night', maxAge: 6 * 3600 });
    expect(resolveTheme('night', at, 'Nowhere/Bad')).toMatchObject({ theme: 'night', maxAge: 21600, today: '2026-12-17' });
  });
  it('season: auto by default, a fixed one or off; a typo reads as auto', () => {
    const asked = (v?: string) => parseQuery((k) => (k === 'season' ? v : undefined)).seasonAsked;
    expect([asked(), asked('auto'), asked('Winter'), asked(' fall '), asked('autumn'), asked('off'), asked('snow')]).toEqual(['auto', 'auto', 'winter', 'autumn', 'autumn', 'off', 'auto']);
    expect(resolveSeason('auto', '2027-01-01', 'Asia/Seoul')).toBe('winter');
    expect(resolveSeason('spring', '2027-01-01', 'Asia/Seoul')).toBe('spring');
    expect(resolveSeason('off', '2027-01-01', 'Asia/Seoul')).toBe(undefined);
  });
  it('seasons change on the first of March, June, September and December, half a year apart in the south', () => {
    const year = (tz: string) => Array.from({ length: 12 }, (_, m) => seasonOf(`2027-${String(m + 1).padStart(2, '0')}-01`, tz)[1]).join('');
    expect(year('UTC')).toBe('iipppuuuuuui');   // second letters: winter, spring, summer, autumn
    expect(seasonOf('2027-02-28', 'UTC')).toBe('winter'); expect(seasonOf('2027-08-31', 'UTC')).toBe('summer'); expect(seasonOf('2027-09-01', 'UTC')).toBe('autumn');
    expect(seasonOf('2027-01-01', 'Australia/Sydney')).toBe('summer'); expect(seasonOf('2027-07-15', 'America/Sao_Paulo')).toBe('winter');
    for (const tz of ['Pacific/Auckland', 'America/Argentina/Buenos_Aires', 'Africa/Johannesburg', 'America/Santiago']) expect(isSouthern(tz), tz).toBe(true);
    for (const tz of ['UTC', 'Asia/Seoul', 'America/New_York', 'Europe/London', 'America/Bogota', 'Nowhere/Bad', '']) expect(isSouthern(tz), tz).toBe(false);
  });
});
