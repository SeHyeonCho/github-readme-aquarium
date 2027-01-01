// 26 achievements. ids are stable English names: lucky uses SHA-256(id + ':a:' + achId), so never rename an id.
export type AchCategory = 'streak' | 'days' | 'volume' | 'github' | 'secret' | 'legend';
export interface Achievement { id: string; category: AchCategory; fish: string; repeatable?: boolean; label: string; ko: string }
export const ACHIEVEMENTS: Achievement[] = [
  { id: 'streak-7', category: 'streak', fish: 'little-shrimp', repeatable: true, label: '7-day streak', ko: '7일 연속 활동' },
  { id: 'streak-30', category: 'streak', fish: 'lanternfish', repeatable: true, label: '30-day streak', ko: '30일 연속 활동' },
  { id: 'streak-50', category: 'streak', fish: 'salmon', repeatable: true, label: '50-day streak', ko: '50일 연속 활동' },
  { id: 'active-100', category: 'days', fish: 'nautilus', label: '100 active days', ko: '활동한 날 100일' },
  { id: 'active-365', category: 'days', fish: 'turtle', label: '365 active days', ko: '활동한 날 365일' },
  { id: 'weekend-52', category: 'days', fish: 'discus', label: '52 weekend days', ko: '주말에 활동한 날 52일' },
  { id: 'weekly-12', category: 'days', fish: 'cleaner-wrasse', label: '12 weeks in a row', ko: '12주 연속 매주 활동' },
  { id: 'day-30', category: 'volume', fish: 'little-shark', label: '30 in one day', ko: '하루 활동 30번' },
  { id: 'week-100', category: 'volume', fish: 'flying-fish', label: '100 in one week', ko: '한 주 활동 100번' },
  { id: 'year-500', category: 'volume', fish: 'golden-carp', label: '500 in one year', ko: '한 해 활동 500번' },
  { id: 'total-1000', category: 'volume', fish: 'sturgeon', label: '1,000 total', ko: '누적 활동 1,000번' },
  { id: 'first-merged-pr', category: 'github', fish: 'goby-buddy', label: 'First merged PR', ko: '첫 PR 머지' },
  { id: 'repos-10', category: 'github', fish: 'sky-betta', label: '10 new repositories', ko: '새 저장소 10개 만들기' },
  { id: 'issues-20', category: 'github', fish: 'pink-jellyfish', label: '20 issues', ko: '이슈 20개 열기' },
  { id: 'reviews-20', category: 'github', fish: 'golden-angel', label: '20 reviews', ko: '코드 리뷰 20번' },
  { id: 'pr-elsewhere-10', category: 'github', fish: 'baby-manta', label: '10 PRs merged elsewhere', ko: '다른 사람 저장소에 PR 10개 머지' },
  { id: 'other-repos-5', category: 'github', fish: 'hermit-crab', label: 'Contributed to 5 other repos', ko: '다른 사람 저장소 5곳에 기여' },
  { id: 'comeback-60', category: 'secret', fish: 'anglerfish', label: 'Back after 60 days', ko: '60일 쉬고 다시 활동' },
  { id: 'new-year', category: 'secret', fish: 'red-sea-bream', label: 'January 1st', ko: '1월 1일에 활동' },
  { id: 'anniversary', category: 'secret', fish: 'ribbon-eel', label: 'Signup anniversary', ko: '가입 기념일에 활동' },
  // replaces "30 dawn contributions" (not in the contribution calendar, 07); 가안
  { id: 'friday-13', category: 'secret', fish: 'firefly-squid', label: 'Friday the 13th', ko: '13일의 금요일에 활동' },
  { id: 'streak-100', category: 'legend', fish: 'humpback-whale', repeatable: true, label: '100-day streak', ko: '100일 연속 활동' },
  { id: 'year-1000', category: 'legend', fish: 'great-white', label: '1,000 in one year', ko: '한 해 활동 1,000번' },
  { id: 'total-5000', category: 'legend', fish: 'whale-shark', label: '5,000 total', ko: '누적 활동 5,000번' },
  { id: 'full-year', category: 'legend', fish: 'orca', label: 'Every day of a year', ko: '한 해 365일 모두 활동' },
  { id: 'active-1000', category: 'legend', fish: 'oarfish', label: '1,000 active days', ko: '활동한 날 1,000일' },
];
/** What /pick counts for each achievement that isn't secret, and the line it shows under the count. */
export type CountUnit = 'day' | 'week' | 'time' | 'item' | 'place';
export type CountNote = 'streak' | 'weeks' | 'dayBest' | 'weekBest' | 'year' | 'full';
export const COUNTING: Record<string, { unit: CountUnit; note?: CountNote }> = {
  'streak-7': { unit: 'day', note: 'streak' }, 'streak-30': { unit: 'day', note: 'streak' }, 'streak-50': { unit: 'day', note: 'streak' }, 'streak-100': { unit: 'day', note: 'streak' },
  'active-100': { unit: 'day' }, 'active-365': { unit: 'day' }, 'active-1000': { unit: 'day' }, 'weekend-52': { unit: 'day' }, 'weekly-12': { unit: 'week', note: 'weeks' },
  'day-30': { unit: 'time', note: 'dayBest' }, 'week-100': { unit: 'time', note: 'weekBest' }, 'year-500': { unit: 'time', note: 'year' }, 'year-1000': { unit: 'time', note: 'year' },
  'total-1000': { unit: 'time' }, 'total-5000': { unit: 'time' }, 'full-year': { unit: 'day', note: 'full' },
  'first-merged-pr': { unit: 'item' }, 'repos-10': { unit: 'item' }, 'issues-20': { unit: 'item' }, 'reviews-20': { unit: 'time' }, 'pr-elsewhere-10': { unit: 'item' }, 'other-repos-5': { unit: 'place' },
};
export const SECRET_FISH = new Set(ACHIEVEMENTS.filter((a) => a.category === 'secret').map((a) => a.fish));
