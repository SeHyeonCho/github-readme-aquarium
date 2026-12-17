import { TIERS, WATER, BUBBLES, RAYS, GLINTS, GLINT_GOLD_AT, DECOR_RECORDS, DECOR_SLOTS, LANG_KIND, type DecorRecord } from '../content/thresholds';
import { parts, dayNum } from '../lib/date';
import type { Calendar } from './calendar';
import type { GitHubSnapshot } from '../github/snapshot';

export type Tier = 1 | 2 | 3 | 4;
export type Water = 'clear' | 'normal' | 'murky';
export interface TankLook {
  tier: Tier; water: Water;
  bubbles: number; rays: number; raysFull: boolean; glints: number; glintGold: boolean;
  decor: { record: DecorRecord; step: number }[];   // slot order: best first
  boat: number;                                     // orgs step for the surface item (0 = none)
  plants: { color: string; kind: 'sword' | 'grass' | 'kelp' | 'round'; share: number }[];
}
const step = (v: number, th: readonly number[]) => th.filter((x) => v >= x).length;
export const tierOf = (total: number): Tier => (total < TIERS[0] ? 1 : total < TIERS[1] ? 2 : total < TIERS[2] ? 3 : 4);
export const waterOf = (d30: number): Water => (d30 >= WATER.clear ? 'clear' : d30 >= WATER.normal ? 'normal' : 'murky');

function kindFor(name: string): 'sword' | 'grass' | 'kelp' | 'round' {
  if (LANG_KIND[name]) return LANG_KIND[name];
  const kinds = ['grass', 'kelp', 'sword', 'round'] as const;
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return kinds[h % 4];
}

export function tankLook(cal: Calendar, snap: GitHubSnapshot, todayYmd: string): TankLook {
  const tier = tierOf(cal.total);
  const lastYear = snap.years[parts(dayNum(todayYmd)).y]?.reviews ?? 0;
  const years = parts(dayNum(todayYmd)).y - parts(dayNum(snap.createdAt)).y + 1;
  const rec: Record<DecorRecord, number> = {
    stars: snap.stars, years, repos: snap.publicRepos, followers: snap.followers,
    prs: snap.mergedPrs, reviews: lastYear, orgs: snap.orgs, issues: snap.issuesOpened,
  };
  const cand: { s: number; ratio: number; i: number; record: DecorRecord }[] = [];
  let boat = 0;
  DECOR_RECORDS.forEach((d, i) => {
    const s = step(rec[d.key], d.steps);
    if (!s) return;
    // orgs is the boat on the surface (no slot), except in tier 3 where it is a moss ball in a slot (DECOR_SETS.real)
    if (d.key === 'orgs' && tier !== 3) { boat = s; return; }
    cand.push({ s, ratio: rec[d.key] / d.steps[s - 1], i, record: d.key });
  });
  cand.sort((a, b) => b.s - a.s || b.ratio - a.ratio || a.i - b.i);
  const decor = cand.slice(0, DECOR_SLOTS[tier]).map((c) => ({ record: c.record, step: c.s }));
  const plants = snap.languages.slice(0, 4).map((l) => ({ color: l.color ?? '#8a9aa8', kind: kindFor(l.name), share: l.share }));
  return {
    tier, water: waterOf(cal.last30Active),
    bubbles: BUBBLES(cal.weekTotal), rays: RAYS(cal.weekActive), raysFull: cal.weekActive === 7,
    glints: GLINTS(cal.currentStreak), glintGold: cal.currentStreak >= GLINT_GOLD_AT,
    decor, boat, plants,
  };
}
