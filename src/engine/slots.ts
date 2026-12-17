import { FISH_SLOTS } from '../content/thresholds';
import type { AquariumState, OwnedFish } from './state';
import type { Tier } from './tank';

export interface PinItem { ref: string; level?: number }
export interface SlotOptions { pins: PinItem[]; luckyCap?: number }
export interface ShownFish { id: string; ref: string; rar: number; lucky: number; buddy?: boolean }

/** Which fish swim in the tank (tank4.pick + dex_pin pins). Runs at render time because pin/lucky are URL options. */
export function pickSlots(state: AquariumState, tier: Tier, opt: SlotOptions): { shown: ShownFish[]; more: number } {
  const [slots, rareSlots] = FISH_SLOTS[tier];
  const buddy: OwnedFish = { id: 'buddy', ref: '0', rar: 1, kind: 'gacha', day: '', count: 1, lucky: state.buddy.lucky };
  const all = [buddy, ...state.collection];          // buddy is 도감 #0 and counts as ★ when auto-filling
  const rank = (f: OwnedFish) => (f.rar === 0 ? 3 : f.rar);   // event fish fill like ★★★ (가안)
  const cost = (f: OwnedFish) => (f.rar === 4 ? 3 : 1);
  const rec = new Map(all.map((f, i) => [f, i]));
  const byRef = new Map(all.map((f) => [f.ref.toUpperCase(), f]));
  const pinned: OwnedFish[] = [];
  const pinLevel = new Map<OwnedFish, number>();
  let used = 0;
  for (const p of opt.pins) {
    const f = byRef.get(p.ref.toUpperCase());
    if (!f || pinned.includes(f)) continue;
    if (used + cost(f) > slots) continue;
    pinned.push(f); used += cost(f);
    if (p.level !== undefined && f.lucky > 0) pinLevel.set(f, Math.min(p.level, f.lucky));
  }
  const rest = all.filter((f) => !pinned.includes(f));
  const rare: OwnedFish[] = [];
  const legends = rest.filter((f) => f.rar === 4);
  let free = Math.max(0, slots - used), freeRare = Math.max(0, rareSlots - used);
  let usedRare = 0;
  if (legends.length && freeRare >= 1 && free >= 3) { rare.push(legends[legends.length - 1]); usedRare += 3; }
  const pool = rest.filter((f) => f.rar !== 4).sort((a, b) => rank(b) - rank(a) || rec.get(b)! - rec.get(a)!);
  for (const f of pool) { if (usedRare >= freeRare) break; rare.push(f); usedRare += 1; }
  const recent = rest.filter((f) => !rare.includes(f) && f.rar !== 4).reverse();
  const shownRest = [...rare, ...recent.slice(0, Math.max(0, free - usedRare))];
  const chosen = [...pinned, ...shownRest];
  const cap = opt.luckyCap;
  const shown = chosen.map((f) => ({
    id: f.id, ref: f.ref, rar: f.rar, buddy: f.id === 'buddy' || undefined,
    lucky: pinLevel.get(f) ?? (cap !== undefined ? Math.min(cap, f.lucky) : f.lucky),
  }));
  return { shown, more: all.length - chosen.length };
}
