import { Refusal } from '@rodnapamet/contracts';
import type { ViewerTransaction } from '@rodnapamet/db';
import {
  canMove,
  ITEM_STATES,
  type ItemKind,
  type ItemState,
  type Mover,
} from '@rodnapamet/domain';

/** The tables of an item. Members, our programs and our team reach them with rights of their own. */
export type ItemTables = Pick<
  ViewerTransaction,
  | 'archiveFile'
  | 'archiveItem'
  | 'itemLink'
  | 'itemSettlement'
  | 'itemViews'
  | 'personMention'
  | 'recordingChapter'
>;

/**
 * The only place that changes the state of items, with moveItems() below. It refuses what canMove() does not allow, and the
 * database refuses it once more. Of a removed item nothing is left but its number.
 */
export async function moveItem(
  tx: ItemTables,
  mover: Mover,
  { id, to, now }: { readonly id: string; readonly to: ItemState; readonly now: Date },
): Promise<void> {
  if (to === 'published') {
    await tx.archiveItem.updateMany({
      where: { id, publishedAt: null },
      data: { publishedAt: now },
    });
  }
  const count = await moveItems(tx, mover, { which: { id }, to, now });
  if (count === 0) throw await whyNot(tx, { id });
  if (to === 'removed') {
    await tx.personMention.deleteMany({ where: { itemId: id } });
    await tx.itemSettlement.deleteMany({ where: { itemId: id } });
    await tx.itemLink.deleteMany({ where: { itemId: id } });
    await tx.itemViews.deleteMany({ where: { itemId: id } });
    // The files themselves go with the next cleaning, see tidyArchive().
    await tx.archiveFile.deleteMany({ where: { itemId: id } });
  }
}

/** Moves those of these items that can go there. Answers how many have. */
export async function moveItems(
  tx: ItemTables,
  mover: Mover,
  { which, to, now }: { readonly which: Which; readonly to: ItemState; readonly now: Date },
): Promise<number> {
  const { count } = await tx.archiveItem.updateMany({
    where: { ...which, state: { in: ITEM_STATES.filter((from) => canMove(mover, from, to)) } },
    data: { state: to, changedAt: now, ...(to === 'uploaded' && { sentAt: now }) },
  });
  return count;
}

/** An item, or all that somebody has given. */
export type Which = { readonly id: string } | { readonly giver: string };

/** An item, and perhaps whose and of which kinds it has to be. */
interface Asked {
  readonly id: string;
  readonly memberId?: string;
  readonly kind?: { in: ItemKind[] };
}

/** Makes everybody else wait who sends or changes the same draft, until we have finished. */
export async function holdDraft(tx: ItemTables, which: Asked, now: Date): Promise<void> {
  const { count } = await tx.archiveItem.updateMany({
    where: { ...which, state: 'draft' },
    data: { changedAt: now },
  });
  if (count === 0) throw await whyNot(tx, which);
}

/** Whoever asks for an item of somebody else hears the same as for one that has never been there. */
export async function whyNot(tx: ItemTables, which: Asked): Promise<Refusal> {
  const there = await tx.archiveItem.count({ where: { ...which, state: { not: 'removed' } } });
  return new Refusal(there === 0 ? 'not_found' : 'conflict');
}
