import { renderAquarium } from '../render/aquarium';
import { renderCollection } from '../render/collection';
import { resolveSeason } from '../params/parse';
import { load, noticeResponse, svgResponse, log, CACHE, type Deps, type Env } from './common';

export async function aquariumRoute(query: (k: string) => string | undefined, env: Env, deps: Deps): Promise<Response> {
  const l = await load(query, env, deps);
  if (!l.ok) return noticeResponse('aquarium', l);
  const { svg } = renderAquarium(l.state, { theme: l.theme, scale: l.q.scale, pins: l.q.pins, luckyCap: l.q.luckyCap, seedId: l.snap.id, season: resolveSeason(l.q.seasonAsked, l.today, l.q.tz) });
  log({ route: 'aquarium', login: l.q.login, result: 'ok', ghMs: l.stats.ghMs, ghRemaining: l.stats.ghRemaining, svgBytes: svg.length });
  return svgResponse(svg, l.snap.incomplete ? CACHE.outage : CACHE.ok(l.maxAge));   // a decoration may be missing: try again soon
}
export async function collectionRoute(query: (k: string) => string | undefined, env: Env, deps: Deps): Promise<Response> {
  const l = await load(query, env, deps);
  if (!l.ok) return noticeResponse('collection', l);
  const svg = renderCollection(l.state, { theme: l.theme, scale: l.q.scale, seedId: l.snap.id });
  log({ route: 'collection', login: l.q.login, result: 'ok', ghMs: l.stats.ghMs, ghRemaining: l.stats.ghRemaining, svgBytes: svg.length });
  return svgResponse(svg, CACHE.ok(l.maxAge));
}
