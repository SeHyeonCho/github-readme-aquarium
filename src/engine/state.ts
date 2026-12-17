import { ymdOf } from '../lib/date';
import { buildCalendar, type Calendar } from './calendar';
import { runGacha, luckyLevel } from './gacha';
import { judgeAchievements } from './achievements';
import { makeBuddy, type Buddy } from './buddy';
import { eventFish } from './events';
import { tankLook, type TankLook } from './tank';
import { BY_ID, SPECIES, type Rarity } from '../content/species';
import { EVENT_FISH_ORDER } from '../content/events';
import type { GitHubSnapshot } from '../github/snapshot';

export type FishKind = 'gacha' | 'achievement' | 'event';
export interface OwnedFish {
  id: string;            // species id or event fish id
  ref: string;           // pin number: '1'..'49' or 'H1'..
  rar: Rarity | 0;       // 0 = event fish (no star)
  kind: FishKind;
  day: string;           // first obtained (YYYY-MM-DD)
  count: number;         // appearances (gacha) or times achieved
  lucky: number;         // 0..4
}
export interface AquariumState {
  login: string;
  collection: OwnedFish[];          // timeline order, oldest first
  buddy: Buddy;
  tank: TankLook;
  numbers: { total: number; thisYear: number; species: number; speciesMax: number; lucky: number; toNextFish: number };
  byRarity: { got: number; total: number }[];  // index 0..3 = ★, ★★, ★★★, legend
  achievements: string[];
}
const KIND_ORDER: Record<FishKind, number> = { gacha: 0, achievement: 1, event: 2 };

/** Pure: the same snapshot and date always give the same state (no clock, randomness or I/O). */
export function computeState(snap: GitHubSnapshot, todayYmd: string): AquariumState {
  const cal: Calendar = buildCalendar(snap, todayYmd);
  const g = runGacha(snap.id, cal);
  const ach = judgeAchievements(snap.id, cal, snap);
  const ev = eventFish(cal);
  type Row = OwnedFish & { sortDay: number; seq: number };
  const rows: Row[] = [];
  for (const [id, day] of g.firstDay) {
    const sp = BY_ID.get(id)!;
    rows.push({ id, ref: String(sp.no), rar: sp.rar, kind: 'gacha', day: ymdOf(cal.start + day), sortDay: cal.start + day, seq: g.firstSeq.get(id)!,
      count: g.count.get(id)!, lucky: luckyLevel(g.count.get(id)!, g.shineAt.get(id)) });
  }
  ach.forEach((a, k) => {
    const sp = BY_ID.get(a.fish)!;
    rows.push({ id: a.fish, ref: String(sp.no), rar: sp.rar, kind: 'achievement', day: ymdOf(a.days[0]), sortDay: a.days[0], seq: k, count: a.days.length, lucky: a.level });
  });
  ev.forEach((e, k) => {
    rows.push({ id: e.fish, ref: `H${EVENT_FISH_ORDER.indexOf(e.fish) + 1}`, rar: 0, kind: 'event', day: ymdOf(e.day), sortDay: e.day, seq: k, count: 1, lucky: 0 });
  });
  rows.sort((a, b) => a.sortDay - b.sortDay || KIND_ORDER[a.kind] - KIND_ORDER[b.kind] || a.seq - b.seq);
  const collection: OwnedFish[] = rows.map(({ sortDay: _d, seq: _s, ...f }) => f);
  const have = new Set(collection.map((f) => f.id));
  const byRarity = ([1, 2, 3, 4] as const).map((r) => {
    const all = SPECIES.filter((s) => s.rar === r);
    return { got: all.filter((s) => have.has(s.id)).length, total: all.length };
  });
  const species = SPECIES.filter((s) => have.has(s.id)).length;
  const buddy = makeBuddy(snap.id, cal.total);
  return {
    login: snap.login,
    collection, buddy,
    tank: tankLook(cal, snap, todayYmd),
    numbers: {
      total: cal.total, thisYear: cal.yearTotal, species, speciesMax: SPECIES.length,
      lucky: collection.filter((f) => f.lucky > 0).length + (buddy.lucky > 0 ? 1 : 0),
      toNextFish: 5 - (cal.total % 5),
    },
    byRarity,
    achievements: ach.map((a) => a.id),
  };
}
