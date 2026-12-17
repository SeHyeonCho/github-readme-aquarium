// Dates as whole days since 1970-01-01 (UTC). Pure: no clock here.
export type Ymd = string; // 'YYYY-MM-DD'
const DAY = 86_400_000;
export function dayNum(ymd: Ymd): number {
  const [y, m, d] = ymd.slice(0, 10).split('-').map(Number);
  return Math.round(Date.UTC(y, m - 1, d) / DAY);
}
export function ymdOf(n: number): Ymd {
  return new Date(n * DAY).toISOString().slice(0, 10);
}
/** 0 = Monday … 6 = Sunday */
export function weekday(n: number): number {
  return (((n + 3) % 7) + 7) % 7; // 1970-01-01 was a Thursday
}
export function parts(n: number): { y: number; m: number; d: number } {
  const dt = new Date(n * DAY);
  return { y: dt.getUTCFullYear(), m: dt.getUTCMonth() + 1, d: dt.getUTCDate() };
}
/** Today's date and local hour in an IANA zone, from a given instant. Falls back to UTC on a bad zone. */
export function localNow(instantMs: number, tz: string): { ymd: Ymd; hour: number; minute: number; second: number; tz: string } {
  let zone = tz;
  let fmt: Intl.DateTimeFormat;
  try {
    fmt = new Intl.DateTimeFormat('en-CA', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' });
  } catch {
    zone = 'UTC';
    fmt = new Intl.DateTimeFormat('en-CA', { timeZone: 'UTC', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' });
  }
  const p: Record<string, string> = {};
  for (const x of fmt.formatToParts(new Date(instantMs))) p[x.type] = x.value;
  return { ymd: `${p.year}-${p.month}-${p.day}`, hour: Number(p.hour) % 24, minute: Number(p.minute), second: Number(p.second), tz: zone };
}
