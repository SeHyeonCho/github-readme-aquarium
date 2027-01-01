// Values that only change how the tank LOOKS. Safe to tune after launch: collections stay the same.
export const TIERS = [200, 1000, 3000] as const;          // total contributions -> tier 1..4
export const TIER_NAMES = ['small bowl', 'tank', 'big aquarium', 'sea'] as const;
export const WATER = { clear: 20, normal: 5 } as const;   // active days in the last 30
export const BUBBLES = (total: number) => (total === 0 ? 1 : total < 10 ? 3 : total < 30 ? 6 : 10);   // contributions in the last 7 days
export const RAYS = (days: number) => (days === 0 ? 0 : days <= 2 ? 1 : days <= 4 ? 2 : days <= 6 ? 3 : 4);   // active days in the last 7
export const GLINTS = (streak: number) => (streak === 0 ? 0 : streak < 7 ? 6 : streak < 30 ? 12 : streak < 100 ? 20 : 26);
export const GLINT_GOLD_AT = 100;
export const DECOR_SLOTS = { 1: 2, 2: 3, 3: 4, 4: 5 } as const;
export type DecorRecord = 'stars' | 'years' | 'repos' | 'followers' | 'prs' | 'reviews' | 'orgs' | 'issues';
// order matters: on a tie the earlier record wins (decor.py ALL order)
export const DECOR_RECORDS: { key: DecorRecord; steps: [number, number, number, number] }[] = [
  { key: 'stars', steps: [1, 10, 100, 1000] },
  { key: 'years', steps: [1, 3, 5, 10] },
  { key: 'repos', steps: [5, 15, 30, 60] },
  { key: 'followers', steps: [10, 50, 200, 1000] },
  { key: 'prs', steps: [10, 50, 200, 500] },
  { key: 'reviews', steps: [1, 10, 50, 200] },
  { key: 'orgs', steps: [1, 2, 4, 8] },
  { key: 'issues', steps: [5, 25, 100, 300] },
];
// slots per tier: [max fish cells, rare half]
export const FISH_SLOTS = { 1: [8, 4], 2: [10, 5], 3: [12, 6], 4: [14, 7] } as const;
// language -> plant shape (decor.py LANGS). Colour comes from GitHub; shape falls back by hash of the name.
export const LANG_KIND: Record<string, 'sword' | 'grass' | 'kelp' | 'round'> = {
  Java: 'sword', Python: 'grass', TypeScript: 'kelp', Kotlin: 'round', Go: 'round', Rust: 'sword',
  C: 'grass', JavaScript: 'kelp', Shell: 'grass', 'C++': 'sword',
};
