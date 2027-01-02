import type { RawSql } from './corrections.ts';
import type { SystemTransaction, ViewerTransaction } from './database.ts';

/**
 * How many bytes a member keeps with us, without what we have brought over from the old site. Until the
 * end of the transaction nobody else learns it for the same member, so that two files that are begun at
 * once cannot both take the last place.
 */
export async function holdStorage(tx: ViewerTransaction, member: string): Promise<number> {
  const raw = tx as unknown as RawSql;
  // Class 1 belongs to the deliveries. Members can have no lock of a row that is not theirs to change.
  await raw.$executeRaw`SELECT pg_advisory_xact_lock(2, hashtext(${member}))`;
  return storageOf(tx, member);
}

/** How many bytes somebody has here. What came from the old site does not count. */
export async function storageOf(
  tx: SystemTransaction | ViewerTransaction,
  member: string,
): Promise<number> {
  const rows = await (tx as unknown as RawSql).$queryRaw<{ readonly bytes: number }[]>`
    SELECT coalesce(sum(size), 0)::float8 AS bytes FROM archive_file
    WHERE member_id = ${member}::uuid AND state <> 'refused' AND brought_at IS NULL`;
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

/** What we have measured of a file. */
export interface ShownFile {
  readonly width: number | null;
  readonly height: number | null;
  readonly seconds: number | null;
  /** How many there are in a book. Then the measures are those of the page that was asked for. */
  readonly pages: number | null;
  /** Whether the viewer has sent it. */
  readonly isOwn: boolean;
  /** Which places of a picture the viewer may not see, as numbersOf() writes them. */
  readonly hidden: readonly number[];
  /** Which moments of a recording the viewer may not hear, as numbersOfMoments() writes them. */
  readonly muted: readonly number[];
}

/**
 * A file, if the viewer may see it at this moment, and if it has this page. That there is one which they may not see
 * stays unsaid.
 */
export async function fileToShow(
  tx: ViewerTransaction,
  id: string,
  page = 1,
): Promise<ShownFile | undefined> {
  const [row] = await (tx as unknown as RawSql).$queryRaw<ShownFile[]>`
    SELECT width, height, seconds, is_own AS "isOwn", hidden, muted, pages
    FROM file_to_show(${id}::uuid, ${page}::integer) LIMIT 1`;
  return row;
}
