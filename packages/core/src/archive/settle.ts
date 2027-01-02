import { emit, type Database, type SystemTransaction } from '@rodnapamet/db';
import {
  MOST_FILES,
  WRITTEN,
  type ItemKind,
  type ItemState,
  type NotificationKind,
} from '@rodnapamet/domain';
import type { Clock } from '../clock.ts';
import { tell } from '../notifications/tell.ts';
import { contentOf } from './content.ts';
import { isLeftOut, type LeftOut } from './hide.ts';
import { moveItem } from './move.ts';
import { reasonsFor } from './reasons.ts';
import { writeDownSpeech } from './speech.ts';

interface FileToRead extends LeftOut {
  readonly id: string;
  readonly reading: 'asked' | 'done' | null;
}

export interface SettleTools {
  readonly database: Pick<Database, 'withSystem'>;
  readonly clock: Clock;
}

/**
 * Decides what becomes of an item that has been sent. It is asked when the item is sent and after each of its files
 * has been looked at or drawn again, so whoever asks last sees all of them. What becomes of an item that waits for one of
 * us only they decide.
 */
export const settleItem = (id: string, { database, clock }: SettleTools): Promise<void> =>
  database.withSystem('Decides what becomes of an item that has been sent', async (tx) => {
    const now = clock.now();
    // After this the contributor cannot take it back, and nobody else decides, until we have decided.
    const { count } = await tx.archiveItem.updateMany({
      where: { id, state: { in: ['uploaded', 'processing'] } },
      data: { changedAt: now },
    });
    const item = await tx.archiveItem.findUnique({
      where: { id },
      select: { state: true, memberId: true, watched: true },
    });
    const content = await contentOf(tx, { id });
    if (!item || !content) return;
    const files = await tx.archiveFile.findMany({
      where: { itemId: id },
      select: {
        ...{ id: true, state: true, fingerprint: true },
        ...{ hidden: true, veiled: true, muted: true, silenced: true, reading: true },
        ...{ seconds: true, transcript: true },
      },
      take: MOST_FILES,
    });
    if (count === 0) {
      await readAgain(tx, { ...item, kind: content.facts.kind }, files);
      return;
    }
    const move = (to: ItemState) => moveItem(tx, 'server', { id, to, now });
    const tellOf = (kind: NotificationKind) =>
      tell(tx, { memberId: item.memberId, kind, about: { itemId: id } }, now);

    if (item.state === 'uploaded') await move('processing');
    if (files.some(({ state }) => state === 'refused')) {
      await move('draft');
      await tellOf('item_unreadable');
    } else if (files.every((file) => file.state === 'ready' && isLeftOut(file))) {
      if (WRITTEN.includes(content.facts.kind) && !(await areRead(tx, files))) return;
      if (content.facts.kind === 'audio') await writeDownSpeech(tx, files);
      const reasons = await reasonsFor(tx, { id, ...item, content }, now);
      if (reasons.length > 0) await move('in_review');
      else {
        await move('published');
        await tellOf('item_published');
      }
    }
  });

/** One of us has covered something in a page of an item that waits for them, so somebody reads that page again. */
async function readAgain(
  tx: SystemTransaction,
  { state, kind }: { readonly state: ItemState; readonly kind: ItemKind },
  files: readonly FileToRead[],
): Promise<void> {
  const isWithUs = state === 'in_review' || state === 'hidden';
  if (isWithUs && WRITTEN.includes(kind)) await areRead(tx, files.filter(isLeftOut));
}

/** Whether we know what is written in all of them. If not, somebody reads them, and then this is asked again. */
async function areRead(tx: SystemTransaction, files: readonly FileToRead[]): Promise<boolean> {
  for (const { id, reading } of files)
    if (reading === null) {
      // Two files of an item can be finished at the same moment, and then both of them ask for all.
      const { count } = await tx.archiveFile.updateMany({
        where: { id, reading: null },
        data: { reading: 'asked' },
      });
      if (count > 0) await emit(tx, { name: 'archive_file.to_read', about: id });
    }
  return files.every(({ reading }) => reading === 'done');
}
