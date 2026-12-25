import type { RawSql } from './corrections.ts';
import type { ViewerTransaction } from './database.ts';

/**
 * How many bytes a member keeps with us. Until the end of the transaction nobody else learns it for the
 * same member, so that two files that are begun at once cannot both take the last place.
 */
export async function holdStorage(tx: ViewerTransaction, member: string): Promise<number> {
  const raw = tx as unknown as RawSql;
  // Class 1 belongs to the deliveries. Members can have no lock of a row that is not theirs to change.
  await raw.$executeRaw`SELECT pg_advisory_xact_lock(2, hashtext(${member}))`;
  const rows = await raw.$queryRaw<{ readonly bytes: number }[]>`
    SELECT coalesce(sum(size), 0)::float8 AS bytes FROM archive_file
    WHERE member_id = ${member}::uuid AND state <> 'refused'`;
  return Number(rows[0]?.bytes);
}
