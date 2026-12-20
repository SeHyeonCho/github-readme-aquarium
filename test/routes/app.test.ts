import { describe, it, expect, vi, beforeEach } from 'vitest';
import { createApp } from '../../src/app';
import { GitHubError } from '../../src/github/client';
import { PROFILES } from '../fixtures/snapshots';
import type { Deps } from '../../src/routes/common';
import { computeState } from '../../src/engine/state';
import { FISH_SLOTS } from '../../src/content/thresholds';
import { PICK_JS } from '../../src/pick/page';

const NOW = Date.parse('2026-12-17T03:00:00Z'); // 12:00 in Seoul
function deps(over: Partial<Deps> = {}): Deps {
  return { getSnapshot: async () => PROFILES.student.snap, now: () => NOW, ...over };
}
const get = (d: Deps, path: string) => createApp(d).request(path, {}, { GITHUB_TOKEN: 'test-token' });

beforeEach(() => { vi.spyOn(console, 'log').mockImplementation(() => {}); });

describe('routes', () => {
  it('ok aquarium: svg, 200, 6h cache, no token in logs', async () => {
    const r = await get(deps(), '/aquarium?username=sehyeon&theme=day');
    expect(r.status).toBe(200);
    expect(r.headers.get('content-type')).toContain('image/svg+xml');
    expect(r.headers.get('cache-control')).toBe('public, max-age=21600, stale-while-revalidate=3600');
    expect(r.headers.get('x-content-type-options')).toBe('nosniff');
    expect((await r.text()).startsWith('<svg')).toBe(true);
    const lines = (console.log as any).mock.calls.map((c: any[]) => String(c[0]));
    expect(lines.join('\n')).not.toContain('test-token');
    expect(JSON.parse(lines.at(-1)!)).toMatchObject({ route: 'aquarium', login: 'sehyeon', result: 'ok' });
  });
  it('theme=auto caches only until the next day/night switch', async () => {
    const r = await get(deps(), '/aquarium?username=sehyeon&tz=Asia/Seoul');
    expect(r.headers.get('cache-control')).toBe(`public, max-age=${6 * 3600}, stale-while-revalidate=3600`);
    const r2 = await get(deps({ now: () => Date.parse('2026-12-17T08:30:00Z') }), '/aquarium?username=sehyeon&tz=Asia/Seoul');
    expect(r2.headers.get('cache-control')).toBe('public, max-age=1800, stale-while-revalidate=3600');
  });
  it('bad login: notFound picture without calling GitHub', async () => {
    const getSnapshot = vi.fn();
    const r = await get(deps({ getSnapshot }), '/aquarium?username=-bad--name');
    expect(r.status).toBe(200);
    expect(r.headers.get('cache-control')).toBe('public, max-age=3600, stale-while-revalidate=3600');
    expect(getSnapshot).not.toHaveBeenCalled();
  });
  it('unknown user: notFound picture', async () => {
    const r = await get(deps({ getSnapshot: async () => { throw new GitHubError({ kind: 'not-found' }); } }), '/collection?username=nobody');
    expect(r.status).toBe(200);
    expect(r.headers.get('cache-control')).toContain('max-age=3600');
  });
  for (const [reason, result] of [['timeout', 'outage'], ['rate-limit', 'rate_limited'], ['auth', 'token_invalid']] as const) {
    it(`GitHub ${reason}: outage picture, 5 min cache, logged as ${result}`, async () => {
      const r = await get(deps({ getSnapshot: async () => { throw new GitHubError({ kind: 'outage', reason }); } }), '/aquarium?username=sehyeon');
      expect(r.status).toBe(200);
      expect(r.headers.get('cache-control')).toBe('public, max-age=300');
      const last = JSON.parse(String((console.log as any).mock.calls.at(-1)[0]));
      expect(last.result).toBe(result);
    });
  }
  it('no token configured: outage picture (real deps)', async () => {
    const r = await createApp().request('/aquarium?username=sehyeon', {}, {});
    expect(r.status).toBe(200);
    expect(r.headers.get('cache-control')).toBe('public, max-age=300');
  });
  it('bug in rendering: outage picture, not a 500', async () => {
    const r = await get(deps({ getSnapshot: async () => ({ ...PROFILES.student.snap, days: null as any }) }), '/aquarium?username=sehyeon');
    expect(r.status).toBe(200);
    expect(r.headers.get('content-type')).toContain('image/svg+xml');
    expect(r.headers.get('cache-control')).toBe('public, max-age=300');
  });
  it('healthz: no-store json', async () => {
    const r = await get(deps(), '/healthz');
    expect(r.headers.get('cache-control')).toBe('no-store');
    expect(await r.json()).toMatchObject({ ok: true });
  });
  it('pick: html with CSP; pick.js served', async () => {
    const r = await get(deps(), '/pick?username=sehyeon&lang=ko');
    expect(r.headers.get('content-type')).toContain('text/html');
    expect(r.headers.get('content-security-policy')).toContain("script-src 'self'");
    const html = await r.text();
    expect(html).toContain('lang="ko"');
    expect(html).not.toMatch(/<script>[^<]/);
    const js = await get(deps(), '/pick.js');
    expect(js.headers.get('content-type')).toContain('javascript');
  });
  it('pick: Korean by default, English with lang=en', async () => {
    const ko = await (await get(deps(), '/pick')).text();
    expect(ko).toContain('lang="ko"');
    expect(ko).toContain('lang=en">English</a>');
    expect(ko).not.toContain('name="lang"');
    const en = await (await get(deps(), '/pick?username=sehyeon&lang=en')).text();
    expect(en).toContain('lang="en"');
    expect(en).toContain('<input type="hidden" name="lang" value="en">');
    expect(en).toContain('lang=ko">한국어</a>');
  });
  it('pick: the pick limit follows the tank tier, and the preview waits for its button', async () => {
    const html = await (await get(deps(), '/pick?username=sehyeon')).text();
    const tier = computeState(PROFILES.student.snap, PROFILES.student.today).tank.tier as keyof typeof FISH_SLOTS;
    const n = FISH_SLOTS[tier][0];
    expect(html).toContain(`data-slots="${n}"`);
    expect(html).toContain(`0 / ${n}칸`);
    expect(html.match(/<li class="slot auto">/g)?.length).toBe(n);
    expect(html).toContain('id="refresh"');
    expect(html).not.toContain('src="/aquarium?username=sehyeon&');
    expect(PICK_JS).not.toMatch(/setTimeout/);
  });
  it('pick: an unknown username shows a readable error in light and dark mode', async () => {
    const html = await (await get(deps({ getSnapshot: async () => { throw new GitHubError({ kind: 'not-found' }); } }), '/pick?username=nosuchuser')).text();
    expect(html).toContain('<p class="err" id="err" role="alert">');
    expect(html).toContain("'nosuchuser' 아이디를 찾지 못했습니다");
    expect(html).toContain('aria-invalid="true" aria-describedby="err"');
    // The dark theme sets light body text, so the error box needs its own dark background and text colour.
    expect(html).toMatch(/prefers-color-scheme:dark\)\{[^@]*\.err\{background:#3a1c1c[^}]*color:#ffd7d2/);
    expect(html).toMatch(/\.err\{[^}]*color:#8a1f17/);
  });
  it('/ redirects to /pick', async () => {
    const r = await get(deps(), '/');
    expect(r.status).toBe(302);
    expect(r.headers.get('location')).toMatch(/\/pick$/);
  });
});
