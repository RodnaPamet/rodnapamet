import type { SystemTransaction } from '@rodnapamet/db';
import { MOST_FILES, WRITTEN, type ItemKind } from '@rodnapamet/domain';
import { isLeftOut } from './hide.ts';

/**
 * Whether our programs are still at a file of an item that waits for one of us. They draw a picture again or make a
 * recording again after something in it has been covered, and then they read its page again. Until they have finished,
 * what we would publish is not what has been decided.
 */
export async function isInWork(
  tx: SystemTransaction,
  item: { readonly id: string; readonly kind: ItemKind },
): Promise<boolean> {
  const files = await tx.archiveFile.findMany({
    where: { itemId: item.id },
    select: { hidden: true, veiled: true, muted: true, silenced: true, reading: true },
    take: MOST_FILES,
  });
  const isRead = WRITTEN.includes(item.kind);
  return files.some((file) => !isLeftOut(file) || (isRead && file.reading !== 'done'));
}
