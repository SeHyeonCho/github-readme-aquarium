import { dayNum, weekday, parts } from '../lib/date';
import { unit3 } from '../lib/sha256';
import { RULES } from '../content/rules';
import { ACHIEVEMENTS } from '../content/achievements';
import type { Calendar } from './calendar';
import type { GitHubSnapshot } from '../github/snapshot';

export interface AchievementHit { id: string; fish: string; days: number[]; lucky: boolean; level: number }

/** Each judge returns the absolute day numbers on which it was (re)achieved. Results never depend on today. */
type Judge = (cal: Calendar, snap: GitHubSnapshot) => number[];
const firstWhere = (cal: Calendar, f: (i: number) => boolean): number[] => {
  for (let i = 0; i < cal.counts.length; i++) if (f(i)) return [cal.start + i];
  return [];
};
const streakHits = (N: number): Judge => (cal) => {
  const out: number[] = [];
  for (let i = 0; i < cal.counts.length; i++) if (cal.streakAt[i] === N) out.push(cal.start + i);
  return out;
};
const countHit = (N: number, pick: (cal: Calendar, i: number) => boolean): Judge => (cal) => {
  let k = 0;
  for (let i = 0; i < cal.counts.length; i++) if (pick(cal, i) && ++k === N) return [cal.start + i];
  return [];
};
const active = (cal: Calendar, i: number) => cal.counts[i] > 0;
const periodSum = (N: number, startOf: (day: number) => number): Judge => (cal) => {
  let sum = 0, cur = NaN;
  for (let i = 0; i < cal.counts.length; i++) {
    const p = startOf(cal.start + i);
    if (p !== cur) { cur = p; sum = 0; }
    sum += cal.counts[i];
    if (sum >= N) return [cal.start + i];
  }
  return [];
};
const weekStart = (d: number) => d - weekday(d);
const yearStart = (d: number) => parts(d).y;
const isoDay = (s: string | null) => (s ? [dayNum(s)] : []);

const JUDGES: Record<string, Judge> = {
  'streak-7': streakHits(7), 'streak-30': streakHits(30), 'streak-50': streakHits(50), 'streak-100': streakHits(100),
  'active-100': countHit(100, active), 'active-365': countHit(365, active), 'active-1000': countHit(1000, active),
  'weekend-52': countHit(52, (c, i) => active(c, i) && weekday(c.start + i) >= 5),
  'weekly-12': (cal) => {
    let run = 0, lastWeek = NaN;
    for (let i = 0; i < cal.counts.length; i++) {
      if (!active(cal, i)) continue;
      const w = weekStart(cal.start + i);
      if (w === lastWeek) continue;
      run = w - lastWeek === 7 ? run + 1 : 1;
      lastWeek = w;
      if (run === 12) return [cal.start + i];
    }
    return [];
  },
  'day-30': (cal) => firstWhere(cal, (i) => cal.counts[i] >= 30),
  'week-100': periodSum(100, weekStart),
  'year-500': periodSum(500, yearStart),
  'year-1000': periodSum(1000, yearStart),
  'total-1000': (cal) => firstWhere(cal, (i) => cal.cum[i] >= 1000),
  'total-5000': (cal) => firstWhere(cal, (i) => cal.cum[i] >= 5000),
  'full-year': (cal) => {
    const out: number[] = [];
    let y = NaN, all = true, len = 0;
    for (let i = 0; i < cal.counts.length; i++) {
      const p = parts(cal.start + i);
      if (p.y !== y) { y = p.y; all = true; len = 0; }
      len++;
      if (!active(cal, i)) all = false;
      if (p.m === 12 && p.d === 31 && all && len >= 365) { out.push(cal.start + i); break; }
    }
    return out;
  },
  'first-merged-pr': (_c, s) => isoDay(s.firstMergedPrAt),
  'repos-10': (_c, s) => isoDay(s.repo10At),
  'issues-20': (_c, s) => isoDay(s.issue20At),
  'reviews-20': (_c, s) => {
    const all = Object.values(s.years).flatMap((y) => y.reviewDates).sort();
    return all.length >= 20 ? [dayNum(all[19])] : [];
  },
  'pr-elsewhere-10': (_c, s) => isoDay(s.prElsewhere10At),
  'other-repos-5': (_c, s) => {
    const seen = new Set<string>();
    for (const y of Object.keys(s.years).map(Number).sort((a, b) => a - b)) {
      for (const r of s.years[y].otherRepos) seen.add(r);
      if (seen.size >= 5) return [dayNum(`${y}-01-01`)];
    }
    return [];
  },
  'comeback-60': (cal) => {
    let gap = 0, seenActive = false;
    for (let i = 0; i < cal.counts.length; i++) {
      if (active(cal, i)) { if (seenActive && gap >= 60) return [cal.start + i]; seenActive = true; gap = 0; }
      else gap++;
    }
    return [];
  },
  'new-year': (cal) => firstWhere(cal, (i) => { const p = parts(cal.start + i); return p.m === 1 && p.d === 1 && active(cal, i); }),
  anniversary: (cal, s) => {
    const c = parts(dayNum(s.createdAt));
    return firstWhere(cal, (i) => { const p = parts(cal.start + i); return p.y > c.y && p.m === c.m && p.d === c.d && active(cal, i); });
  },
  'friday-13': (cal) => firstWhere(cal, (i) => parts(cal.start + i).d === 13 && weekday(cal.start + i) === 4 && active(cal, i)),
};

export function judgeAchievements(id: number, cal: Calendar, snap: GitHubSnapshot): AchievementHit[] {
  const out: AchievementHit[] = [];
  for (const a of ACHIEVEMENTS) {
    const judge = JUDGES[a.id];
    if (!judge) throw new Error(`no judge for ${a.id}`);
    let days = judge(cal, snap);
    if (!days.length) continue;
    if (!a.repeatable) days = days.slice(0, 1);
    const lucky = unit3(`${id}:a:${a.id}`)[0] < RULES.achievementLuckyChance;
    out.push({ id: a.id, fish: a.fish, days, lucky, level: lucky ? Math.min(4, days.length) : 0 });
  }
  return out;
}
export const JUDGE_IDS = () => Object.keys(JUDGES);
