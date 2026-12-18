import { unit3, unit3 as roll } from '../lib/sha256';
import { RULES } from '../content/rules';
import { SPECIES, type Rarity } from '../content/species';
import type { Calendar } from './calendar';

export interface Pull { i: number; day: number; species: string; rar: Rarity; lucky: boolean }
export interface GachaResult {
  pulls: Pull[];
  count: Map<string, number>;      // appearances per species
  shineAt: Map<string, number>;    // appearance number when it first shone
  level: Map<string, number>;      // lucky level 1-4 for species that shone
  firstDay: Map<string, number>;
  firstSeq: Map<string, number>;
}
const ONE = SPECIES.filter((s) => s.rar === 1).map((s) => s.id);
const TWO = SPECIES.filter((s) => s.rar === 2).map((s) => s.id);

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

export function runGacha(id: number, cal: Calendar): GachaResult {
  const days = ticketDays(cal);
  const count = new Map<string, number>(), shineAt = new Map<string, number>(), level = new Map<string, number>();
  const firstDay = new Map<string, number>(), firstSeq = new Map<string, number>();
  const owned = new Set<string>();
  const pulls: Pull[] = [];
  let pity = 0;
  for (let k = 0; k < days.length; k++) {
    const i = k + 1, day = days[k];
    const [u0, u1, u2] = unit3(`${id}:${i}`);
    let rar: Rarity;
    if (pity >= RULES.pity) rar = 2;
    else rar = u0 < (cal.streakAt[day] >= RULES.streakBoostAt ? RULES.twoStarChanceOnStreak : RULES.twoStarChance) ? 2 : 1;
    pity = rar === 1 ? pity + 1 : 0;
    const pool = rar === 1 ? ONE : TWO;
    const missing = pool.filter((s) => !owned.has(s));
    const list = missing.length ? missing : pool;
    const species = list[Math.floor(u1 * list.length)];
    const dup = owned.has(species);
    owned.add(species);
    const c = (count.get(species) ?? 0) + 1;
    count.set(species, c);
    if (!firstDay.has(species)) { firstDay.set(species, day); firstSeq.set(species, i); }
    let lucky = false;
    const at = shineAt.get(species);
    if (at === undefined) {
      if (c === RULES.luckyGuaranteedAt || u2 < (dup ? RULES.luckyChanceDuplicate : RULES.luckyChance)) { shineAt.set(species, c); level.set(species, 1); lucky = true; }
    } else {
      const lv = level.get(species)!;
      if (lv < 4 && (c - at >= RULES.luckyLevelSteps[lv - 1] || roll(`${id}:${i}:glow`)[0] < RULES.luckyLevelChance)) level.set(species, lv + 1);
    }
    pulls.push({ i, day, species, rar, lucky });
  }
  return { pulls, count, shineAt, level, firstDay, firstSeq };
}

/**
 * Lucky level after the gacha (0 = never shone). Since rules v2 it climbs by chance: each later appearance of a
 * species that already shone has luckyLevelChance to go up one level, and the 4th/12th/25th appearance after the
 * shine lifts it to level 2/3/4 if chance has not got there yet (a ceiling, like the pity counter). One level per appearance.
 */
export function luckyLevel(g: GachaResult, species: string): number {
  return g.level.get(species) ?? 0;
}
