// Every species in collection order. NEVER reorder or insert: only append at the end
// (test/unit/core.test.ts). The order decides which species a pull lands on.
// A new ★ or ★★ species also needs its date in ADDED_ON, or every past pull would be drawn again from a longer list.
import { SPECIES as ART } from '../assets/generated/species';
export type Rarity = 1 | 2 | 3 | 4;
export type SizeClass = 'S' | 'M' | 'T' | 'L' | 'X';
export interface Species { no: number; id: string; ko: string; rar: Rarity; cls: SizeClass; bottom: boolean; secret?: boolean; addedOn?: string }

/** ★ and ★★ species added after launch: id -> the day it goes live (YYYY-MM-DD, Korean time). Pulls up to and including
 *  that day keep choosing from the older species, so nobody's collection or lucky levels change; pulls after it can land on
 *  the new one. Write it in the same commit as the fish and never change it afterwards. */
export const ADDED_ON: Record<string, string> = {
  'royal-gramma': '2027-01-02', piranha: '2027-01-02', 'emperor-angelfish': '2027-01-02', mandarinfish: '2027-01-02', 'clown-triggerfish': '2027-01-02',
};
export const SPECIES: Species[] = ART.map((s) => ({ no: s.no, id: s.id, ko: s.ko, rar: s.rar as Rarity, cls: s.cls as SizeClass, bottom: s.bottom, addedOn: ADDED_ON[s.id] }));
export const BY_ID = new Map(SPECIES.map((s) => [s.id, s]));
export const BY_NO = new Map(SPECIES.map((s) => [s.no, s]));
export const SPECIES_COUNT = SPECIES.length;
export const byRarity = (r: Rarity) => SPECIES.filter((s) => s.rar === r);
