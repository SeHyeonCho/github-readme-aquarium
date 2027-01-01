import { unit3, unit3 as roll } from '../lib/sha256';
import { dayNum } from '../lib/date';
import { RULES } from '../content/rules';
import { SPECIES, type Rarity, type Species } from '../content/species';
import type { Calendar } from './calendar';

export interface Pull { i: number; day: number; species: string; rar: Rarity; lucky: boolean }
export interface GachaResult {
  pulls: Pull[];
  count: Map<string, number>;      // appearances per species
  shineAt: Map<string, number>;    // appearance number when it first shone
  level: Map<string, number>;      // lucky level 1-4 for species that shone
  firstDay: Map<string, number>;
  firstSeq: Map<string, number>;
  newsAt: Map<string, number>;     // pull number of its latest news: first caught, started to shine, or went up a lucky level
}
type Entry = Pick<Species, 'id' | 'rar' | 'addedOn'>;
/** ★ or ★★ species a pull on this day can land on, in collection order: the ones added before that day. */
const poolOn = (species: readonly Entry[], rar: Rarity, day: number) =>
  species.filter((s) => s.rar === rar && (!s.addedOn || dayNum(s.addedOn) < day)).map((s) => s.id);

/** Day index (into cal.counts) of each ticket: the first day the running total reaches 5 x i. */
export function ticketDays(cal: Calendar): number[] {
  const per = RULES.contributionsPerTicket;
  const out: number[] = [];
  const lastIdx = Math.min(cal.counts.length - 1, Math.max(cal.todayIdx, cal.counts.length - 1));
  for (let d = 0; d <= lastIdx; d++) {
    const t = Math.floor(cal.cum[d] / per);
    while (out.length < t) out.push(d);
  }
  return out;
}

export function runGacha(id: number, cal: Calendar, species: readonly Entry[] = SPECIES): GachaResult {
  const days = ticketDays(cal);
  const count = new Map<string, number>(), shineAt = new Map<string, number>(), level = new Map<string, number>();
  const firstDay = new Map<string, number>(), firstSeq = new Map<string, number>(), newsAt = new Map<string, number>();
  const owned = new Set<string>();
  const pulls: Pull[] = [];
  let pity = 0;
  const added = species.filter((s) => s.addedOn).map((s) => dayNum(s.addedOn!)).sort((a, b) => a - b);
  let one = poolOn(species, 1, -Infinity), two = poolOn(species, 2, -Infinity), passed = 0;
  for (let k = 0; k < days.length; k++) {
    const i = k + 1, day = days[k], date = cal.start + day;
    if (passed < added.length && added[passed] < date) {      // pulls come in date order, so the pools only ever grow
      while (passed < added.length && added[passed] < date) passed++;
      one = poolOn(species, 1, date); two = poolOn(species, 2, date);
    }
    const [u0, u1, u2] = unit3(`${id}:${i}`);
    let rar: Rarity;
    if (pity >= RULES.pity) rar = 2;
    else rar = u0 < (cal.streakAt[day] >= RULES.streakBoostAt ? RULES.twoStarChanceOnStreak : RULES.twoStarChance) ? 2 : 1;
    pity = rar === 1 ? pity + 1 : 0;
    const pool = rar === 1 ? one : two;
    const missing = pool.filter((s) => !owned.has(s));
    const list = missing.length ? missing : pool;
    const got = list[Math.floor(u1 * list.length)];
    const dup = owned.has(got);
    owned.add(got);
    const c = (count.get(got) ?? 0) + 1;
    count.set(got, c);
    if (!firstDay.has(got)) { firstDay.set(got, day); firstSeq.set(got, i); newsAt.set(got, i); }
    let lucky = false;
    const at = shineAt.get(got);
    if (at === undefined) {
      if (c === RULES.luckyGuaranteedAt || u2 < (dup ? RULES.luckyChanceDuplicate : RULES.luckyChance)) { shineAt.set(got, c); level.set(got, 1); newsAt.set(got, i); lucky = true; }
    } else {
      const lv = level.get(got)!;
      if (lv < 4 && (c - at >= RULES.luckyLevelSteps[lv - 1] || roll(`${id}:${i}:glow`)[0] < RULES.luckyLevelChance)) { level.set(got, lv + 1); newsAt.set(got, i); }
    }
    pulls.push({ i, day, species: got, rar, lucky });
  }
  return { pulls, count, shineAt, level, firstDay, firstSeq, newsAt };
}

/**
 * Lucky level after the gacha (0 = never shone). Since rules v2 it climbs by chance: each later appearance of a
 * species that already shone has luckyLevelChance to go up one level, and the 4th/12th/25th appearance after the
 * shine lifts it to level 2/3/4 if chance has not got there yet (a ceiling, like the pity counter). One level per appearance.
 */
export function luckyLevel(g: GachaResult, species: string): number {
  return g.level.get(species) ?? 0;
}
