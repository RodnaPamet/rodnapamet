import { randomUUID } from 'node:crypto';
import { Refusal, type TakedownWish } from '@rodnapamet/contracts';
import { lockItem, type SignedIn, type SystemTransaction } from '@rodnapamet/db';
import { notify } from '../accounts/notices.ts';
import { moveItem } from '../archive/move.ts';
import type { Takedown } from '../archive/takedown.ts';
import { writeDown } from '../audit.ts';
import { countFigure } from '../figures.ts';
import type { StaffTools } from '../staff.ts';
import { findInArchive, holdContributor, type SentItem } from './item.ts';

/**
 * Takes an item down at once and tells whoever has brought it why. One of us is enough for that, because it can be put
 * back: somebody looks at it again and decides. If it is down already, these reasons take the place of the old ones.
 */
export async function takeDown(
  who: SignedIn,
  { item: id, ...why }: TakedownWish,
  { database, clock }: StaffTools,
): Promise<void> {
  await database.withSystem('Take an item down from the archive', async (tx) => {
    const now = clock.now();
    await holdContributor(tx, id);
    await lockItem(tx, id);
    const { memberId, hiddenAt } = await findInArchive(tx, who, id, now);
    await tx.archiveItem.updateMany({ where: { id }, data: { watched: true } });
    if (hiddenAt === null) await moveItem(tx, 'team', { id, to: 'hidden', now });
    await tx.itemReview.deleteMany({ where: { itemId: id } });
    await endTakedown(tx, id, now);
    await tx.itemTakedown.createMany({
      data: {
        ...{ id: randomUUID(), itemId: id, memberId, ...why },
        ...{ takenDownAt: now, takenDownBy: who.member.id },
      },
    });
    await countFigure(tx, now, `takedown.${why.ground}`, `takedown.${why.cause}`);
    await notify(tx, memberId, 'item_taken_down', now);
    // What cannot be written down does not happen.
    await writeDown(database, who.member, { action: 'item_taken_down', item: id });
  });
}

/**
 * Removes an item that somebody else of us has taken down. What was told of it and its files go with that, so nobody can
 * bring it back. The reasons of whoever took it down are also the reasons for this.
 */
export async function remove(
  tx: SystemTransaction,
  who: SignedIn,
  { id, memberId }: SentItem,
  now: Date,
): Promise<void> {
  const takedown = await tx.itemTakedown.findFirst({
    where: { itemId: id, endedAt: null },
    select: { id: true, takenDownBy: true },
  });
  if (!takedown) throw new Refusal('conflict');
  if (takedown.takenDownBy === who.member.id) throw new Refusal('forbidden');
  await moveItem(tx, 'team', { id, to: 'removed', now });
  await tx.itemTakedown.updateMany({
    where: { id: takedown.id },
    data: { endedAt: now, removedBy: who.member.id },
  });
  await countFigure(tx, now, 'removal');
  await notify(tx, memberId, 'item_removed', now);
}

/** Why one of us has taken an item down, for whoever looks at it again. */
export interface TakedownInReview extends Takedown {
  /** Somebody else has to remove it then. */
  readonly isYours: boolean;
}

export async function takedownFor(
  tx: SystemTransaction,
  who: SignedIn,
  itemId: string,
): Promise<TakedownInReview | null> {
  const found = await tx.itemTakedown.findFirst({
    where: { itemId, endedAt: null },
    select: { takenDownAt: true, takenDownBy: true, ground: true, cause: true, explanation: true },
  });
  if (!found) return null;
  const { takenDownBy, ...takedown } = found;
  return { ...takedown, isYours: takenDownBy === who.member.id };
}

/** Somebody has decided about the item, or has other reasons. The old ones stay for some time, see tidy(). */
export async function endTakedown(tx: SystemTransaction, itemId: string, now: Date): Promise<void> {
  await tx.itemTakedown.updateMany({ where: { itemId, endedAt: null }, data: { endedAt: now } });
}
