// Shared request path for the image routes: parse -> GitHub -> state, with every failure turned into a picture.
import { fetchSnapshot, GitHubError, type FetchStats } from '../github/client';
import { computeState, type AquariumState } from '../engine/state';
import { parseQuery, resolveTheme, type ParsedQuery, type Theme } from '../params/parse';
import { renderNotice, type NoticeKind } from '../render/notices';
import { RULES_VERSION } from '../content/rules';
import type { GitHubSnapshot } from '../github/snapshot';

export interface Env { GITHUB_TOKEN?: string }
export interface Deps {
  /** swap in fixtures in tests; the real one calls GitHub with env.GITHUB_TOKEN */
  getSnapshot: (login: string, env: Env, stats: FetchStats) => Promise<GitHubSnapshot>;
  now: () => number;
}
const REUSE_MS = 10 * 60_000;
const MAX_KEPT = 100;
/** /pick asks for the same person over and over (the page, the first preview, every new preview), and each picture has its
 *  own URL, so the picture cache can't help. Keep the GitHub answers in this Worker instance's memory for 10 minutes so
 *  they don't all spend the shared GitHub limit. Best effort: another instance starts empty and asks GitHub itself. */
export function reuseSnapshots(get: Deps['getSnapshot'], now: Deps['now']): Deps['getSnapshot'] {
  const kept = new Map<string, { at: number; snap: GitHubSnapshot }>();
  return async (login, env, stats) => {
    const key = login.toLowerCase();
    const hit = kept.get(key);
    if (hit && now() - hit.at < REUSE_MS) return hit.snap;
    const snap = await get(login, env, stats);
    kept.delete(key);                       // re-insert at the end, so the oldest entry is always first
    if (!snap.incomplete) kept.set(key, { at: now(), snap });
    if (kept.size > MAX_KEPT) kept.delete(kept.keys().next().value!);
    return snap;
  };
}
export const realDeps: Deps = {
  getSnapshot: reuseSnapshots(async (login, env, stats) => {
    if (!env.GITHUB_TOKEN) throw new GitHubError({ kind: 'outage', reason: 'auth' });
    return fetchSnapshot(login, { token: env.GITHUB_TOKEN }, new Date().toISOString(), stats);
  }, () => Date.now()),
  now: () => Date.now(),
};

export const CACHE = {
  ok: (maxAge: number) => `public, max-age=${maxAge}, stale-while-revalidate=3600`,
  notFound: 'public, max-age=3600, stale-while-revalidate=3600',
  outage: 'public, max-age=300',
  pick: 'public, max-age=600',
  none: 'no-store',
};
export function svgResponse(svg: string, cacheControl: string): Response {
  return new Response(svg, {
    status: 200,
    headers: {
      'content-type': 'image/svg+xml; charset=utf-8',
      'cache-control': cacheControl,
      'x-content-type-options': 'nosniff',
      'x-aquarium-rules': RULES_VERSION,
    },
  });
}
export type LogResult = 'ok' | 'not_found' | 'outage' | 'rate_limited' | 'token_invalid' | 'bug';
export function log(entry: { route: string; login: string | null; result: LogResult; ghMs?: number; ghRemaining?: number | null; svgBytes?: number; reason?: string }) {
  // One JSON line. Never the token or request headers.
  console.log(JSON.stringify({ ...entry, rules: RULES_VERSION }));
}

export type Loaded =
  | { ok: true; q: ParsedQuery; theme: Theme; maxAge: number; today: string; state: AquariumState; snap: GitHubSnapshot; stats: FetchStats }
  | { ok: false; q: ParsedQuery; theme: Theme; kind: NoticeKind; result: LogResult; stats: FetchStats; reason?: string };

export async function load(query: (k: string) => string | undefined, env: Env, deps: Deps): Promise<Loaded> {
  const q = parseQuery(query);
  const { theme, maxAge, today } = resolveTheme(q.themeAsked, deps.now(), q.tz);
  const stats: FetchStats = { ghMs: 0, ghRemaining: null, calls: 0 };
  if (!q.login) return { ok: false, q, theme, kind: 'notFound', result: 'not_found', stats, reason: 'bad_login' };
  try {
    const snap = await deps.getSnapshot(q.login, env, stats);
    return { ok: true, q, theme, maxAge, today, state: computeState(snap, today), snap, stats };
  } catch (e) {
    if (e instanceof GitHubError) {
      const f = e.failure;
      if (f.kind === 'not-found') return { ok: false, q, theme, kind: 'notFound', result: 'not_found', stats };
      const result: LogResult = f.reason === 'rate-limit' || f.reason === 'low-budget' ? 'rate_limited' : f.reason === 'auth' ? 'token_invalid' : 'outage';
      return { ok: false, q, theme, kind: 'outage', result, stats, reason: f.reason };
    }
    throw e;
  }
}
export function noticeResponse(route: string, l: Extract<Loaded, { ok: false }>): Response {
  const svg = renderNotice(l.kind, l.theme, l.q.scale);
  log({ route, login: l.q.login, result: l.result, ghMs: l.stats.ghMs, ghRemaining: l.stats.ghRemaining, svgBytes: svg.length, reason: l.reason });
  return svgResponse(svg, l.kind === 'notFound' ? CACHE.notFound : CACHE.outage);
}
