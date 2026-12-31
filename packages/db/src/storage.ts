import type { RawSql } from './corrections.ts';
import type { SystemTransaction, ViewerTransaction } from './database.ts';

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

/** The item with this very file that everybody can see, if there is one. Of several it is the oldest. */
export async function publishedItemWith(
  tx: SystemTransaction | ViewerTransaction,
  fingerprint: Uint8Array,
): Promise<string | undefined> {
  const [row] = await (tx as unknown as RawSql).$queryRaw<{ readonly item: string | null }[]>`
    SELECT published_item_with(${fingerprint}) AS item LIMIT 1`;
  return row?.item ?? undefined;
}
