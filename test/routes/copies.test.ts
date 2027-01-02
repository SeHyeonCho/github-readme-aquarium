import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { createApp } from '../../src/app';
import { GitHubError, type FetchFailure } from '../../src/github/client';
import { keepCopies, PICTURE_WAIT_MS, type Deps } from '../../src/routes/common';
import type { GitHubSnapshot } from '../../src/github/snapshot';
import { PROFILES } from '../fixtures/snapshots';

const MIN = 60_000, HOUR = 60 * MIN, DAY = 24 * HOUR;
const NOW = Date.parse('2026-12-17T03:00:00Z');   // the day the student fixture was fetched
const student = PROFILES.student.snap;
const outage = (reason: Extract<FetchFailure, { kind: 'outage' }>['reason']) => new GitHubError({ kind: 'outage', reason });

/** Just enough of a KV namespace, with the options of every write. */
function fakeKv() {
  const data = new Map<string, { value: string; metadata: unknown }>(), puts: { key: string; ttl?: number }[] = [];
  const kv = {
    get: async (key: string) => { const e = data.get(key); return e ? JSON.parse(e.value) : null; },
    getWithMetadata: async (key: string) => { const e = data.get(key); return { value: e ? new Response(e.value).body : null, metadata: e?.metadata ?? null }; },
    put: async (key: string, value: string, o: { expirationTtl?: number; metadata?: unknown }) => { puts.push({ key, ttl: o.expirationTtl }); data.set(key, { value, metadata: o.metadata }); },
  };
  return { kv: kv as unknown as KVNamespace, data, puts };
}
/** A server whose clock and GitHub the test controls. */
function world() {
  const store = fakeKv(), jobs: Promise<unknown>[] = [];
  const w = { now: NOW, github: async (_login: string): Promise<GitHubSnapshot> => student, env: { GITHUB_TOKEN: 'test-token', SNAPSHOTS: store.kv as KVNamespace | undefined }, ...store };
  const deps: Deps = { getSnapshot: keepCopies((login) => w.github(login), () => w.now), now: () => w.now };
  const ctx = { waitUntil: (p: Promise<unknown>) => { jobs.push(p); }, passThroughOnException: () => {}, props: {} } as unknown as ExecutionContext;
  const settle = async () => { while (jobs.length) await jobs.shift(); };
  const ask = (path: string) => createApp(deps).request(path, {}, w.env, ctx);
  return Object.assign(w, { ask, settle, get: async (path: string) => { const r = await ask(path); await settle(); return r; } });
}
const TANK = '/aquarium?username=sehyeon&theme=day&tz=Asia/Seoul';
const lastLog = () => JSON.parse(String((console.log as any).mock.calls.at(-1)[0]));

beforeEach(() => { vi.spyOn(console, 'log').mockImplementation(() => {}); });
afterEach(() => { vi.useRealTimers(); });

describe('when GitHub is away', () => {
  for (const [reason, result] of [['timeout', 'outage'], ['http', 'outage'], ['partial', 'outage'], ['rate-limit', 'rate_limited'], ['low-budget', 'rate_limited'], ['auth', 'token_invalid']] as const) {
    it(`${reason}: the last tank stays up, and the log still says ${result}`, async () => {
      const w = world();
      const before = await (await w.get(TANK)).text();
      w.github = async () => { throw outage(reason); };
      const r = await w.get(TANK);
      expect(r.status).toBe(200);
      expect(await r.text()).toBe(before);
      expect(r.headers.get('cache-control')).toBe('public, max-age=300, stale-while-revalidate=3600');
      expect(lastLog()).toMatchObject({ route: 'aquarium', login: 'sehyeon', result, reason, copy: student.fetchedAt });
    });
  }
  it('one copy draws every picture of that person, whatever the address asks for', async () => {
    const w = world();
    const paths = ['/collection?username=sehyeon&theme=night', '/aquarium?username=SeHyeon&scale=4&pin=1,2', '/pick?username=sehyeon'];
    const before: string[] = [];
    for (const p of paths) before.push(await (await w.get(p)).text());
    expect(w.puts).toHaveLength(1);
    w.github = async () => { throw outage('http'); };
    for (const [i, p] of paths.entries()) expect(await (await w.get(p)).text(), p).toBe(before[i]);
    expect((await w.get('/pick?username=sehyeon')).headers.get('cache-control')).toBe('public, max-age=300');
  });
  it('the tank stays as it was for as long as the outage lasts: clean water, same THIS YEAR', async () => {
    const w = world();
    const before = await (await w.get(TANK)).text();
    w.github = async () => { throw outage('auth'); };
    w.now += 10 * DAY;
    expect(await (await w.get(TANK)).text()).toBe(before);
    w.now += 10 * DAY;                                                   // into the next year
    expect(await (await w.get(TANK)).text()).toBe(before);
  });
  it('somebody new still gets the notice, for 5 minutes', async () => {
    const w = world();
    await w.get(TANK);
    w.github = async () => { throw outage('timeout'); };
    for (const p of ['/aquarium?username=newcomer', '/collection?username=newcomer']) {
      const r = await w.get(p);
      expect(r.status).toBe(200);
      expect(r.headers.get('cache-control')).toBe('public, max-age=300');
      expect(lastLog()).toMatchObject({ result: 'outage', reason: 'timeout' });
      expect(lastLog().copy).toBeUndefined();
    }
  });
  it('a user GitHub does not know is not drawn from a copy', async () => {
    const w = world();
    await w.get(TANK);
    w.github = async () => { throw new GitHubError({ kind: 'not-found' }); };
    const r = await w.get(TANK);
    expect(r.headers.get('cache-control')).toBe('public, max-age=3600, stale-while-revalidate=3600');
    expect(lastLog()).toMatchObject({ result: 'not_found' });
  });
  it('GitHub coming back replaces the copy on the next try', async () => {
    const w = world();
    await w.get(TANK);
    w.github = async () => { throw outage('http'); };
    await w.get(TANK);
    w.github = async () => student;
    const r = await w.get(TANK);
    expect(r.headers.get('cache-control')).toBe('public, max-age=21600, stale-while-revalidate=3600');
    expect(lastLog().result).toBe('ok'); expect(lastLog().copy).toBeUndefined();
  });
  it('without the KV binding, or when KV fails too, it is the notice as before', async () => {
    const w = world();
    await w.get(TANK);
    w.github = async () => { throw outage('http'); };
    w.env.SNAPSHOTS = undefined;
    expect((await w.get(TANK)).headers.get('cache-control')).toBe('public, max-age=300');
    w.env.SNAPSHOTS = { get: async () => { throw new Error('KV GET failed: 500'); } } as unknown as KVNamespace;
    const r = await w.get(TANK);
    expect([r.status, r.headers.get('cache-control')]).toEqual([200, 'public, max-age=300']);
  });
});

describe('when GitHub is slow', () => {
  const slow = (ms: number, then: () => GitHubSnapshot) => () => new Promise<GitHubSnapshot>((ok, no) => { setTimeout(() => { try { ok(then()); } catch (e) { no(e); } }, ms); });
  it('a picture is drawn from the copy before the image proxy gives up, and GitHub\'s answer is kept for next time', async () => {
    vi.useFakeTimers({ now: NOW });
    const w = world();
    const before = await (await w.get(TANK)).text();
    w.now += 2 * HOUR;
    const more = { ...student, days: { ...student.days, counts: [...student.days.counts.slice(0, -1), 50] } };
    w.github = slow(6000, () => more);
    let r: Response | undefined;
    void Promise.resolve(w.ask(TANK)).then((x) => { r = x; });
    await vi.advanceTimersByTimeAsync(PICTURE_WAIT_MS - 1);
    expect(r).toBeUndefined();
    await vi.advanceTimersByTimeAsync(1);
    expect(await r!.text()).toBe(before);
    expect(lastLog()).toMatchObject({ result: 'slow', copy: student.fetchedAt });
    expect(w.puts).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(4000); await w.settle();
    expect(w.puts).toHaveLength(2);
    expect(JSON.parse(w.data.get('v1:sehyeon')!.value).days.counts.at(-1)).toBe(50);
  });
  it('without a copy a picture waits for GitHub, and /pick always does', async () => {
    vi.useFakeTimers({ now: NOW });
    const w = world();
    w.github = slow(6000, () => student);
    for (const p of [TANK, '/pick?username=sehyeon']) {                  // the second one has a copy by now
      let r: Response | undefined;
      void Promise.resolve(w.ask(p)).then((x) => { r = x; });
      await vi.advanceTimersByTimeAsync(5999);
      expect(r, p).toBeUndefined();
      await vi.advanceTimersByTimeAsync(1); await w.settle();
      expect(r!.status).toBe(200);
      expect(lastLog().result).toBe('ok');
    }
  });
  it('a slow failure after the copy was drawn does no harm', async () => {
    vi.useFakeTimers({ now: NOW });
    const w = world();
    await w.get(TANK);
    w.github = slow(8000, () => { throw outage('timeout'); });
    const r = w.ask(TANK);
    await vi.advanceTimersByTimeAsync(PICTURE_WAIT_MS);
    expect((await r).status).toBe(200);
    await vi.advanceTimersByTimeAsync(8000); await w.settle();
    expect(w.puts).toHaveLength(1);
  });
});

describe('how often a copy is written', () => {
  const withTotal = (add: number): GitHubSnapshot => ({ ...student, days: { ...student.days, counts: [student.days.counts[0] + add, ...student.days.counts.slice(1)] } });
  it('an hour after the last one if the total moved, otherwise once a week', async () => {
    const w = world();
    const at = async (ms: number, snap: GitHubSnapshot) => { w.now = NOW + ms; w.github = async () => snap; await w.get(TANK); return w.puts.length; };
    expect(await at(0, student)).toBe(1);
    expect(await at(HOUR - 1, withTotal(1))).toBe(1);
    expect(await at(HOUR, withTotal(1))).toBe(2);
    expect(await at(3 * DAY, withTotal(1))).toBe(2);
    expect(await at(HOUR + 7 * DAY, withTotal(1))).toBe(3);
    expect(w.puts.every((p) => p.key === 'v1:sehyeon' && p.ttl === 30 * 24 * 3600)).toBe(true);
  });
  it('an answer with a decoration missing fills an empty place but never replaces a whole copy', async () => {
    const w = world();
    w.github = async () => ({ ...student, stars: 0, incomplete: true });
    await w.get(TANK);
    expect(w.puts).toHaveLength(1);
    w.now += HOUR; w.github = async () => student;
    await w.get(TANK);
    expect(w.puts).toHaveLength(2);
    w.now += 8 * DAY; w.github = async () => ({ ...withTotal(5), stars: 0, incomplete: true });
    await w.get(TANK);
    expect(w.puts).toHaveLength(2);
    expect(JSON.parse(w.data.get('v1:sehyeon')!.value)).toEqual(student);
  });
  it('the picture does not wait for the write, and a failed write is only logged', async () => {
    const w = world();
    w.env.SNAPSHOTS = { getWithMetadata: () => new Promise(() => {}) } as unknown as KVNamespace;
    expect((await w.ask(TANK)).headers.get('cache-control')).toContain('max-age=21600');
    w.env.SNAPSHOTS = { getWithMetadata: async () => ({ value: null, metadata: null }), put: async () => { throw new Error('KV PUT failed: 429 Too Many Requests'); } } as unknown as KVNamespace;
    expect((await w.ask(TANK)).headers.get('cache-control')).toContain('max-age=21600');
    await new Promise((ok) => setTimeout(ok));
    const lines = (console.log as any).mock.calls.map((c: any[]) => JSON.parse(String(c[0])));
    expect(lines.filter((l: any) => l.route === 'copy')).toEqual([expect.objectContaining({ login: 'sehyeon', result: 'not_saved', reason: expect.stringContaining('429') })]);
  });
  it('a copy holds what GitHub shows publicly: no token, nothing about the visitor', async () => {
    const w = world();
    await w.get(TANK);
    const saved = JSON.parse(w.data.get('v1:sehyeon')!.value);
    expect(Object.keys(saved).sort()).toEqual(Object.keys(student).sort());
    expect(w.data.get('v1:sehyeon')!.value).not.toContain('test-token');
  });
});
