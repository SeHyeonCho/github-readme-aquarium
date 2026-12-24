// GraphQL text (02). Query A once per user, query B per 5 years in parallel, plus one search.
/** lastYear is the 365 days up to now (GitHub allows at most one year per collection), so the review decoration doesn't start over on January 1. */
export function queryProfile(nowIso: string): string {
  const sec = (ms: number) => `${new Date(ms).toISOString().slice(0, 19)}Z`;
  const now = Date.parse(nowIso);
  return `query Profile($login: String!, $after: String) {
  user(login: $login) {
    databaseId login createdAt
    followers { totalCount }
    organizations(first: 1) { totalCount }
    issues(first: 20, orderBy: {field: CREATED_AT, direction: ASC}) { totalCount nodes { createdAt } }
    pullRequests(states: MERGED, first: 1, orderBy: {field: CREATED_AT, direction: ASC}) { totalCount nodes { mergedAt } }
    firstRepos: repositories(first: 10, ownerAffiliations: OWNER, isFork: false, privacy: PUBLIC, orderBy: {field: CREATED_AT, direction: ASC}) { nodes { createdAt } }
    repositories(first: 100, after: $after, ownerAffiliations: OWNER, isFork: false, privacy: PUBLIC, orderBy: {field: STARGAZERS, direction: DESC}) {
      totalCount pageInfo { hasNextPage endCursor }
      nodes { stargazerCount languages(first: 5, orderBy: {field: SIZE, direction: DESC}) { edges { size node { name color } } } }
    }
    contributionsCollection { contributionYears }
    lastYear: contributionsCollection(from: "${sec(now - 365 * 86_400_000 + 1000)}", to: "${sec(now)}") { totalPullRequestReviewContributions }
  }
}`;
}

export const QUERY_MORE_REPOS = `query MoreRepos($login: String!, $after: String) {
  user(login: $login) {
    repositories(first: 100, after: $after, ownerAffiliations: OWNER, isFork: false, privacy: PUBLIC, orderBy: {field: STARGAZERS, direction: DESC}) {
      pageInfo { hasNextPage endCursor }
      nodes { stargazerCount languages(first: 5, orderBy: {field: SIZE, direction: DESC}) { edges { size node { name color } } } }
    }
  }
}`;

const YEAR_FRAGMENT = `fragment Year on ContributionsCollection {
  contributionCalendar { totalContributions weeks { contributionDays { date contributionCount } } }
  totalIssueContributions totalPullRequestContributions totalPullRequestReviewContributions totalRepositoryContributions
  pullRequestReviewContributions(first: 20, orderBy: {direction: ASC}) { nodes { occurredAt } }
  commitContributionsByRepository(maxRepositories: 100) { repository { nameWithOwner owner { login } } }
  pullRequestContributionsByRepository(maxRepositories: 100) { repository { nameWithOwner owner { login } } }
}`;

export function queryYears(years: number[]): string {
  const fields = years
    .map((y) => `y${y}: contributionsCollection(from: "${y}-01-01T00:00:00Z", to: "${y}-12-31T23:59:59Z") { ...Year }`)
    .join('\n    ');
  return `query Years($login: String!) {\n  user(login: $login) {\n    ${fields}\n  }\n}\n${YEAR_FRAGMENT}`;
}

export const QUERY_ELSEWHERE = `query Elsewhere($q: String!) {
  search(query: $q, type: ISSUE, first: 10) { issueCount nodes { ... on PullRequest { mergedAt } } }
}`;
