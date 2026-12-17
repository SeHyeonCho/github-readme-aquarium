import { sha256 } from '../lib/sha256';
import { RULES } from '../content/rules';

const SYL = ['Bo', 'Pi', 'Mo', 'Lu', 'Ki', 'Nu', 'Ta', 'Ri', 'Po', 'Mi', 'Zu', 'Fi', 'Co', 'Bu', 'Pa', 'Do', 'Gu', 'Ne', 'Wo', 'Ya'];
const END = ['', '', '', 'n', 'p', 'b', 'ko', 'lo'];
export type BuddyStage = 'fry' | 'young' | 'adult';
export interface Buddy { name: string; stage: BuddyStage; look: string; pair: number; lucky: number }

/** Look and name are fixed by SHA-256(id + ':buddy'): bytes 0-3 shape/tail/colours/pattern, 4-6 the name. */
export function makeBuddy(id: number, total: number): Buddy {
  const h = sha256(`${id}:buddy`);
  const s = h[0] % 4, t = h[1] % 4, p = h[2] % 10, q = h[3] % 4;
  const name = SYL[h[4] % SYL.length] + SYL[h[5] % SYL.length].toLowerCase() + END[h[6] % END.length];
  const [young, adult] = RULES.buddyStages;
  const stage: BuddyStage = total >= adult ? 'adult' : total >= young ? 'young' : 'fry';
  const lucky = RULES.buddyLuckyAt.filter((x) => total >= x).length;
  return { name, stage, look: `${s}${t}${p}${q}`, pair: p, lucky };
}
