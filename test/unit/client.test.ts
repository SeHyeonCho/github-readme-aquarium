import { describe, it, expect } from 'vitest';
import { fetchSnapshot, GitHubError } from '../../src/github/client';

const lang = (name: string, color: string, size: number) => ({ size, node: { name, color } });
const user = {
  databaseId: 4242, login: 'sehyeon', createdAt: '2023-03-01T00:00:00Z',
  followers: { totalCount: 12 }, organizations: { totalCount: 1 },
  issues: { totalCount: 3, nodes: [{ createdAt: '2024-01-02T00:00:00Z' }] },
  pullRequests: { totalCount: 1, nodes: [{ mergedAt: '2024-02-03T00:00:00Z' }] },
  firstRepos: { nodes: [{ createdAt: '2023-03-02T00:00:00Z' }] },
  repositories: { totalCount: 3, pageInfo: { hasNextPage: true, endCursor: 'c1' }, nodes: [
    { stargazerCount: 5, languages: { edges: [lang('Java', '#b07219', 900), lang('Kotlin', '#A97BFF', 100)] } },
    { stargazerCount: 1, languages: { edges: [lang('Python', '#3572A5', 500)] } },
  ] },
  contributionsCollection: { contributionYears: [2026, 2025, 2024, 2023] },
  lastYear: { totalPullRequestReviewContributions: 7 },
};
function year(y: number) {
  const days = [] as any[];
  for (let d = Date.UTC(y, 0, 1); d <= Date.UTC(y, 11, 31); d += 86400000) {
    const iso = new Date(d).toISOString().slice(0, 10);
    days.push({ date: iso, contributionCount: iso.endsWith('-01') ? 3 : 0 });
  }
  return {
    contributionCalendar: { totalContributions: 36, weeks: [{ contributionDays: days }] },
    totalIssueContributions: 1, totalPullRequestContributions: 2, totalPullRequestReviewContributions: 0, totalRepositoryContributions: 1,
    pullRequestReviewContributions: { nodes: [] },
    commitContributionsByRepository: [{ repository: { nameWithOwner: 'sehyeon/a', owner: { login: 'sehyeon' } } }, { repository: { nameWithOwner: 'other/b', owner: { login: 'other' } } }],
    pullRequestContributionsByRepository: [],
  };
}
function fakeFetch(over: (q: string) => Response | null = () => null) {
  const seen: string[] = [];
  const fn = async (_url: any, init: any) => {
    const { query, variables } = JSON.parse(init.body);
    seen.push(query.split('(')[0]);
    expect(init.headers.authorization).toBe('bearer T');
    const o = over(query); if (o) return o;
    const ok = (data: any) => new Response(JSON.stringify({ data }), { headers: { 'x-ratelimit-remaining': '4000' } });
    if (query.startsWith('query Profile')) return ok({ user });
    if (query.startsWith('query MoreRepos')) { expect(variables.after).toBe('c1'); return ok({ user: { repositories: { pageInfo: { hasNextPage: false, endCursor: null }, nodes: [{ stargazerCount: 2, languages: { edges: [lang('Java', '#b07219', 300)] } }] } } }); }
    if (query.startsWith('query Years')) { const ys = [...query.matchAll(/y(\d{4}):/g)].map((m) => Number(m[1])); return ok({ user: Object.fromEntries(ys.map((y) => [`y${y}`, year(y)])) }); }
    if (query.startsWith('query Elsewhere')) return ok({ search: { issueCount: 1, nodes: [{ mergedAt: '2025-05-05T00:00:00Z' }] } });
    throw new Error('unexpected query');
  };
  return { fn: fn as unknown as typeof fetch, seen };
}

describe('github client', () => {
  it('turns GitHub answers into a small snapshot', async () => {
    const { fn, seen } = fakeFetch();
    const stats = { ghMs: 0, ghRemaining: null, calls: 0 };
    const s = await fetchSnapshot('sehyeon', { token: 'T', fetchFn: fn }, '2026-12-17T03:00:00Z', stats);
    expect(seen.sort()).toEqual(['query Elsewhere', 'query MoreRepos', 'query Profile', 'query Years']);
    expect(stats.ghRemaining).toBe(4000);
    expect(s.id).toBe(4242);
    expect(s.stars).toBe(8);
    expect(s.languages.map((l) => l.name)).toEqual(['Java', 'Python', 'Kotlin']);
    expect(s.languages.reduce((n, l) => n + l.share, 0)).toBeCloseTo(1);
    expect(s.days.start).toBe('2023-01-01');
    expect(s.days.counts.filter((c) => c > 0).length).toBe(48);
    expect(JSON.stringify(s)).not.toContain('bearer');
  });
  it('asks for reviews in the 365 days up to now', async () => {
    let asked = '';
    const { fn } = fakeFetch((q) => { if (q.startsWith('query Profile')) asked = q; return null; });
    const s = await fetchSnapshot('sehyeon', { token: 'T', fetchFn: fn }, '2027-01-01T00:30:00.000Z');
    expect(asked).toContain('lastYear: contributionsCollection(from: "2026-01-01T00:30:01Z", to: "2027-01-01T00:30:00Z")');
    expect(s.reviewsLastYear).toBe(7);
  });
  it('an error in a value that only decorates the tank leaves that value out', async () => {
    const broken = { ...user, followers: null, lastYear: null, repositories: { ...user.repositories, nodes: [user.repositories.nodes[0], null] } };
    const errors = [{ type: 'RESOURCE_LIMITS_EXCEEDED', path: ['user', 'followers'] }, { path: ['user', 'repositories', 'nodes', 1] }, { path: ['user', 'lastYear'] }];
    const { fn } = fakeFetch((q) => q.startsWith('query Profile') ? new Response(JSON.stringify({ data: { user: broken }, errors })) : null);
    const s = await fetchSnapshot('sehyeon', { token: 'T', fetchFn: fn }, '2026-12-17T03:00:00Z');
    expect(s.incomplete).toBe(true);
    expect([s.followers, s.reviewsLastYear, s.stars, s.publicRepos]).toEqual([0, 0, 7, 3]);
    expect(s.days.counts.filter((c) => c > 0).length).toBe(48);
  });
  it('an error in a value that decides which fish you own still stops the picture', async () => {
    const cases: [string, unknown][] = [
      ['query Profile', { data: { user: { ...user, issues: null } }, errors: [{ path: ['user', 'issues'] }] }],
      ['query Years', { data: { user: {} }, errors: [{ path: ['user', 'y2026', 'contributionCalendar'] }] }],
      ['query Elsewhere', { data: { search: null }, errors: [{ path: ['search'] }] }],
      ['query Profile', { data: { user }, errors: [{ message: 'no path' }] }],
    ];
    for (const [start, body] of cases) {
      const { fn } = fakeFetch((q) => q.startsWith(start) ? new Response(JSON.stringify(body)) : null);
      await expect(fetchSnapshot('sehyeon', { token: 'T', fetchFn: fn }, '2026-12-17T00:00:00Z')).rejects.toMatchObject({ failure: { reason: 'partial' } });
    }
  });
  it('maps failures', async () => {
    const cases: [Response, string][] = [
      [new Response('', { status: 401 }), 'auth'],
      [new Response('', { status: 403 }), 'rate-limit'],
      [new Response('', { status: 502 }), 'http'],
      [new Response('not json'), 'bad-response'],
      [new Response(JSON.stringify({ errors: [{ type: 'RATE_LIMITED' }] })), 'rate-limit'],
    ];
    for (const [res, reason] of cases) {
      const { fn } = fakeFetch(() => res.clone());
      await expect(fetchSnapshot('sehyeon', { token: 'T', fetchFn: fn }, '2026-12-17T00:00:00Z')).rejects.toMatchObject({ failure: { kind: 'outage', reason } });
    }
    const nf = fakeFetch((q) => q.startsWith('query Profile') ? new Response(JSON.stringify({ data: { user: null }, errors: [{ type: 'NOT_FOUND' }] })) : null);
    await expect(fetchSnapshot('ghost', { token: 'T', fetchFn: nf.fn }, '2026-12-17T00:00:00Z')).rejects.toBeInstanceOf(GitHubError);
    const low = fakeFetch((q) => q.startsWith('query Profile') ? new Response(JSON.stringify({ data: { user } }), { headers: { 'x-ratelimit-remaining': '50' } }) : null);
    await expect(fetchSnapshot('sehyeon', { token: 'T', fetchFn: low.fn }, '2026-12-17T00:00:00Z')).rejects.toMatchObject({ failure: { reason: 'low-budget' } });
  });
  it('times out', async () => {
    const slow = ((_u: any, init: any) => new Promise((_, rej) => init.signal.addEventListener('abort', () => rej(new Error('abort'))))) as unknown as typeof fetch;
    await expect(fetchSnapshot('sehyeon', { token: 'T', fetchFn: slow, timeoutMs: 20 }, '2026-12-17T00:00:00Z')).rejects.toMatchObject({ failure: { reason: 'timeout' } });
  });
});
