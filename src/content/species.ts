// The 49 gacha species in collection order. NEVER reorder or insert: only append at the end
// (test/unit/species-order.test.ts). The order decides which species a pull lands on.
import { SPECIES as ART } from '../assets/generated/species';
export type Rarity = 1 | 2 | 3 | 4;
export type SizeClass = 'S' | 'M' | 'T' | 'L' | 'X';
export interface Species { no: number; id: string; ko: string; rar: Rarity; cls: SizeClass; bottom: boolean; secret?: boolean }
export const SPECIES: Species[] = ART.map((s) => ({ no: s.no, id: s.id, ko: s.ko, rar: s.rar as Rarity, cls: s.cls as SizeClass, bottom: s.bottom }));
export const BY_ID = new Map(SPECIES.map((s) => [s.id, s]));
export const BY_NO = new Map(SPECIES.map((s) => [s.no, s]));
export const SPECIES_COUNT = SPECIES.length;
export const byRarity = (r: Rarity) => SPECIES.filter((s) => s.rar === r);
