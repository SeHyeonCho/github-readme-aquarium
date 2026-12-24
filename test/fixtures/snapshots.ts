// Synthetic GitHub snapshots for tests and previews. Deterministic (seeded), no network.
import { Prng } from '../../src/lib/prng';
import { dayNum, ymdOf, parts } from '../../src/lib/date';
import type { GitHubSnapshot, YearStats } from '../../src/github/snapshot';

export interface SynthOptions {
  id: number; login: string; createdAt: string; start: string; today: string;
  total: number;           // exact contribution total
  activeRate: number;      // chance a day has contributions
  streak?: number;         // last N days (up to today) all active
  windows?: [string, string][];  // extra days forced active (e.g. Christmas)
  stars?: number; repos?: number; followers?: number; orgs?: number; mergedPrs?: number; issues?: number;
  elsewhere?: number; languages?: { name: string; color: string; share: number }[];
}
export function synth(o: SynthOptions): GitHubSnapshot {
  const rnd = new Prng(o.id);
  const s = dayNum(o.start), e = dayNum(o.today);
  const n = e - s + 1;
  const active: boolean[] = Array.from({ length: n }, () => rnd.random() < o.activeRate);
  for (let i = 0; i < (o.streak ?? 0) && i < n; i++) active[n - 1 - i] = true;
  if (o.streak !== undefined && n - 1 - o.streak >= 0) active[n - 1 - o.streak] = false;
  for (const [a, b] of o.windows ?? []) for (let d = dayNum(a); d <= dayNum(b); d++) if (d >= s && d <= e) active[d - s] = true;
  const idx = active.flatMap((v, i) => (v ? [i] : []));
  const counts = new Array(n).fill(0);
  if (o.total > 0 && idx.length) {
    const w = idx.map(() => 0.3 + rnd.random() ** 2 * 3);
    const sw = w.reduce((x, y) => x + y, 0);
    let left = o.total;
    idx.forEach((i, k) => { const c = Math.max(1, Math.floor((o.total * w[k]) / sw)); counts[i] = c; left -= c; });
    let k = 0;
    while (left !== 0) { const i = idx[k % idx.length]; if (left > 0) { counts[i]++; left--; } else if (counts[i] > 1) { counts[i]--; left++; } k++; }
  }
  const years: Record<number, YearStats> = {};
  let reviewsLastYear = 0;
  counts.forEach((c, i) => {
    const y = parts(s + i).y;
    const ys = (years[y] ??= { total: 0, issues: 0, prs: 0, reviews: 0, repos: 0, reviewDates: [], otherRepos: [] });
    ys.total += c;
    if (c && rnd.random() < 0.08) { ys.reviews++; if (i >= n - 365) reviewsLastYear++; if (ys.reviewDates.length < 20) ys.reviewDates.push(`${ymdOf(s + i)}T09:00:00Z`); }
    if (c && rnd.random() < 0.05) ys.prs++;
    if (c && rnd.random() < 0.03) ys.issues++;
  });
  for (const ys of Object.values(years)) { ys.repos = Math.min(12, Math.round(ys.total / 150)); ys.otherRepos = Array.from({ length: Math.min(8, Math.floor(ys.prs / 3)) }, (_, i) => `org${i}/lib${i}`); }
  return {
    id: o.id, login: o.login, createdAt: `${o.createdAt}T00:00:00Z`,
    days: { start: o.start, counts }, years,
    stars: o.stars ?? 0, publicRepos: o.repos ?? 0, followers: o.followers ?? 0, orgs: o.orgs ?? 0,
    mergedPrs: o.mergedPrs ?? 0, firstMergedPrAt: o.mergedPrs ? `${o.start}T12:00:00Z` : null,
    issuesOpened: o.issues ?? 0, issue20At: (o.issues ?? 0) >= 20 ? `${o.start}T12:00:00Z` : null,
    repo10At: (o.repos ?? 0) >= 10 ? `${o.start}T12:00:00Z` : null,
    mergedPrsElsewhere: o.elsewhere ?? 0, prElsewhere10At: (o.elsewhere ?? 0) >= 10 ? `${o.start}T12:00:00Z` : null,
    languages: o.languages ?? [], reviewsLastYear, fetchedAt: `${o.today}T03:00:00Z`,
  };
}

const TODAY = '2026-12-17';
const L = (name: string, color: string, share: number) => ({ name, color, share });
export const PROFILES: Record<string, { snap: GitHubSnapshot; today: string; note: string }> = {
  'new-user': { today: TODAY, note: 'joined this month, nothing yet',
    snap: synth({ id: 90000001, login: 'fresh-start', createdAt: '2026-12-10', start: '2026-12-10', today: TODAY, total: 0, activeRate: 0 }) },
  starter: { today: TODAY, note: '37 contributions',
    snap: synth({ id: 90000002, login: 'starter-dev', createdAt: '2026-10-02', start: '2026-10-02', today: TODAY, total: 37, activeRate: 0.2,
      repos: 2, languages: [L('Python', '#3572A5', 1)] }) },
  student: { today: TODAY, note: '1,234 contributions, 40-day streak (backend student)',
    snap: synth({ id: 90000003, login: 'backend-student', createdAt: '2024-03-01', start: '2024-03-01', today: TODAY, total: 1234, activeRate: 0.55, streak: 40,
      stars: 14, repos: 18, followers: 23, orgs: 1, mergedPrs: 31, issues: 22, elsewhere: 3,
      languages: [L('Java', '#b07219', 0.52), L('Python', '#3572A5', 0.24), L('TypeScript', '#3178c6', 0.16), L('Shell', '#89e051', 0.08)] }) },
  veteran: { today: TODAY, note: '4,200 contributions since 2016',
    snap: synth({ id: 90000004, login: 'old-hand', createdAt: '2016-05-11', start: '2016-05-11', today: TODAY, total: 4200, activeRate: 0.4, streak: 9,
      stars: 640, repos: 48, followers: 210, orgs: 3, mergedPrs: 260, issues: 140, elsewhere: 40,
      languages: [L('Go', '#00ADD8', 0.45), L('Rust', '#dea584', 0.3), L('C', '#555555', 0.15), L('Shell', '#89e051', 0.1)] }) },
  heavy: { today: TODAY, note: '100,000 contributions (CPU worst case)',
    snap: synth({ id: 90000005, login: 'machine', createdAt: '2010-01-04', start: '2010-01-04', today: TODAY, total: 100000, activeRate: 0.97, streak: 400,
      stars: 52000, repos: 300, followers: 9000, orgs: 9, mergedPrs: 4000, issues: 900, elsewhere: 800,
      languages: [L('TypeScript', '#3178c6', 0.5), L('JavaScript', '#f1e05a', 0.3), L('Kotlin', '#A97BFF', 0.12), L('C++', '#f34b7d', 0.08)] }) },
  christmas: { today: '2027-12-22', note: 'active over two Christmas windows',
    snap: synth({ id: 90000006, login: 'holly-jolly', createdAt: '2025-06-01', start: '2025-06-01', today: '2027-12-22', total: 640, activeRate: 0.3,
      windows: [['2026-12-20', '2026-12-21'], ['2027-12-19', '2027-12-19']], repos: 7, languages: [L('JavaScript', '#f1e05a', 0.7), L('Python', '#3572A5', 0.3)] }) },
};
