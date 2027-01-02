import { load, log, CACHE, type Deps, type Env } from './common';
import { SOCIAL_PNG } from '../assets/social';
import { renderPickPage, PICK_JS, PICK_JS_V } from '../pick/page';
import { buildCalendar } from '../engine/calendar';
import { achievementProgress } from '../engine/achievements';

const CSP = "default-src 'none'; script-src 'self'; style-src 'unsafe-inline'; img-src 'self' data:; form-action 'self'; base-uri 'none'; frame-ancestors 'none'";
const html = (body: string, cache: string) => new Response(body, {
  headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': cache, 'content-security-policy': CSP, 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer' },
});
export async function pickRoute(url: URL, query: (k: string) => string | undefined, env: Env, deps: Deps): Promise<Response> {
  const lang = (query('lang') ?? '').toLowerCase() === 'en' ? 'en' : 'ko';   // Korean first; ?lang=en for English
  const raw = (query('username') ?? '').trim();
  if (!raw) return html(renderPickPage({ lang, origin: url.origin, login: null, state: null, error: null }), CACHE.pick);
  const l = await load(query, env, deps);
  if (!l.ok) {
    log({ route: 'pick', login: l.q.login, result: l.result, reason: l.reason });
    return html(renderPickPage({ lang, origin: url.origin, login: l.q.login, typed: raw.slice(0, 100), state: null, error: l.kind }), l.kind === 'notFound' ? CACHE.pick : CACHE.outage);
  }
  log({ route: 'pick', login: l.q.login, result: 'ok', ghMs: l.stats.ghMs, ghRemaining: l.stats.ghRemaining });
  return html(renderPickPage({ lang, origin: url.origin, login: l.q.login, state: l.state, today: l.today, progress: achievementProgress(buildCalendar(l.snap, l.today), l.snap, l.state.collection), error: null }), CACHE.pick);
}
/** The page asks for /pick.js?v=<hash of the script>, so a new page never runs a script the browser kept from an older one.
 *  Only the matching version may be cached; any other request gets the current script without keeping it. */
const socialBytes = Uint8Array.from(atob(SOCIAL_PNG), (ch) => ch.charCodeAt(0));
/** /social.png: the link preview picture that /pick's og:image points at. */
export const socialRoute = () => new Response(socialBytes, {
  headers: { 'content-type': 'image/png', 'cache-control': 'public, max-age=86400', 'x-content-type-options': 'nosniff' },
});
export const pickJsRoute = (v: string | undefined) => new Response(PICK_JS, {
  headers: { 'content-type': 'text/javascript; charset=utf-8', 'cache-control': v === PICK_JS_V ? 'public, max-age=86400' : CACHE.none, 'x-content-type-options': 'nosniff' },
});
