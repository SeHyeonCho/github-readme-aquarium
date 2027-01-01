import { describe, it, expect } from 'vitest';
import { PROFILES, synth } from '../fixtures/snapshots';
import { computeState } from '../../src/engine/state';
import { buildCalendar } from '../../src/engine/calendar';
import { runGacha, luckyLevel } from '../../src/engine/gacha';
import { RULES } from '../../src/content/rules';
import { pickSlots } from '../../src/engine/slots';
import { FISH_SLOTS } from '../../src/content/thresholds';
import { SPECIES } from '../../src/content/species';
import { dayNum, ymdOf } from '../../src/lib/date';

describe('engine', () => {
  for (const [key, p] of Object.entries(PROFILES)) {
    it(`${key}: golden state`, async () => {
      const s = computeState(p.snap, p.today);
      const summary = {
        note: p.note, tier: s.tank.tier, water: s.tank.water, numbers: s.numbers, buddy: s.buddy,
        byRarity: s.byRarity, achievements: s.achievements,
        decor: s.tank.decor, boat: s.tank.boat,
        collection: s.collection.map((f) => `${f.day} ${f.kind[0]} #${f.ref} ${f.id} x${f.count}${f.lucky ? ` L${f.lucky}` : ''}`),
      };
      await expect(JSON.stringify(summary, null, 1) + '\n').toMatchFileSnapshot(`../golden/${key}.json`);
    });
  }
  it('same input, same state (no clock, no randomness)', () => {
    const p = PROFILES.student;
    expect(computeState(p.snap, p.today)).toEqual(computeState(structuredClone(p.snap), p.today));
  });
  it('lucky levels climb by chance, with 4/12/25 appearances after the shine as ceilings (rules v2, 12-18)', () => {
    let aboveCeiling = 0, shone = 0;
    for (const key of ['heavy', 'veteran', 'student'] as const) {
      const p = PROFILES[key];
      const g = runGacha(p.snap.id, buildCalendar(p.snap, p.today));
      for (const [sp, at] of g.shineAt) {
        const after = g.count.get(sp)! - at, lv = luckyLevel(g, sp);
        const floor = 1 + RULES.luckyLevelSteps.filter((k) => after >= k).length;   // the ceilings always lift it this far
        expect(lv).toBeGreaterThanOrEqual(floor);
        expect(lv).toBeLessThanOrEqual(Math.min(4, 1 + after));                     // at most one level per appearance
        shone++;
        if (lv > floor) aboveCeiling++;
      }
      for (const sp of g.count.keys()) if (!g.shineAt.has(sp)) expect(luckyLevel(g, sp)).toBe(0);
    }
    expect(shone).toBeGreaterThan(10);
    expect(aboveCeiling).toBeGreaterThan(0);   // chance does lift some fish before their ceiling
    expect(RULES.luckyLevelChance).toBe(1 / 8);
  });
  it('one gacha ticket per 5 contributions; pity never lets 11 one-stars in a row', () => {
    const p = PROFILES.heavy;
    const cal = buildCalendar(p.snap, p.today);
    const g = runGacha(p.snap.id, cal);
    expect(g.pulls.length).toBe(Math.floor(cal.total / 5));
    let run = 0;
    for (const x of g.pulls) { run = x.rar === 1 ? run + 1 : 0; expect(run).toBeLessThanOrEqual(10); expect([1, 2]).toContain(x.rar); }
    const twoStar = g.pulls.filter((x) => x.rar === 2).length / g.pulls.length;
    expect(twoStar).toBeGreaterThan(0.24); expect(twoStar).toBeLessThan(0.36);
  });
  it('collection is in timeline order (date, gacha -> achievement -> event)', () => {
    for (const p of Object.values(PROFILES)) {
      const c = computeState(p.snap, p.today).collection;
      for (let i = 1; i < c.length; i++) expect(c[i - 1].day <= c[i].day).toBe(true);
    }
  });
  it('the past does not change when a new day is added', () => {
    const p = PROFILES.student;
    const before = computeState(p.snap, p.today).collection;
    const snap2 = structuredClone(p.snap); snap2.days.counts.push(17);
    const after = computeState(snap2, '2026-12-18').collection;
    expect(after.slice(0, before.length).map((f) => f.id + f.day)).toEqual(before.map((f) => f.id + f.day));
  });
  it('adding a species leaves every pull up to that day alone, and it can appear afterwards', () => {
    const addedOn = '2026-10-15', added = dayNum(addedOn);
    const grown = [...SPECIES, { id: 'new-one', rar: 1 as const, addedOn }, { id: 'new-two', rar: 2 as const, addedOn }];
    for (const key of ['starter', 'student', 'veteran', 'heavy'] as const) {
      const p = PROFILES[key], cal = buildCalendar(p.snap, p.today);
      const before = runGacha(p.snap.id, cal), after = runGacha(p.snap.id, cal, grown);
      const old = before.pulls.filter((x) => cal.start + x.day <= added).length;
      expect(after.pulls.slice(0, old)).toEqual(before.pulls.slice(0, old));
      for (const x of after.pulls) if (x.species.startsWith('new-')) expect(cal.start + x.day).toBeGreaterThan(added);
      for (const sp of before.count.keys()) if (before.pulls.findIndex((x) => x.species === sp) < old) expect(after.count.has(sp)).toBe(true);
    }
    const heavy = PROFILES.heavy;
    expect(runGacha(heavy.snap.id, buildCalendar(heavy.snap, heavy.today), grown).count.has('new-one')).toBe(true);
    // a whole account that stops before the new species keeps the same lucky levels too
    const cut = structuredClone(heavy.snap); cut.days.counts.length = added - dayNum(cut.days.start) + 1;
    const cal = buildCalendar(cut, addedOn);
    expect([...runGacha(cut.id, cal, grown).level]).toEqual([...runGacha(cut.id, cal).level]);
  });
  it('light and bubbles count the last 7 days, so Monday morning looks like Sunday', () => {
    const snap = structuredClone(PROFILES.student.snap);          // today is Thursday 2026-12-17
    snap.days.counts.push(4, 4, 4, 0);                            // Fri, Sat, Sun active; nothing yet on Monday
    const sunday = computeState(snap, '2026-12-20').tank, monday = computeState(snap, '2026-12-21').tank;
    expect([sunday.rays, sunday.raysFull]).toEqual([4, true]);
    expect([monday.rays, monday.raysFull]).toEqual([3, false]);   // 6 of the last 7 days
    expect(monday.bubbles).toBe(sunday.bubbles);
    snap.days.counts.push(0, 0, 0, 0, 0, 0);                      // a quiet week empties it
    expect(computeState(snap, '2026-12-27').tank).toMatchObject({ rays: 0, bubbles: 1 });
  });
  it('NEW holds the 4 species with the latest news: caught, started to shine, or went up a level', () => {
    // Replay an account day by day and remember when each species appeared or its lucky level changed.
    // Only the calendar grows here, so leave out the achievements that carry their own dates.
    const snap = { ...synth({ id: 91003000, login: 'news', createdAt: '2026-01-01', start: '2026-01-01', today: '2026-12-17', total: 1400, activeRate: 0.8 }),
      years: {}, firstMergedPrAt: null, issue20At: null, repo10At: null, prElsewhere10At: null };
    const last = new Map<string, number>(), seen = new Set<number>();
    let before = new Map<string, number>();
    for (let d = 1; d <= snap.days.counts.length; d += 1) {
      const s = computeState({ ...snap, days: { ...snap.days, counts: snap.days.counts.slice(0, d) } }, ymdOf(dayNum(snap.days.start) + d - 1));
      const now = new Map(s.collection.map((f) => [f.id, f.lucky] as const));
      for (const [id, lucky] of now) if (before.get(id) !== lucky) last.set(id, d);
      before = now;
      expect(s.recent.map((f) => last.get(f.id))).toEqual([...last.values()].sort((a, b) => b - a).slice(0, 4));
      for (const f of s.recent) { expect(f.lucky).toBe(now.get(f.id)); seen.add(f.lucky); }
      expect(new Set(s.recent.map((f) => f.id)).size).toBe(s.recent.length);
    }
    expect([...seen].sort()).toEqual([0, 1, 2, 3, 4]);
  });
  it('the review decoration survives New Year', () => {
    const snap = structuredClone(PROFILES.student.snap);
    for (let i = 0; i < 15; i++) snap.days.counts.push(1);
    const reviews = (day: string) => computeState(snap, day).tank.decor.find((d) => d.record === 'reviews');
    expect(reviews('2026-12-31')).toBeTruthy();
    expect(reviews('2027-01-01')).toEqual(reviews('2026-12-31'));
  });
  it('christmas fish only for years in the table', () => {
    const s = computeState(PROFILES.christmas.snap, PROFILES.christmas.today);
    expect(s.collection.filter((f) => f.kind === 'event').map((f) => `${f.ref} ${f.id}`)).toEqual(['H1 tree-lionfish', 'H2 rudolph-seahorse']);
  });
  it('slots: pins first, legend costs 3, never more than the tier allows', () => {
    const s = computeState(PROFILES.heavy.snap, PROFILES.heavy.today);
    for (const tier of [1, 2, 3, 4] as const) {
      const { shown, more } = pickSlots(s, tier, { pins: [] });
      const used = shown.reduce((n, f) => n + (f.rar === 4 ? 3 : 1), 0);
      expect(used).toBeLessThanOrEqual(FISH_SLOTS[tier][0]);
      expect(shown.length + more).toBe(s.collection.length + 1);
    }
    const pinned = pickSlots(s, 4, { pins: [{ ref: '0' }, { ref: '1' }, { ref: '999' }] });
    expect(pinned.shown.slice(0, 2).map((f) => f.ref)).toEqual(['0', '1']);
  });
  it('new users have only the buddy', () => {
    const s = computeState(synth({ id: 1, login: 'a', createdAt: '2026-12-17', start: '2026-12-17', today: '2026-12-17', total: 0, activeRate: 0 }), '2026-12-17');
    expect(s.collection).toEqual([]);
    expect(pickSlots(s, 1, { pins: [] }).shown.map((f) => f.id)).toEqual(['buddy']);
  });
});
