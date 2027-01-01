// URL options -> RenderOptions. Rule: a bad value is skipped quietly, never an error (01 "pin·lucky 읽는 규칙").
import { localNow } from '../lib/date';
import { LOGIN_RE } from '../github/client';
import { SPECIES_COUNT } from '../content/species';
import { EVENT_FISH_ORDER } from '../content/events';
import { SEASONS, seasonOf, type Season } from '../engine/season';
import type { PinItem } from '../engine/slots';

export type Theme = 'day' | 'night';
export interface ParsedQuery {
  login: string | null;        // null = not a valid GitHub login (USER NOT FOUND without calling GitHub)
  themeAsked: 'auto' | Theme;
  tz: string;
  scale: 2 | 3 | 4;
  pins: PinItem[];
  luckyCap?: number;
  lang: 'en' | 'ko';
  seasonAsked: 'auto' | 'off' | Season;
}
export const MAX_PINS = 14;
const SIX_HOURS = 21_600;

/** People paste "@octocat" or "https://github.com/octocat": read the username out of it. */
export function readLogin(typed: string): string {
  const s = typed.trim();
  const url = /^(?:https?:\/\/)?(?:www\.)?github\.com\/([^/?#]+)/i.exec(s);
  return (url ? url[1] : s).replace(/^@/, '');
}

export function parseQuery(q: (k: string) => string | undefined): ParsedQuery {
  const raw = readLogin(q('username') ?? '');
  const t = (q('theme') ?? 'auto').toLowerCase();
  const sc = Number(q('scale'));
  const lk = q('lucky');
  const se = (q('season') ?? 'auto').trim().toLowerCase();
  const luckyCap = lk !== undefined && /^[1-4]$/.test(lk.trim()) ? Number(lk.trim()) : undefined;
  return {
    login: LOGIN_RE.test(raw) ? raw : null,
    themeAsked: t === 'day' || t === 'night' ? t : 'auto',
    tz: (q('tz') ?? 'UTC').trim() || 'UTC',
    scale: sc === 3 || sc === 4 ? sc : 2,
    pins: parsePins(q('pin') ?? ''),
    luckyCap,
    lang: (q('lang') ?? '').toLowerCase() === 'en' ? 'en' : 'ko',
    seasonAsked: se === 'off' ? 'off' : se === 'fall' ? 'autumn' : SEASONS.find((x) => x === se) ?? 'auto',
  };
}

export function parsePins(s: string): PinItem[] {
  const out: PinItem[] = [];
  const seen = new Set<string>();
  for (const part of s.replace(/\s+/g, '').split(',')) {
    if (out.length >= MAX_PINS) break;
    const m = /^(h?\d{1,3})(?::(\d))?$/i.exec(part);
    if (!m) continue;
    let ref = m[1].toUpperCase();
    if (ref.startsWith('H')) {
      const n = Number(ref.slice(1));
      if (n < 1 || n > EVENT_FISH_ORDER.length) continue;
      ref = `H${n}`;
    } else {
      const n = Number(ref);
      if (n < 0 || n > SPECIES_COUNT) continue;
      ref = String(n);
    }
    if (seen.has(ref)) continue;
    seen.add(ref);
    const lv = m[2] !== undefined ? Number(m[2]) : undefined;
    out.push(lv !== undefined && lv >= 1 && lv <= 4 ? { ref, level: lv } : { ref });
  }
  return out;
}

/** Day 6:00-18:00 local; for auto, cache only until the next switch (05). */
export function resolveTheme(asked: 'auto' | Theme, nowMs: number, tz: string): { theme: Theme; maxAge: number; today: string } {
  const now = localNow(nowMs, tz);
  if (asked !== 'auto') return { theme: asked, maxAge: SIX_HOURS, today: now.ymd };
  const h = now.hour;
  const theme: Theme = h >= 6 && h < 18 ? 'day' : 'night';
  const nextHour = h < 6 ? 6 : h < 18 ? 18 : 30;
  const secs = (nextHour - h) * 3600 - now.minute * 60 - now.second;
  return { theme, maxAge: Math.max(60, Math.min(SIX_HOURS, secs)), today: now.ymd };
}

/** &season: today's season in the widget's time zone, a fixed one, or none. */
export function resolveSeason(asked: ParsedQuery['seasonAsked'], today: string, tz: string): Season | undefined {
  return asked === 'off' ? undefined : asked === 'auto' ? seasonOf(today, tz) : asked;
}
