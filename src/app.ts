// Hono app. Routes: /aquarium, /collection, /pick (+ /pick.js, /social.png), /healthz. Image routes always answer 200 + a picture.
import { Hono } from 'hono';
import { aquariumRoute, collectionRoute } from './routes/images';
import { pickRoute, pickJsRoute, socialRoute } from './routes/pick';
import { realDeps, svgResponse, log, CACHE, type Deps, type Env } from './routes/common';
import { renderNotice } from './render/notices';
import { RULES_VERSION } from './content/rules';

export const VERSION = '0.1.0';
export function createApp(deps: Deps = realDeps) {
  const app = new Hono<{ Bindings: Env }>();
  app.get('/aquarium', (c) => aquariumRoute((k) => c.req.query(k), c.env ?? {}, deps));
  app.get('/collection', (c) => collectionRoute((k) => c.req.query(k), c.env ?? {}, deps));
  app.get('/pick', (c) => pickRoute(new URL(c.req.url), (k) => c.req.query(k), c.env ?? {}, deps));
  app.get('/pick.js', (c) => pickJsRoute(c.req.query('v')));
  app.get('/social.png', () => socialRoute());
  app.get('/healthz', () => new Response(JSON.stringify({ ok: true, version: VERSION, rules: RULES_VERSION }), {
    headers: { 'content-type': 'application/json', 'cache-control': CACHE.none },
  }));
  app.get('/', (c) => Response.redirect(new URL('/pick', c.req.url).toString(), 302));
  app.onError((err, c) => {
    const path = new URL(c.req.url).pathname;
    log({ route: path.slice(1) || 'root', login: c.req.query('username') ?? null, result: 'bug', reason: String((err as Error)?.stack ?? err).slice(0, 2000) });
    if (path === '/aquarium' || path === '/collection') {
      const th = c.req.query('theme') === 'night' ? 'night' : 'day';
      return svgResponse(renderNotice('outage', th, 2), CACHE.outage);
    }
    return new Response('Something went wrong. Please try again in a few minutes.', { status: 500, headers: { 'cache-control': CACHE.none } });
  });
  return app;
}
