// The last good GitHubSnapshot of each user, kept in Workers KV for 30 days. It's a spare, not a source of truth: a tank
// is computed from GitHub, and the copy only steps in when GitHub doesn't answer.
import type { GitHubSnapshot } from './snapshot';

const HOUR = 3_600_000, WEEK = 7 * 24 * HOUR;
const KEEP_SECONDS = 30 * 24 * 3600;
/** Change "v1" when GitHubSnapshot changes shape, so new code never reads an old copy. */
const keyOf = (login: string) => `v1:${login.toLowerCase()}`;
interface CopyMeta { at: number; total: number }

export const readCopy = (kv: KVNamespace, login: string): Promise<GitHubSnapshot | null> => kv.get<GitHubSnapshot>(keyOf(login), 'json');

/** The free plan allows 1,000 KV writes a day, so write only when there is something new: an hour after the last copy if
 *  the contribution total moved, otherwise once a week to push the 30 days back. An answer with a decoration missing
 *  never replaces a whole copy, and the next whole answer replaces it (total -1 matches nothing). */
export async function saveCopy(kv: KVNamespace, login: string, snap: GitHubSnapshot, nowMs: number): Promise<void> {
  const total = snap.incomplete ? -1 : snap.days.counts.reduce((a, b) => a + b, 0);
  const { value, metadata: last } = await kv.getWithMetadata<CopyMeta>(keyOf(login), 'stream');
  await value?.cancel();                                  // only the metadata matters here
  if (last) {
    const age = nowMs - last.at;
    if (snap.incomplete || age < HOUR || (age < WEEK && last.total === total)) return;
  }
  await kv.put(keyOf(login), JSON.stringify(snap), { expirationTtl: KEEP_SECONDS, metadata: { at: nowMs, total } satisfies CopyMeta });
}
