import { dayNum, parts } from '../lib/date';
import type { GitHubSnapshot } from '../github/snapshot';

export interface Calendar {
  start: number;            // day number of counts[0]
  counts: number[];
  cum: number[];            // cumulative contributions up to and including day i
  streakAt: number[];       // consecutive active days ending at day i
  todayIdx: number;
  total: number;
  activeDays: number;
  currentStreak: number;
  last30Active: number;
  last7Total: number;       // the 7 days ending today, so the tank doesn't empty out every Monday
  last7Active: number;
  yearTotal: number;
}

export function buildCalendar(snap: GitHubSnapshot, todayYmd: string): Calendar {
  const start = dayNum(snap.days.start);
  const counts = snap.days.counts;
  const n = counts.length;
  const cum = new Array<number>(n);
  const streakAt = new Array<number>(n);
  let c = 0, s = 0, active = 0;
  for (let i = 0; i < n; i++) {
    const v = counts[i];
    c += v; cum[i] = c;
    if (v > 0) { s += 1; active++; } else s = 0;
    streakAt[i] = s;
  }
  const today = dayNum(todayYmd);
  const todayIdx = today - start;
  const at = (i: number) => (i >= 0 && i < n ? counts[i] : 0);
  // current streak: a zero today doesn't break it; days after today (timezone gap) count too (streak-stats).
  let e = Math.max(todayIdx, n - 1);
  while (e >= todayIdx && e >= 0 && at(e) === 0) e--;
  const currentStreak = e >= 0 && e < n ? streakAt[e] : 0;
  let last30Active = 0;
  for (let i = todayIdx - 29; i <= todayIdx; i++) if (at(i) > 0) last30Active++;
  let last7Total = 0, last7Active = 0;
  for (let i = todayIdx - 6; i <= todayIdx; i++) { const v = at(i); last7Total += v; if (v > 0) last7Active++; }
  const y = parts(today).y;
  const yStart = dayNum(`${y}-01-01`) - start;
  let yearTotal = 0;
  for (let i = Math.max(0, yStart); i <= Math.min(n - 1, todayIdx); i++) yearTotal += counts[i];
  return { start, counts, cum, streakAt, todayIdx, total: c, activeDays: active, currentStreak, last30Active, last7Total, last7Active, yearTotal };
}
