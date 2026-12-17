// Yearly events. Table rule (03): add a year's fish BEFORE its window starts; never edit or add a year
// whose window has started. A year missing from the table gives no fish. test/unit/events.test.ts guards past rows.
export interface EventDef { id: string; from: string; to: string; fishByYear: Record<number, string> }
export const EVENTS: EventDef[] = [
  { id: 'christmas', from: '12-18', to: '12-25', fishByYear: { 2026: 'tree-lionfish', 2027: 'rudolph-seahorse' } },
];
// Event fish numbers for &pin (H1, H2, ...): order of first appearance in the table, append only.
export const EVENT_FISH_ORDER = ['tree-lionfish', 'rudolph-seahorse'];
