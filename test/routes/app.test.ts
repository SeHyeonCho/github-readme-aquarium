import { describe, it, expect, vi, beforeEach } from 'vitest';
import { createApp } from '../../src/app';
import { GitHubError } from '../../src/github/client';
import { PROFILES, synth } from '../fixtures/snapshots';
import { dayNum, ymdOf } from '../../src/lib/date';
import { reuseSnapshots, type Deps } from '../../src/routes/common';
import { computeState } from '../../src/engine/state';
import { FISH_SLOTS } from '../../src/content/thresholds';
import { PICK_JS, PICK_JS_V } from '../../src/pick/page';
import { TEXT, fill } from '../../src/pick/i18n';
import { ACHIEVEMENTS } from '../../src/content/achievements';
import { SPECIES as ART } from '../../src/assets/generated/species';
import { FISH_NAME } from '../../src/content/names';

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
  it('the season follows the date in tz, and &season= fixes it or turns it off', async () => {
    const d = deps({ now: () => Date.parse('2027-02-28T16:00:00Z') });   // already March 1 in Seoul
    const svg = async (q: string) => (await get(d, `/aquarium?username=sehyeon&theme=day${q}`)).text();
    const [utc, seoul, sydney, off] = await Promise.all([svg(''), svg('&tz=Asia/Seoul'), svg('&tz=Australia/Sydney'), svg('&season=off')]);
    expect(utc).toBe(await svg('&season=winter')); expect(seoul).toContain('#ff9cc8'); expect(sydney).toContain('#d8452e');
    expect(off).not.toContain('@keyframes sf{'); expect(off).not.toContain('@keyframes sg{');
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
  it('pick: the full-tank message says what to do without pointing at a symbol', () => {
    expect(TEXT.ko.full).toBe('어항 칸이 꽉 찼습니다. 물고기를 빼고 다시 넣어 주세요.');
    expect(TEXT.en.full).not.toContain('×');
  });
  it('pick: the floating bar repeats the message, one sentence per line', async () => {
    const html = await (await get(deps(), '/pick?username=sehyeon')).text();
    expect(html).toContain('<a class="dock" id="dock" href="#tank"><span class="say" id="docksay" aria-hidden="true"></span>');
    expect(PICK_JS).toContain("$('docksay').textContent = t.replace('. ', '.\\n')");
    for (const T of [TEXT.ko, TEXT.en]) for (const t of [T.full, T.noRoom]) expect(t.split('. ')).toHaveLength(2);
    // Wide screens: hidden until there is a message and the one in the tank is out of sight.
    expect(html).toMatch(/\n\.dock\{display:none;/);
    expect(html).toContain('.dock.note.away{display:flex}');
    expect(html).toContain('@media (max-width:900px){main{padding-bottom:96px}.dock{display:flex;left:50%}}');
    expect(PICK_JS).toContain("observe($('msg'))");
  });
  it('pick: something that is not a username stays in the box and in the message, escaped', async () => {
    const getSnapshot = vi.fn();
    const html = await (await get(deps({ getSnapshot }), `/pick?username=${encodeURIComponent('octo_cat"><b>')}`)).text();
    expect(html).toContain("'octo_cat&quot;&gt;&lt;b&gt;' 아이디를 찾지 못했습니다");
    expect(html).toContain('value="octo_cat&quot;&gt;&lt;b&gt;"');
    expect(html).not.toContain('<b>');
    expect(getSnapshot).not.toHaveBeenCalled();
  });
  it('pick: a pasted profile address loads that user', async () => {
    const html = await (await get(deps(), `/pick?username=${encodeURIComponent('https://github.com/sehyeon')}`)).text();
    expect(html).toContain('data-login="sehyeon"');
    expect(html).toContain('value="sehyeon"');
  });
  it('pick: the script address carries its version, and only that version is cached', async () => {
    const html = await (await get(deps(), '/pick?username=sehyeon')).text();
    expect(PICK_JS_V).toMatch(/^[0-9a-f]{10}$/);
    expect(html).toContain(`<script src="/pick.js?v=${PICK_JS_V}" defer>`);
    expect((await get(deps(), `/pick.js?v=${PICK_JS_V}`)).headers.get('cache-control')).toBe('public, max-age=86400');
    for (const old of ['/pick.js', '/pick.js?v=0000000000']) expect((await get(deps(), old)).headers.get('cache-control')).toBe('no-store');
  });
  it('pick: the README line and the preview use the visitor\'s time zone', async () => {
    const html = await (await get(deps(), '/pick?username=sehyeon')).text();
    expect(PICK_JS).toContain("p.set('tz', tz)");
    expect(html).toContain('id="tzhint"');
    expect(html).not.toMatch(/<img class="pv"[^>]* src=/);   // the script sets it once it knows the time zone
  });
  it('pick: the achievements show how far each one is, and keep the secret ones secret', async () => {
    const ko = await (await get(deps(), '/pick?username=sehyeon')).text(), en = await (await get(deps(), '/pick?username=sehyeon&lang=en')).text();
    const s = computeState(PROFILES.student.snap, PROFILES.student.today);
    for (const [html, lang] of [[ko, 'ko'], [en, 'en']] as const) {
      const sec = html.split('<section class="card ach"')[1].split('</section>')[0];
      expect(sec).toContain(fill(TEXT[lang].achCount, { done: s.achievements.length, all: ACHIEVEMENTS.length }));
      expect(html).toContain(`href="#ach-h">${TEXT[lang].achLink}</a>`);
      for (const a of ACHIEVEMENTS) {
        const shown = sec.includes(`<b>${lang === 'ko' ? a.ko : a.label}</b>`);
        expect(shown, a.id).toBe(a.category !== 'secret' || s.achievements.includes(a.id));
      }
      expect(sec).toContain('<strong>1,234</strong> / 5,000');
      for (const m of sec.matchAll(/<strong>([\d,]+)<\/strong> \/ ([\d,]+)/g)) expect(Number(m[1].replace(',', ''))).toBeLessThan(Number(m[2].replace(',', '')));
    }
    const all = await (await get(deps(), '/pick')).text();
    expect(all).not.toContain('class="card ach"');   // nothing to show before a username is in
  });
  it('pick: every fish shows its name in the page language, and the buddy its own', async () => {
    const s = computeState(PROFILES.student.snap, PROFILES.student.today);
    for (const lang of ['ko', 'en'] as const) {
      const html = await (await get(deps(), `/pick?username=sehyeon&lang=${lang}`)).text();
      const cell = (ref: string) => html.split(`data-ref="${ref}"`)[1].split('</button>')[0];
      for (const f of s.collection) {
        const name = FISH_NAME[lang].get(f.id)!;
        expect(cell(f.ref)).toContain(`<b>${name}</b>`);
        expect(cell(f.ref)).toContain(`data-label="${name}"`);            // the tank space shows this
        expect(cell(f.ref)).toContain(`aria-label="#${f.ref} ${name}`);
      }
      expect(cell('0')).toContain(`<b>${s.buddy.name}</b>`);
      expect(cell('0')).toContain(`♥ ${TEXT[lang].buddy}`);
    }
  });
  it('pick: the next holiday fish is announced 60 days ahead, counted down, and marked once it is in', async () => {
    const at = async (day: string, active: string[] = [], lang = 'ko') => {
      const start = '2026-12-01', n = dayNum(day) - dayNum(start) + 1;
      const base = synth({ id: 7, login: 'a', createdAt: start, start, today: day, total: 0, activeRate: 0 });
      const snap = { ...base, days: { start, counts: Array.from({ length: n }, (_, i) => (active.includes(ymdOf(dayNum(start) + i)) ? 1 : 0)) } };
      const html = await (await get(deps({ getSnapshot: async () => snap, now: () => Date.parse(`${day}T12:00:00Z`) }), `/pick?username=a&lang=${lang}`)).text();
      return [...html.matchAll(/<section class="fest"[^>]*data-s="(\w+)" data-from="([^"]+)"[^>]*?( hidden)?>.*?<span class="dday">([^<]+)<\/span>/g)].filter((m) => !m[3]).map((m) => `${m[1]} ${m[2]} ${m[4]}`);
    };
    expect(await at('2027-01-02')).toEqual(['before 2027-02-04 33일 뒤']);
    expect(await at('2027-01-02', [], 'en')).toEqual(['before 2027-02-04 In 33 days']);
    expect(await at('2027-02-03')).toEqual(['before 2027-02-04 내일부터']);
    expect(await at('2027-02-04')).toEqual(['on 2027-02-04 6일 남음']);
    expect(await at('2027-02-10')).toEqual(['on 2027-02-04 오늘까지']);
    expect(await at('2027-02-05', ['2027-02-05'])).toEqual(['got 2027-02-04 받음']);
    expect(await at('2027-02-11')).toEqual([]);                                         // Christmas is still far away
    expect(await at('2027-10-19')).toEqual(['before 2027-12-18 60일 뒤']);
    expect(await at('2027-12-26')).toEqual([]);                                         // no round written for 2028 yet
    const html = await (await get(deps({ now: () => Date.parse('2027-01-02T12:00:00Z') }), '/pick?username=sehyeon')).text();
    expect(html).toContain('2월 4일~10일에 한 번만 활동하면 들어옵니다.');
    expect(html.split('class="fest"')[1].split('</section>')[0]).not.toContain(FISH_NAME.ko.get('pouch-puffer')!);   // a surprise until it's in
  });
  it('pick: the README line can be the tank or the collection, and follow GitHub dark mode', async () => {
    for (const lang of ['ko', 'en'] as const) {
      const html = await (await get(deps(), `/pick?username=sehyeon&lang=${lang}`)).text();
      for (const v of ['name="what" value="aquarium" checked', 'name="what" value="collection"', 'name="dark" value="" checked', 'name="dark" value="on"']) expect(html).toContain(v);
      expect(html).toContain(`data-dark="${TEXT[lang].darkHint}"`);
      for (const k of ['mdAlt', 'mdDexAlt'] as const) expect(TEXT[lang][k]).not.toMatch(/["<>[\]]/);   // they go into alt="" and ![]
    }
    expect(PICK_JS).toContain('<source media="(prefers-color-scheme: dark)" srcset="');
    expect(PICK_JS).toContain("url(origin, what, 'night')");
    expect(PICK_JS).toContain("if (pins.length && tank) p.set('pin'");      // /collection takes only tz, theme and scale
    expect(PICK_JS).not.toMatch(/picture>\n/);                              // line breaks are written as \\n inside the script's strings
  });
  it('pick: lucky fish show their lucky colours', async () => {
    const html = await (await get(deps(), '/pick?username=sehyeon')).text();
    const owned = computeState(PROFILES.student.snap, PROFILES.student.today).collection;
    const cell = (ref: string) => html.split(`data-ref="${ref}"`)[1].split('</button>')[0];
    const lucky = owned.find((f) => f.kind === 'gacha' && f.lucky > 0)!, plain = owned.find((f) => f.kind === 'gacha' && f.lucky === 0)!;
    expect(cell(lucky.ref)).toContain(ART.find((s) => s.id === lucky.id)!.dexLucky[2]);
    expect(cell(plain.ref)).toContain(ART.find((s) => s.id === plain.id)!.icon[2]);
  });
  it('a tank with a decoration value missing is only cached for 5 minutes', async () => {
    const r = await get(deps({ getSnapshot: async () => ({ ...PROFILES.student.snap, incomplete: true }) }), '/aquarium?username=sehyeon');
    expect((await r.text()).startsWith('<svg')).toBe(true);
    expect(r.headers.get('cache-control')).toBe('public, max-age=300');
  });
  it('one person\'s GitHub data is reused for 10 minutes', async () => {
    let now = NOW;
    const ask = vi.fn(async (login: string) => ({ ...PROFILES.student.snap, incomplete: login === 'half' ? true : undefined }));
    const getSnapshot = reuseSnapshots(ask as unknown as Deps['getSnapshot'], () => now);
    const d = deps({ getSnapshot, now: () => now });
    for (const p of ['/pick?username=sehyeon', '/aquarium?username=SeHyeon&tz=Asia/Seoul', '/aquarium?username=sehyeon&pin=1', '/collection?username=sehyeon']) await get(d, p);
    expect(ask.mock.calls.length).toBe(1);
    now += 10 * 60_000;
    await get(d, '/aquarium?username=sehyeon');
    expect(ask.mock.calls.length).toBe(2);
    await get(d, '/aquarium?username=half'); await get(d, '/aquarium?username=half');
    expect(ask.mock.calls.length).toBe(4);                    // an incomplete answer is never kept
    for (let i = 0; i < 100; i++) await get(d, `/aquarium?username=u${i}`);
    await get(d, '/aquarium?username=sehyeon');
    expect(ask.mock.calls.length).toBe(105);                  // the oldest person made room for the newest
  });
  it('a failed lookup is not kept', async () => {
    let fail = true;
    const getSnapshot = reuseSnapshots(async () => { if (fail) throw new GitHubError({ kind: 'outage', reason: 'timeout' }); return PROFILES.student.snap; }, () => NOW);
    const d = deps({ getSnapshot });
    expect((await get(d, '/aquarium?username=sehyeon')).headers.get('cache-control')).toBe('public, max-age=300');
    fail = false;
    expect((await get(d, '/aquarium?username=sehyeon')).headers.get('cache-control')).toContain('stale-while-revalidate');
  });
  it('pick: link preview tags point at /social.png, in the page language', async () => {
    const ko = await (await get(deps(), '/pick?username=sehyeon')).text();
    expect(ko).toContain('<meta property="og:image" content="http://localhost/social.png">');
    expect(ko).toContain('<meta property="og:locale" content="ko_KR">');
    expect(ko).toContain('<meta name="twitter:card" content="summary_large_image">');
    expect(ko).toContain('<meta property="og:url" content="http://localhost/pick">');
    const en = await (await get(deps(), '/pick?lang=en')).text();
    expect(en).toContain('<meta property="og:title" content="GitHub Aquarium · Customize your tank">');
    expect(en).toContain('<meta property="og:url" content="http://localhost/pick?lang=en">');
    const png = await get(deps(), '/social.png');
    expect(png.headers.get('content-type')).toBe('image/png');
    const bytes = new Uint8Array(await png.arrayBuffer());
    expect([...bytes.slice(1, 4)].map((c) => String.fromCharCode(c)).join('')).toBe('PNG');
    expect(new DataView(bytes.buffer).getUint32(16)).toBe(1280);
  });
  it('/ redirects to /pick', async () => {
    const r = await get(deps(), '/');
    expect(r.status).toBe(302);
    expect(r.headers.get('location')).toMatch(/\/pick$/);
  });
});
