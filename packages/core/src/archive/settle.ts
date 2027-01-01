import {
  emit,
  publishedItemWith,
  standingOfMember,
  type Database,
  type SystemTransaction,
} from '@rodnapamet/db';
import {
  dayInBulgaria,
  may,
  MOST_FILES,
  reviewReasons,
  WRITTEN,
  type ItemState,
  type ReviewReason,
} from '@rodnapamet/domain';
import type { Clock } from '../clock.ts';
import { contentOf, type ItemContent } from './content.ts';
import { isLeftOut } from './hide.ts';
import { moveItem } from './move.ts';
import { writeDownSpeech } from './speech.ts';

export interface SettleTools {
  readonly database: Pick<Database, 'withSystem'>;
  readonly clock: Clock;
}

/**
 * Decides what becomes of an item that has been sent. It is asked when the item is sent and after each of its files
 * has been looked at or drawn again, so whoever asks last sees all of them. Nothing happens for an item that is
 * somewhere else already.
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
    if (count === 0 || !item || !content) return;
    const files = await tx.archiveFile.findMany({
      where: { itemId: id },
      select: {
        ...{ id: true, state: true, fingerprint: true },
        ...{ hidden: true, veiled: true, muted: true, silenced: true, reading: true },
        ...{ seconds: true, transcript: true },
      },
      take: MOST_FILES,
    });
    const move = (to: ItemState) => moveItem(tx, 'server', { id, to, now });

    if (item.state === 'uploaded') await move('processing');
    if (files.some(({ state }) => state === 'refused')) await move('draft');
    else if (files.every((file) => file.state === 'ready' && isLeftOut(file))) {
      if (WRITTEN.includes(content.facts.kind) && !(await areRead(tx, files))) return;
      if (content.facts.kind === 'audio') await writeDownSpeech(tx, files);
      const reasons = await reasonsFor(tx, { ...item, content, files }, now);
      await move(reasons.length > 0 ? 'in_review' : 'published');
    }
  });

/** Whether we know what is written in all of them. If not, somebody reads them, and then this is asked again. */
async function areRead(
  tx: SystemTransaction,
  files: readonly { readonly id: string; readonly reading: 'asked' | 'done' | null }[],
): Promise<boolean> {
  for (const { id, reading } of files)
    if (reading === null) {
      await tx.archiveFile.updateMany({ where: { id }, data: { reading: 'asked' } });
      await emit(tx, { name: 'archive_file.to_read', about: id });
    }
  return files.every(({ reading }) => reading === 'done');
}

/** Why somebody has to look at the item before everybody can see it. */
async function reasonsFor(
  tx: SystemTransaction,
  item: {
    readonly content: ItemContent;
    readonly memberId: string;
    readonly watched: boolean;
    readonly files: readonly { readonly id: string; readonly fingerprint: Uint8Array }[];
  },
  now: Date,
): Promise<readonly ReviewReason[]> {
  const { facts, when, mentions } = item.content;
  const standing = await standingOfMember(tx, item.memberId, now);
  return reviewReasons(
    {
      ...{ kind: facts.kind, rights: facts.rights, showsLiving: facts.showsLiving, when, mentions },
      isWatched: item.watched,
      isDouble: await isPublished(tx, item.files),
      holdsNumber: await holdsNumber(tx, item.files),
      isTrusted: standing !== undefined && may(standing, 'publish_unreviewed'),
    },
    dayInBulgaria(now),
  );
}

/** Whether everybody can see one of these very files already, in another item. */
async function isPublished(
  tx: SystemTransaction,
  files: readonly { readonly fingerprint: Uint8Array }[],
): Promise<boolean> {
  for (const { fingerprint } of files)
    if ((await publishedItemWith(tx, fingerprint)) !== undefined) return true;
  return false;
}

/** Whether somebody's ЕГН is written in one of them. Its text does not show it, but the picture does. */
async function holdsNumber(
  tx: SystemTransaction,
  files: readonly { readonly id: string }[],
): Promise<boolean> {
  const ids = files.map(({ id }) => id);
  const found = await tx.archiveText.count({ where: { fileId: { in: ids }, hidesNumber: true } });
  return found > 0;
}
