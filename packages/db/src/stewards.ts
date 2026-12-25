import type { RawSql } from './corrections.ts';
import type { ViewerTransaction } from './database.ts';

/**
 * Who looks after a settlement now, those who have done it for longest first. Each is the name that
 * they chose for its page, or null for whoever gave none.
 */
export async function stewardsOf(
  tx: ViewerTransaction,
  settlement: string,
  now: Date,
): Promise<(string | null)[]> {
  const stewards = await (tx as unknown as RawSql).$queryRaw<{ shown_as: string | null }[]>`
    SELECT shown_as FROM stewards_of(${settlement}, ${now}) LIMIT 100`;
  return stewards.map((steward) => steward.shown_as);
}
