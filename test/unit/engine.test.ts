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
import { EVENTS, EVENT_EMOJI, EVENT_FISH_ORDER } from '../../src/content/events';
import { EVENT_FISH } from '../../src/assets/generated/species';
import { achievementProgress } from '../../src/engine/achievements';
import { COUNTING, SECRET_FISH } from '../../src/content/achievements';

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
  it('holiday fish only for the rounds in the table, in the order they came', () => {
    const s = computeState(PROFILES.christmas.snap, PROFILES.christmas.today);
    expect(s.collection.filter((f) => f.kind === 'event').map((f) => `${f.ref} ${f.id}`)).toEqual(['H1 tree-lionfish', 'H3 pouch-puffer', 'H2 rudolph-seahorse']);
  });
  it('species added later: people keep every fish they had, and the next missing one comes from the new ones', () => {
    const added = SPECIES.filter((x) => x.addedOn), old = SPECIES.filter((x) => !x.addedOn);
    expect(added.length).toBeGreaterThan(0);
    for (const key of ['student', 'veteran', 'heavy'] as const) {
      const p = PROFILES[key], cal = buildCalendar(p.snap, p.today);           // all of these end before the first added day
      const withNew = runGacha(p.snap.id, cal), without = runGacha(p.snap.id, cal, old);
      expect(withNew.pulls.map((x) => x.species).join()).toBe(without.pulls.map((x) => x.species).join());
      expect([...withNew.level]).toEqual([...without.level]);
    }
    // 60 more days at 5 a day after the release: whoever had all the old ones now gets each new one first
    const p = PROFILES.heavy, snap = structuredClone(p.snap);
    const end = dayNum(added[0].addedOn!) + 60;
    while (dayNum(snap.days.start) + snap.days.counts.length <= end) snap.days.counts.push(5);
    const before = computeState(p.snap, p.today), after = computeState(snap, ymdOf(end));
    const had = new Map(after.collection.map((f) => [f.id, f]));
    for (const f of before.collection) { expect(had.get(f.id)?.day).toBe(f.day); expect(had.get(f.id)!.lucky).toBeGreaterThanOrEqual(f.lucky); }
    for (const s of added) expect(had.get(s.id)?.day ?? s.id).toMatch(/^2027-/);
  });
  it('holiday rounds: past ones never move, each has its own dates and fish', () => {
    // Changing a round whose window has started changes what people already got. Add new rounds, never edit these.
    expect(EVENTS.flatMap((e) => e.rounds.map((r) => `${e.id} ${r.year} ${r.from} ${r.to} ${r.fish}`))).toEqual([
      'christmas 2026 2026-12-18 2026-12-25 tree-lionfish',
      'christmas 2027 2027-12-18 2027-12-25 rudolph-seahorse',
      'seollal 2027 2027-02-04 2027-02-10 pouch-puffer',
    ]);
    const fish = EVENTS.flatMap((e) => e.rounds.map((r) => r.fish));
    expect(new Set(fish).size).toBe(fish.length);
    expect([...fish].sort()).toEqual([...EVENT_FISH_ORDER].sort());
    expect(EVENT_FISH.map((e) => e.id)).toEqual(EVENT_FISH_ORDER);          // H numbers match the pictures
    for (const f of EVENT_FISH_ORDER) expect(EVENT_EMOJI.get(f)).toBeTruthy();
    for (const e of EVENTS) for (const r of e.rounds) { expect(r.from <= r.to).toBe(true); expect(r.from.slice(0, 4)).toBe(String(r.year)); }
  });
  it('the Seollal fish comes on the first active day from February 4 to 10, 2027', () => {
    const got = (counts: Record<string, number>, today: string) => {
      const start = '2027-02-01', n = dayNum(today) - dayNum(start) + 1;
      const base = synth({ id: 7, login: 'a', createdAt: start, start, today, total: 0, activeRate: 0 });
      const snap = { ...base, days: { start, counts: Array.from({ length: n }, (_, i) => counts[ymdOf(dayNum(start) + i)] ?? 0) } };
      return computeState(snap, today).collection.filter((f) => f.kind === 'event').map((f) => `${f.ref} ${f.day}`);
    };
    expect(got({ '2027-02-03': 3, '2027-02-11': 2 }, '2027-02-12')).toEqual([]);
    expect(got({ '2027-02-04': 1 }, '2027-02-04')).toEqual(['H3 2027-02-04']);
    expect(got({ '2027-02-07': 1, '2027-02-08': 4 }, '2027-02-09')).toEqual(['H3 2027-02-07']);
    expect(got({ '2027-02-10': 1 }, '2027-03-01')).toEqual(['H3 2027-02-10']);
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

describe('achievement progress (/pick)', () => {
  const at = (snap: typeof PROFILES.student.snap, today: string) => new Map(achievementProgress(buildCalendar(snap, today), snap, computeState(snap, today).collection).map((p) => [p.achievement.id, p]));
  it('agrees with the judges: below the goal until it is done, and never below it afterwards', () => {
    for (const [key, p] of Object.entries(PROFILES)) {
      const done = computeState(p.snap, p.today).achievements;
      for (const [id, g] of at(p.snap, p.today)) {
        expect(!!g.doneOn, `${key} ${id}`).toBe(done.includes(id));
        if (SECRET_FISH.has(g.achievement.fish)) { expect(COUNTING[id]).toBe(undefined); continue; }
        expect(COUNTING[id], id).toBeTruthy();
        if (!g.doneOn) expect(g.have, `${key} ${id}`).toBeLessThan(g.need);
        else if (id !== 'full-year') expect(Math.max(g.have, g.best ?? 0), `${key} ${id}`).toBeGreaterThanOrEqual(g.need);
      }
    }
  });
  it('counts runs, records and this year', () => {
    const base = { ...PROFILES.starter.snap, createdAt: '2026-01-01T00:00:00Z', years: {} };
    const days = (start: string, counts: number[], today: string) => at({ ...base, days: { start, counts } }, today);
    // Mon 12-28 .. Sun 01-03: four active days, a gap, then two; today is Sunday and still empty
    const g = days('2026-12-28', [3, 1, 1, 9, 0, 2, 0], '2027-01-03');
    expect(g.get('streak-7')).toMatchObject({ have: 1, best: 4, need: 7, doneOn: null, times: 0 });
    expect(g.get('day-30')).toMatchObject({ have: 9 });
    expect(g.get('week-100')).toMatchObject({ have: 16 });
    expect(g.get('year-500')).toMatchObject({ have: 2, best: 14 });
    expect(g.get('weekend-52')).toMatchObject({ have: 1 });
    expect(g.get('active-100')).toMatchObject({ have: 5 });
    expect(g.get('weekly-12')).toMatchObject({ have: 1 });
    expect(g.get('full-year')).toMatchObject({ have: 0, missed: true });
    // every day so far this year, with today still open
    expect(days('2027-01-01', [1, 1, 0], '2027-01-03').get('full-year')).toMatchObject({ have: 2, need: 365 });
    expect(days('2028-01-01', [1, 1, 1], '2028-01-03').get('full-year')).toMatchObject({ have: 3, need: 366 });
    // a week run survives a quiet start of the week and ends after a whole quiet one
    const weeks = Array.from({ length: 21 }, (_, i) => (i % 7 === 0 ? 1 : 0));
    expect(days('2026-11-02', [...weeks, 0, 0], '2026-11-24').get('weekly-12')).toMatchObject({ have: 3, best: 3 });
    expect(days('2026-11-02', [...weeks, 0, 0, 0, 0, 0, 0, 0, 0], '2026-11-30').get('weekly-12')).toMatchObject({ have: 0, best: 3 });
  });
});
