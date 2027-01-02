// Shared request path for the image routes: parse -> GitHub (or the last copy) -> state, with every failure turned into a picture.
import { fetchSnapshot, GitHubError, type FetchStats } from '../github/client';
import { readCopy, saveCopy } from '../github/copies';
import { computeState, type AquariumState } from '../engine/state';
import { parseQuery, resolveTheme, type ParsedQuery, type Theme } from '../params/parse';
import { renderNotice, type NoticeKind } from '../render/notices';
import { RULES_VERSION } from '../content/rules';
import { localNow } from '../lib/date';
import type { GitHubSnapshot } from '../github/snapshot';

export interface Env { GITHUB_TOKEN?: string; SNAPSHOTS?: KVNamespace }
/** Hands over work that may finish after the answer is sent (ctx.waitUntil). The work must not reject. */
export type Later = (work: Promise<unknown>) => void;
export interface Deps {
  /** swap in fixtures in tests; the real one calls GitHub with env.GITHUB_TOKEN */
  getSnapshot: (login: string, env: Env, stats: FetchStats, later: Later) => Promise<GitHubSnapshot>;
  now: () => number;
}
const REUSE_MS = 10 * 60_000;
const MAX_KEPT = 100;
/** /pick asks for the same person over and over (the page, the first preview, every new preview), and each picture has its
 *  own URL, so the picture cache can't help. Keep the GitHub answers in this Worker instance's memory for 10 minutes so
 *  they don't all spend the shared GitHub limit. Best effort: another instance starts empty and asks GitHub itself. */
export function reuseSnapshots(get: Deps['getSnapshot'], now: Deps['now']): Deps['getSnapshot'] {
  const kept = new Map<string, { at: number; snap: GitHubSnapshot }>();
  return async (login, env, stats, later) => {
    const key = login.toLowerCase();
    const hit = kept.get(key);
    if (hit && now() - hit.at < REUSE_MS) return hit.snap;
    const snap = await get(login, env, stats, later);
    kept.delete(key);                       // re-insert at the end, so the oldest entry is always first
    if (!snap.incomplete) kept.set(key, { at: now(), snap });
    if (kept.size > MAX_KEPT) kept.delete(kept.keys().next().value!);
    return snap;
  };
}
/** Leave a copy of every good GitHub answer for the day GitHub doesn't answer. */
export function keepCopies(get: Deps['getSnapshot'], now: Deps['now']): Deps['getSnapshot'] {
  return async (login, env, stats, later) => {
    const snap = await get(login, env, stats, later);
    if (env.SNAPSHOTS) later(saveCopy(env.SNAPSHOTS, login, snap, now()).catch((e) => log({ route: 'copy', login, result: 'not_saved', reason: String(e) })));
    return snap;
  };
}
export const realDeps: Deps = {
  getSnapshot: reuseSnapshots(keepCopies(async (login, env, stats) => {
    if (!env.GITHUB_TOKEN) throw new GitHubError({ kind: 'outage', reason: 'auth' });
    return fetchSnapshot(login, { token: env.GITHUB_TOKEN }, new Date().toISOString(), stats);
  }, () => Date.now()), () => Date.now()),
  now: () => Date.now(),
};

export const CACHE = {
  ok: (maxAge: number) => `public, max-age=${maxAge}, stale-while-revalidate=3600`,
  notFound: 'public, max-age=3600, stale-while-revalidate=3600',
  outage: 'public, max-age=300',
  /** a tank drawn from the copy: ask GitHub again soon, and show this one meanwhile */
  copy: (maxAge: number) => `public, max-age=${Math.min(300, maxAge)}, stale-while-revalidate=3600`,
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
export type LogResult = 'ok' | 'not_found' | 'outage' | 'slow' | 'rate_limited' | 'token_invalid' | 'not_saved' | 'bug';
/** `copy` is when the copy was taken, if the answer was drawn from one; `result` still says what went wrong with GitHub. */
export function log(entry: { route: string; login: string | null; result: LogResult; copy?: string; ghMs?: number; ghRemaining?: number | null; svgBytes?: number; reason?: string }) {
  // One JSON line. Never the token or request headers.
  console.log(JSON.stringify({ ...entry, rules: RULES_VERSION }));
}

/** What went wrong with GitHub, for the log line. */
interface Trouble { result: LogResult; reason?: string }
function troubleOf(e: GitHubError): Trouble {
  const f = e.failure;
  if (f.kind === 'not-found') return { result: 'not_found' };
  return { result: f.reason === 'rate-limit' || f.reason === 'low-budget' ? 'rate_limited' : f.reason === 'auth' ? 'token_invalid' : 'outage', reason: f.reason };
}
/** GitHub's image proxy is said to give up on a picture after 3 to 4 seconds (badges/shields#1568), so with a
 *  copy to draw a picture doesn't wait for the whole 8 second GitHub budget. */
export const PICTURE_WAIT_MS = 2500;

/** GitHub's answer, or the last copy when GitHub fails or takes longer than waitMs. Without a copy it's GitHub or nothing,
 *  and a user GitHub doesn't know is never drawn from a copy. */
async function liveOrCopy(live: Promise<GitHubSnapshot>, copyOf: () => Promise<GitHubSnapshot | null>, waitMs: number | undefined, later: Later): Promise<{ snap: GitHubSnapshot; trouble?: Trouble }> {
  const answer = live.then((snap) => ({ snap }), (error: unknown) => ({ error }));
  let timer: ReturnType<typeof setTimeout> | undefined;
  const early = waitMs === undefined ? await answer
    : await Promise.race([answer, new Promise<null>((done) => { timer = setTimeout(() => done(null), waitMs); })]).finally(() => clearTimeout(timer));
  if (early && 'snap' in early) return early;
  if (early && !(early.error instanceof GitHubError && early.error.failure.kind === 'outage')) throw early.error;
  const snap = await copyOf().catch(() => null);
  if (snap) {
    if (!early) later(answer);                            // let GitHub finish: the next picture and the copy get its answer
    return { snap, trouble: early ? troubleOf(early.error as GitHubError) : { result: 'slow' } };
  }
  const last = early ?? await answer;
  if ('snap' in last) return last;
  throw last.error;
}

export type Loaded =
  | { ok: true; q: ParsedQuery; theme: Theme; maxAge: number; today: string; asOf: string; state: AquariumState; snap: GitHubSnapshot; stats: FetchStats; trouble?: Trouble }
  | { ok: false; q: ParsedQuery; theme: Theme; kind: NoticeKind; result: LogResult; stats: FetchStats; reason?: string };

export async function load(query: (k: string) => string | undefined, env: Env, deps: Deps, later: Later, waitMs?: number): Promise<Loaded> {
  const q = parseQuery(query);
  const { theme, maxAge, today } = resolveTheme(q.themeAsked, deps.now(), q.tz);
  const stats: FetchStats = { ghMs: 0, ghRemaining: null, calls: 0 };
  const login = q.login;
  if (!login) return { ok: false, q, theme, kind: 'notFound', result: 'not_found', stats, reason: 'bad_login' };
  try {
    const { snap, trouble } = await liveOrCopy(deps.getSnapshot(login, env, stats, later), async () => (env.SNAPSHOTS ? readCopy(env.SNAPSHOTS, login) : null), waitMs, later);
    // A copy is drawn as of the day it was taken. Counting its days from today would read the days GitHub was away as days off.
    const asOf = trouble ? localNow(Date.parse(snap.fetchedAt), q.tz).ymd : today;
    return { ok: true, q, theme, maxAge, today, asOf, state: computeState(snap, asOf), snap, stats, trouble };
  } catch (e) {
    if (!(e instanceof GitHubError)) throw e;
    return { ok: false, q, theme, kind: e.failure.kind === 'not-found' ? 'notFound' : 'outage', stats, ...troubleOf(e) };
  }
}
/** The log fields of a page or picture that was drawn. */
export const drawn = (l: Extract<Loaded, { ok: true }>) => ({
  login: l.q.login, result: l.trouble?.result ?? 'ok' as LogResult, reason: l.trouble?.reason, copy: l.trouble && l.snap.fetchedAt, ghMs: l.stats.ghMs, ghRemaining: l.stats.ghRemaining,
});
export function noticeResponse(route: string, l: Extract<Loaded, { ok: false }>): Response {
  const svg = renderNotice(l.kind, l.theme, l.q.scale);
  log({ route, login: l.q.login, result: l.result, ghMs: l.stats.ghMs, ghRemaining: l.stats.ghRemaining, svgBytes: svg.length, reason: l.reason });
  return svgResponse(svg, l.kind === 'notFound' ? CACHE.notFound : CACHE.outage);
}
