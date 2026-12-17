import { dayNum } from '../lib/date';
import { EVENTS } from '../content/events';
import type { Calendar } from './calendar';

export interface EventHit { event: string; year: number; fish: string; day: number }
export function eventFish(cal: Calendar): EventHit[] {
  const out: EventHit[] = [];
  for (const ev of EVENTS) {
    for (const [yy, fish] of Object.entries(ev.fishByYear)) {
      const y = Number(yy);
      const a = dayNum(`${y}-${ev.from}`) - cal.start, b = dayNum(`${y}-${ev.to}`) - cal.start;
      for (let i = Math.max(0, a); i <= Math.min(b, cal.counts.length - 1); i++) {
        if (cal.counts[i] > 0) { out.push({ event: ev.id, year: y, fish, day: cal.start + i }); break; }
      }
    }
  }
  return out;
}
