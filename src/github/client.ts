import { queryProfile, QUERY_MORE_REPOS, queryYears, QUERY_ELSEWHERE } from './queries';
import type { GitHubSnapshot, YearStats } from './snapshot';

export type FetchFailure =
  | { kind: 'not-found' }
  | { kind: 'outage'; reason: 'timeout' | 'http' | 'rate-limit' | 'partial' | 'auth' | 'low-budget' | 'bad-response'; status?: number };
export class GitHubError extends Error {
  constructor(public failure: FetchFailure) { super(failure.kind === 'not-found' ? 'not-found' : `outage:${failure.reason}`); }
}
export interface FetchStats { ghMs: number; ghRemaining: number | null; calls: number }
export interface ClientOptions {
  token: string;
  fetchFn?: typeof fetch;
  timeoutMs?: number;          // whole fetch budget (05: 8s)
  minRemaining?: number;       // below this, treat new users as an outage to protect the cache (05: 200)
  maxRepoPages?: number;       // 3 pages = 300 repos
}

const ENDPOINT = 'https://api.github.com/graphql';
export const LOGIN_RE = /^[A-Za-z0-9](?:[A-Za-z0-9]|-(?=[A-Za-z0-9])){0,38}$/;

/** Fields that only decorate the tank (thresholds.ts). Everything else decides which fish a user owns, so an error there
 *  still stops the picture: a tank drawn without it would be missing fish. */
const DECOR_FIELDS = new Set(['followers', 'organizations', 'repositories', 'lastYear']);
const decorOnly = (errors: any[]) => errors.every((e) => e.path?.[0] === 'user' && DECOR_FIELDS.has(e.path[1]));

/** Fetch everything for one user and shrink it into a GitHubSnapshot. Throws GitHubError. */
export async function fetchSnapshot(login: string, opt: ClientOptions, nowIso: string, stats: FetchStats = { ghMs: 0, ghRemaining: null, calls: 0 }): Promise<GitHubSnapshot> {
  const f = opt.fetchFn ?? fetch;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), opt.timeoutMs ?? 8000);
  const t0 = Date.now();
  let incomplete = false;
  const gql = async (query: string, variables: Record<string, unknown>): Promise<any> => {
    stats.calls++;
    let res: Response;
    try {
      res = await f(ENDPOINT, {
        method: 'POST', signal: ctrl.signal,
        headers: { authorization: `bearer ${opt.token}`, 'content-type': 'application/json', 'user-agent': 'github-readme-aquarium' },
        body: JSON.stringify({ query, variables }),
      });
    } catch (e) {
      throw new GitHubError({ kind: 'outage', reason: ctrl.signal.aborted ? 'timeout' : 'http' });
    }
    const rem = res.headers.get('x-ratelimit-remaining');
    if (rem !== null) stats.ghRemaining = stats.ghRemaining === null ? Number(rem) : Math.min(stats.ghRemaining, Number(rem));
    if (res.status === 401) throw new GitHubError({ kind: 'outage', reason: 'auth', status: 401 });
    if (res.status === 403 || res.status === 429) throw new GitHubError({ kind: 'outage', reason: 'rate-limit', status: res.status });
    if (!res.ok) throw new GitHubError({ kind: 'outage', reason: 'http', status: res.status });
    let body: any;
    try { body = await res.json(); } catch { throw new GitHubError({ kind: 'outage', reason: 'bad-response' }); }
    if (body.errors?.length) {
      if (body.errors.some((e: any) => e.type === 'NOT_FOUND') && !body.data?.user) throw new GitHubError({ kind: 'not-found' });
      if (body.errors.some((e: any) => e.type === 'RATE_LIMITED')) throw new GitHubError({ kind: 'outage', reason: 'rate-limit' });
      if (!body.data?.user || !decorOnly(body.errors)) throw new GitHubError({ kind: 'outage', reason: 'partial' });
      incomplete = true;
    }
    return body.data;
  };
  try {
    const a = await gql(queryProfile(nowIso), { login, after: null });
    const u = a?.user;
    if (!u) throw new GitHubError({ kind: 'not-found' });
    if (stats.ghRemaining !== null && stats.ghRemaining < (opt.minRemaining ?? 200)) throw new GitHubError({ kind: 'outage', reason: 'low-budget' });
    const years: number[] = [...u.contributionsCollection.contributionYears].sort((x: number, y: number) => x - y);
    const groups: number[][] = [];
    for (let i = 0; i < years.length; i += 5) groups.push(years.slice(i, i + 5));
    const repos = [...(u.repositories?.nodes ?? [])];
    const morePages = async () => {
      let page = u.repositories?.pageInfo, n = 1;
      while (page?.hasNextPage && n < (opt.maxRepoPages ?? 3)) {
        const d = await gql(QUERY_MORE_REPOS, { login, after: page.endCursor });
        repos.push(...(d.user.repositories?.nodes ?? [])); page = d.user.repositories?.pageInfo; n++;
      }
    };
    const q = `is:pr is:merged author:${login} -user:${login} sort:created-asc`;
    const [yearData, , elsewhere] = await Promise.all([
      Promise.all(groups.map((g) => gql(queryYears(g), { login }))),
      morePages(),
      gql(QUERY_ELSEWHERE, { q }),
    ]);
    stats.ghMs = Date.now() - t0;
    const snap = shrink(u, repos, yearData, elsewhere, nowIso);
    return incomplete ? { ...snap, incomplete } : snap;
  } finally {
    clearTimeout(timer);
    if (!stats.ghMs) stats.ghMs = Date.now() - t0;
  }
}

/** Raw GraphQL answers -> GitHubSnapshot. Exported for fixtures and tests. */
export function shrink(u: any, repos: any[], yearData: any[], elsewhere: any, nowIso: string): GitHubSnapshot {
  const me = String(u.login).toLowerCase();
  const dayMap = new Map<string, number>();
  const years: Record<number, YearStats> = {};
  for (const d of yearData) {
    for (const [key, c] of Object.entries<any>(d.user)) {
      const y = Number(key.slice(1));
      for (const w of c.contributionCalendar.weeks) for (const day of w.contributionDays) dayMap.set(day.date, day.contributionCount);
      const other = new Set<string>();
      for (const r of [...c.commitContributionsByRepository, ...c.pullRequestContributionsByRepository]) {
        if (String(r.repository.owner.login).toLowerCase() !== me) other.add(String(r.repository.nameWithOwner).toLowerCase());
      }
      years[y] = {
        total: c.contributionCalendar.totalContributions, issues: c.totalIssueContributions, prs: c.totalPullRequestContributions,
        reviews: c.totalPullRequestReviewContributions, repos: c.totalRepositoryContributions,
        reviewDates: c.pullRequestReviewContributions.nodes.map((n: any) => n.occurredAt),
        otherRepos: [...other].sort(),
      };
    }
  }
  const dates = [...dayMap.keys()].sort();
  const counts: number[] = [];
  let start = dates[0] ?? nowIso.slice(0, 10);
  if (dates.length) {
    const first = new Date(start + 'T00:00:00Z').getTime(), last = new Date(dates[dates.length - 1] + 'T00:00:00Z').getTime();
    for (let t = first; t <= last; t += 86_400_000) counts.push(dayMap.get(new Date(t).toISOString().slice(0, 10)) ?? 0);
  }
  const lang = new Map<string, { color: string | null; size: number }>();
  let stars = 0;
  for (const r of repos) {
    if (!r) continue;
    stars += r.stargazerCount;
    for (const e of r.languages?.edges ?? []) {
      const cur = lang.get(e.node.name) ?? { color: e.node.color, size: 0 };
      cur.size += e.size; lang.set(e.node.name, cur);
    }
  }
  const top = [...lang.entries()].sort((a, b) => b[1].size - a[1].size || a[0].localeCompare(b[0])).slice(0, 4);
  const topSum = top.reduce((s, [, v]) => s + v.size, 0) || 1;
  const prs = elsewhere?.search;
  const merged = (prs?.nodes ?? []).map((n: any) => n.mergedAt).filter(Boolean).sort();
  return {
    id: u.databaseId, login: u.login, createdAt: u.createdAt,
    days: { start, counts }, years,
    stars, publicRepos: u.repositories?.totalCount ?? 0, followers: u.followers?.totalCount ?? 0, orgs: u.organizations?.totalCount ?? 0,
    mergedPrs: u.pullRequests.totalCount, firstMergedPrAt: u.pullRequests.nodes[0]?.mergedAt ?? null,
    issuesOpened: u.issues.totalCount, issue20At: u.issues.nodes[19]?.createdAt ?? null,
    repo10At: u.firstRepos.nodes[9]?.createdAt ?? null,
    mergedPrsElsewhere: prs ? prs.issueCount : null,
    prElsewhere10At: merged.length >= 10 ? merged[9] : null,
    languages: top.map(([name, v]) => ({ name, color: v.color, share: v.size / topSum })),
    reviewsLastYear: u.lastYear?.totalPullRequestReviewContributions ?? 0,
    fetchedAt: nowIso,
  };
}
