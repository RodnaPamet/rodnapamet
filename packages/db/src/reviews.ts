import type { RawSql } from './corrections.ts';
import type { SystemTransaction } from './database.ts';

/** Makes everybody else wait who wants to look after an item or to decide about it, until we have finished. */
export async function lockItem(tx: SystemTransaction, item: string): Promise<void> {
  await (tx as unknown as RawSql)
    .$executeRaw`SELECT FROM archive_item WHERE id = ${item}::uuid FOR UPDATE`;
}

/** Which of these items have a file that everybody can already see in another item. */
export async function itemsInArchive(
  tx: SystemTransaction,
  items: readonly string[],
): Promise<ReadonlySet<string>> {
  const found = await (tx as unknown as RawSql).$queryRaw<{ id: string }[]>`
    SELECT DISTINCT own.item_id AS id
    FROM archive_file AS own
    CROSS JOIN LATERAL published_item_with(own.fingerprint) AS there
    WHERE own.item_id = ANY(${items}::uuid[]) AND there IS NOT NULL
    LIMIT ${items.length}`;
  return new Set(found.map(({ id }) => id));
}
