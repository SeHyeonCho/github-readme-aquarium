// Holiday events. Table rule (03): write a year's round BEFORE its window starts; never edit or add a round
// whose window has started. A year missing from the table gives no fish. test/unit/engine.test.ts pins past rounds.
// Every round carries its own dates: lunar holidays move every year (Seollal: 2027-02-07, 2028-01-27).
export interface EventRound { year: number; from: string; to: string; fish: string }
export interface EventDef { id: string; emoji: string; name: { ko: string; en: string }; rounds: EventRound[] }
export const EVENTS: EventDef[] = [
  { id: 'christmas', emoji: '🎄', name: { ko: '크리스마스', en: 'Christmas' }, rounds: [
    { year: 2026, from: '2026-12-18', to: '2026-12-25', fish: 'tree-lionfish' },
    { year: 2027, from: '2027-12-18', to: '2027-12-25', fish: 'rudolph-seahorse' },
  ] },
  // Three days before Seollal to three days after
  { id: 'seollal', emoji: '🎊', name: { ko: '설날', en: 'Seollal (Korean New Year)' }, rounds: [
    { year: 2027, from: '2027-02-04', to: '2027-02-10', fish: 'pouch-puffer' },
  ] },
];
// Event fish numbers for &pin (H1, H2, ...): append only, never reorder.
export const EVENT_FISH_ORDER = ['tree-lionfish', 'rudolph-seahorse', 'pouch-puffer'];
export const EVENT_EMOJI = new Map(EVENTS.flatMap((e) => e.rounds.map((r) => [r.fish, e.emoji] as const)));
