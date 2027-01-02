import { placeFiles } from '@rodnapamet/db';
import { MOST_FILES, type Member } from '@rodnapamet/domain';
import { holdDraft } from './move.ts';
import type { ArchiveTools } from './own.ts';
import { refusal } from './refusal.ts';

/**
 * Puts the files of a draft in the order in which they are named here. All that are checked have to be named: whoever
 * sees fewer of them than there are decides about an item that is another one by now.
 *
 * People are pointed out in the first picture. So no other one becomes the first while somebody is pointed out.
 */
export const orderFiles = (
  member: Member,
  id: string,
  files: readonly string[],
  { database, clock }: ArchiveTools,
): Promise<void> =>
  database.withViewer(member, async (tx) => {
    await holdDraft(tx, { id }, clock.now());
    const there = await tx.archiveFile.findMany({
      where: { itemId: id, state: 'ready' },
      orderBy: { position: 'asc' },
      select: { id: true, position: true },
      take: MOST_FILES,
    });
    const known = new Set(there.map((file) => file.id));
    const named = new Set(files);
    if (named.size !== files.length || files.length !== known.size) throw refusal(['files']);
    if (files.some((file) => !known.has(file))) throw refusal(['files']);
    if (files[0] !== there[0]?.id) {
      const pointedOut = await tx.personMention.count({ where: { itemId: id, x: { not: null } } });
      if (pointedOut > 0) throw refusal(['first']);
    }
    await placeFiles(
      tx,
      there.map(({ position }, at) => ({ id: files[at] ?? '', position })),
    );
  });
