import { renderAquarium } from '../render/aquarium';
import { renderCollection } from '../render/collection';
import { resolveSeason } from '../params/parse';
import { load, noticeResponse, svgResponse, log, drawn, CACHE, PICTURE_WAIT_MS, type Deps, type Env, type Later } from './common';

export async function aquariumRoute(query: (k: string) => string | undefined, env: Env, deps: Deps, later: Later): Promise<Response> {
  const l = await load(query, env, deps, later, PICTURE_WAIT_MS);
  if (!l.ok) return noticeResponse('aquarium', l);
  const { svg } = renderAquarium(l.state, { theme: l.theme, scale: l.q.scale, pins: l.q.pins, luckyCap: l.q.luckyCap, seedId: l.snap.id, season: resolveSeason(l.q.seasonAsked, l.today, l.q.tz) });
  log({ route: 'aquarium', ...drawn(l), svgBytes: svg.length });
  return svgResponse(svg, l.trouble ? CACHE.copy(l.maxAge) : l.snap.incomplete ? CACHE.outage : CACHE.ok(l.maxAge));   // a decoration may be missing: try again soon
}
export async function collectionRoute(query: (k: string) => string | undefined, env: Env, deps: Deps, later: Later): Promise<Response> {
  const l = await load(query, env, deps, later, PICTURE_WAIT_MS);
  if (!l.ok) return noticeResponse('collection', l);
  const svg = renderCollection(l.state, { theme: l.theme, scale: l.q.scale, seedId: l.snap.id });
  log({ route: 'collection', ...drawn(l), svgBytes: svg.length });
  return svgResponse(svg, l.trouble ? CACHE.copy(l.maxAge) : CACHE.ok(l.maxAge));
}
