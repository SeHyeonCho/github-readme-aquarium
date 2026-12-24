// The small, timezone-free record we keep per user (02). Everything the engine needs, nothing else.
export interface YearStats {
  total: number; issues: number; prs: number; reviews: number; repos: number;
  reviewDates: string[];   // that year's first 20 review dates (ISO)
  otherRepos: string[];    // lower-case owner/name of others' repos with commits or PRs that year
}
export interface GitHubSnapshot {
  id: number;
  login: string;
  createdAt: string;
  days: { start: string; counts: number[] };
  years: Record<number, YearStats>;
  stars: number; publicRepos: number; followers: number; orgs: number;
  mergedPrs: number; firstMergedPrAt: string | null;
  issuesOpened: number; issue20At: string | null; repo10At: string | null;
  mergedPrsElsewhere: number | null; prElsewhere10At: string | null;
  languages: { name: string; color: string | null; share: number }[];
  reviewsLastYear: number;     // reviews in the 365 days up to fetchedAt (decoration only)
  incomplete?: boolean;        // GitHub left out a value that only decorates the tank
  fetchedAt: string;
}
