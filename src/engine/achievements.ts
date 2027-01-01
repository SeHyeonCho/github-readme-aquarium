import { dayNum, weekday, parts } from '../lib/date';
import { unit3 } from '../lib/sha256';
import { RULES } from '../content/rules';
import { ACHIEVEMENTS, type Achievement } from '../content/achievements';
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

/** How far an achievement is, for /pick. have and need are in the achievement's own unit (days, weeks, contributions...). */
export interface AchievementProgress {
  achievement: Achievement;
  have: number; need: number;
  best?: number;                 // the record so far, when `have` is a run that can start over
  missed?: boolean;              // full-year only: a day was missed, so it can't happen this year
  doneOn: string | null;         // first time it was achieved (YYYY-MM-DD)
  times: number;
}
type Count = { have: number; need: number; best?: number; missed?: boolean };
/** Contributions per week (keyed by its Monday), and the most in one calendar year. */
function periods(cal: Calendar): { weeks: Map<number, number>; bestYear: number } {
  const weeks = new Map<number, number>();
  let bestYear = 0, sum = 0, next = -Infinity;
  for (let i = 0; i < cal.counts.length; i++) {
    const day = cal.start + i, w = weekStart(day);
    weeks.set(w, (weeks.get(w) ?? 0) + cal.counts[i]);
    if (day >= next) { sum = 0; next = dayNum(`${yearStart(day) + 1}-01-01`); }
    bestYear = Math.max(bestYear, sum += cal.counts[i]);
  }
  return { weeks, bestYear };
}
const countDays = (cal: Calendar, f: (i: number) => boolean) => cal.counts.reduce((n, _v, i) => n + (f(i) ? 1 : 0), 0);

/** Counts what the judges above count, from the same data; `owned` (state.collection) says which ones are done.
 *  Never used for who owns which fish. */
export function achievementProgress(cal: Calendar, snap: GitHubSnapshot, owned: readonly { id: string; day: string; count: number }[]): AchievementProgress[] {
  const today = cal.start + cal.todayIdx, year = yearStart(today);
  const bestStreak = Math.max(0, ...cal.streakAt);
  const { weeks, bestYear } = periods(cal);
  let weekRun = 0, bestWeekRun = 0, last = NaN;
  for (const [w, n] of weeks) { if (!n) continue; weekRun = w - last === 7 ? weekRun + 1 : 1; last = w; bestWeekRun = Math.max(bestWeekRun, weekRun); }
  if (!(weekStart(today) - last <= 7)) weekRun = 0;      // a quiet week so far doesn't end the run
  // full-year: every day from January 1 to yesterday; today can still be filled in.
  const jan1 = dayNum(`${year}-01-01`), yearDays = dayNum(`${year + 1}-01-01`) - jan1;
  const activeOn = (d: number) => (cal.counts[d - cal.start] ?? 0) > 0;
  let sinceJan1 = 0;
  while (jan1 + sinceJan1 <= today && activeOn(jan1 + sinceJan1)) sinceJan1++;
  const streak = (need: number): Count => ({ have: cal.currentStreak, need, best: bestStreak });
  const thisYear = (need: number): Count => ({ have: cal.yearTotal, need, best: bestYear });
  const otherRepos = new Set(Object.values(snap.years).flatMap((y) => y.otherRepos)).size;
  const count: Record<string, () => Count> = {
    'streak-7': () => streak(7), 'streak-30': () => streak(30), 'streak-50': () => streak(50), 'streak-100': () => streak(100),
    'active-100': () => ({ have: cal.activeDays, need: 100 }), 'active-365': () => ({ have: cal.activeDays, need: 365 }), 'active-1000': () => ({ have: cal.activeDays, need: 1000 }),
    'weekend-52': () => ({ have: countDays(cal, (i) => active(cal, i) && weekday(cal.start + i) >= 5), need: 52 }),
    'weekly-12': () => ({ have: weekRun, need: 12, best: bestWeekRun }),
    'day-30': () => ({ have: Math.max(0, ...cal.counts), need: 30 }),
    'week-100': () => ({ have: Math.max(0, ...weeks.values()), need: 100 }),
    'year-500': () => thisYear(500), 'year-1000': () => thisYear(1000),
    'total-1000': () => ({ have: cal.total, need: 1000 }), 'total-5000': () => ({ have: cal.total, need: 5000 }),
    'full-year': () => (jan1 + sinceJan1 >= today ? { have: sinceJan1, need: yearDays } : { have: 0, need: yearDays, missed: true }),
    'first-merged-pr': () => ({ have: Math.min(1, snap.mergedPrs), need: 1 }),
    'repos-10': () => ({ have: snap.publicRepos, need: 10 }),           // same filter as the 10 dates the judge reads
    'issues-20': () => ({ have: snap.issuesOpened, need: 20 }),
    'reviews-20': () => ({ have: Object.values(snap.years).reduce((n, y) => n + y.reviewDates.length, 0), need: 20 }),
    'pr-elsewhere-10': () => ({ have: snap.mergedPrsElsewhere ?? 0, need: 10 }),
    'other-repos-5': () => ({ have: otherRepos, need: 5 }),
  };
  return ACHIEVEMENTS.map((achievement) => {
    const fish = owned.find((f) => f.id === achievement.fish);   // ★★★ and Legendary fish only come from their achievement
    const c = count[achievement.id]?.() ?? { have: fish ? 1 : 0, need: 1 };   // secret ones are only done or not
    return { achievement, ...c, doneOn: fish?.day ?? null, times: fish?.count ?? 0 };
  });
}
