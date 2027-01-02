import type { RawSql } from './corrections.ts';
import type { ViewerTransaction } from './database.ts';

/** One file of an item, and which one in it this is from now on. */
export interface FilePlace {
  readonly id: string;
  readonly position: number;
}

/** Gives files other places in their item. The database does this only for drafts of whoever asks. */
export async function placeFiles(
  tx: ViewerTransaction,
  places: readonly FilePlace[],
): Promise<void> {
  const files = places.map(({ id }) => id);
  const positions = places.map(({ position }) => position);
  await (tx as unknown as RawSql).$executeRaw`
    UPDATE archive_file AS file SET position = place.position
    FROM unnest(${files}::uuid[], ${positions}::smallint[]) AS place (id, position)
    WHERE file.id = place.id AND file.position <> place.position`;
}
