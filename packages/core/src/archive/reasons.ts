import { itemsInArchive, standingOfMember, type SystemTransaction } from '@rodnapamet/db';
import { dayInBulgaria, may, reviewReasons, type ReviewReason } from '@rodnapamet/domain';
import type { ItemContent } from './content.ts';

/** What has been told of an item, and by whom. */
export interface ItemToReview {
  readonly id: string;
  readonly memberId: string;
  /** Whether one of us has to look at it whatever it is, because somebody did not agree to it any more. */
  readonly watched: boolean;
  readonly content: Pick<ItemContent, 'facts' | 'mentions' | 'when'>;
}

/** Why somebody has to look at the item before everybody can see it. */
export async function reasonsFor(
  tx: SystemTransaction,
  { id, memberId, watched, content: { facts, when, mentions } }: ItemToReview,
  now: Date,
): Promise<readonly ReviewReason[]> {
  const standing = await standingOfMember(tx, memberId, now);
  return reviewReasons(
    {
      ...{ kind: facts.kind, rights: facts.rights, showsLiving: facts.showsLiving, when, mentions },
      isWatched: watched,
      // Everybody can see one of these very files already, in another item.
      isDouble: (await itemsInArchive(tx, [id])).has(id),
      holdsNumber: await holdsNumber(tx, id),
      isTrusted: standing !== undefined && may(standing, 'publish_unreviewed'),
    },
    dayInBulgaria(now),
  );
}

/** Whether somebody's ЕГН is written in one of its files. Its text does not show it, but the picture does. */
async function holdsNumber(tx: SystemTransaction, itemId: string): Promise<boolean> {
  const where = { file: { itemId }, hidesNumber: true };
  return (await tx.archiveText.count({ where })) > 0;
}
