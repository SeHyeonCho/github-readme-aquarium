// Values that decide RESULTS (who owns which fish). Changing any of these changes people's collections,
// so bump RULES_VERSION and update the golden snapshots on purpose (03, 06). Appearance values live in thresholds.ts.
export const RULES_VERSION = '2';   // 2: lucky levels go up by chance, with 4/12/25 as ceilings (12-18)

export const RULES = {
  contributionsPerTicket: 5,
  twoStarChance: 0.25,
  twoStarChanceOnStreak: 0.30, // when that day's streak is >= streakBoostAt
  streakBoostAt: 7,
  pity: 10,                    // 10 one-star pulls in a row -> next is two-star
  luckyChance: 1 / 64,
  luckyChanceDuplicate: 1 / 32,
  luckyGuaranteedAt: 12,       // 12th appearance of a species is lucky for sure
  luckyLevelChance: 1 / 8,     // each later appearance after it shone: chance to go up one level (가안, 12-18)
  luckyLevelSteps: [4, 12, 25],// ceilings: by the 4th/12th/25th appearance after it shone it is at least level 2/3/4
  achievementLuckyChance: 1 / 64,
  buddyStages: [10, 50],       // 0-9 fry, 10-49 young, 50+ adult (가안, 확정 전)
  buddyLuckyAt: [100, 200, 300, 500],
  weekStartsMonday: true,
} as const;
