import { load, log, CACHE, type Deps, type Env } from './common';
import { renderPickPage, PICK_JS } from '../pick/page';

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
    return html(renderPickPage({ lang, origin: url.origin, login: l.q.login, state: null, error: l.kind }), l.kind === 'notFound' ? CACHE.pick : CACHE.outage);
  }
  log({ route: 'pick', login: l.q.login, result: 'ok', ghMs: l.stats.ghMs, ghRemaining: l.stats.ghRemaining });
  return html(renderPickPage({ lang, origin: url.origin, login: l.q.login, state: l.state, error: null }), CACHE.pick);
}
export const pickJsRoute = () => new Response(PICK_JS, {
  headers: { 'content-type': 'text/javascript; charset=utf-8', 'cache-control': 'public, max-age=86400', 'x-content-type-options': 'nosniff' },
});
