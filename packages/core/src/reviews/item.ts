import { Refusal } from '@rodnapamet/contracts';
import {
  holdMember,
  lockItem,
  standingNow,
  type SignedIn,
  type SystemTransaction,
} from '@rodnapamet/db';
import { heardFrom, may, type Standing } from '@rodnapamet/domain';
import type { KeptInterview } from '../archive/interview.ts';

/** What a review needs to know of an item before it reads all that is told of it. */
const ITEM = {
  ...{ id: true, memberId: true, state: true, watched: true, sentAt: true, changedAt: true },
  settlements: { select: { settlement: true } },
  review: { select: { reviewer: true, takenAt: true, until: true } },
} as const;

const readItem = (tx: SystemTransaction, id: string) =>
  tx.archiveItem.findUnique({ where: { id }, select: ITEM });

type Row = NonNullable<Awaited<ReturnType<typeof readItem>>>;

/** An item that somebody has sent to the archive, and whoever of us wants to do something with it. */
export interface SentItem extends Pick<Row, 'id' | 'memberId' | 'state' | 'watched'> {
  readonly sentAt: Date;
  /** Since when nobody sees it any more, if somebody could before. */
  readonly hiddenAt: Date | null;
  /** Who has taken it, if anybody has. */
  readonly taken: { readonly by: string; readonly until: Date } | null;
  readonly standing: Standing | undefined;
}

/**
 * Nobody reviews what they have brought themselves, and nobody what belongs to a settlement that they look after: there
 * they know the people too well. An item of no settlement is reviewed by anybody of us.
 */
export const mayReview = (
  who: Standing | undefined,
  member: string,
  item: { readonly memberId: string; readonly settlements: readonly string[] } | undefined,
): boolean => {
  const places = item?.settlements ?? [];
  return (
    item?.memberId !== member &&
    (places.length === 0 ? [null] : places).every((home) => may(who, 'review_item', home))
  );
};

/** Where an item can be once somebody has sent it. */
const IN_ARCHIVE: readonly Row['state'][] = ['in_review', 'published', 'hidden'];

type Waiting = Pick<Row, 'changedAt' | 'sentAt' | 'state'>;

/** Since when nobody sees an item that everybody could see, or that was taken down before. */
export const hiddenSince = ({ state, changedAt }: Waiting): Date | null =>
  state === 'hidden' ? changedAt : null;

/**
 * Somebody has taken an item until a certain moment. If it went back to its contributor in the meantime and has been
 * sent again, or if it has been taken down, it is another one, and nobody has taken that.
 */
export function takenIn(item: Waiting & Pick<Row, 'review'>, now: Date): SentItem['taken'] {
  const { review } = item;
  const since = hiddenSince(item) ?? item.sentAt;
  return review && since && review.until > now && review.takenAt >= since
    ? { by: review.reviewer, until: review.until }
    : null;
}

/** With whatever belongs to a profile, we begin at its member. Whoever deletes the profile does the same. */
export async function holdContributor(tx: SystemTransaction, id: string): Promise<void> {
  const item = await tx.archiveItem.findUnique({ where: { id }, select: { memberId: true } });
  if (item) await holdMember(tx, { id: item.memberId });
}

/**
 * An item that has been sent to the archive, for somebody who may review it. Whoever may not does not learn whether it
 * is there.
 */
export async function findInArchive(
  tx: SystemTransaction,
  who: SignedIn,
  id: string,
  now: Date,
): Promise<SentItem> {
  const standing = await standingNow(tx, who, now);
  const item = await readItem(tx, id);
  const settlements = item?.settlements.map(({ settlement }) => settlement) ?? [];
  if (!mayReview(standing, who.member.id, item ? { ...item, settlements } : undefined)) {
    throw new Refusal('forbidden');
  }
  if (!item || item.state === 'removed') throw new Refusal('not_found');
  const { memberId, state, watched, sentAt } = item;
  if (!sentAt || !IN_ARCHIVE.includes(state)) throw new Refusal('conflict');
  const taken = takenIn(item, now);
  return { id, memberId, state, watched, sentAt, hiddenAt: hiddenSince(item), taken, standing };
}

/** The same for an item that waits for a review, either because it is new or because nobody sees it any more. */
export async function findWaiting(
  ...[tx, who, id, now]: Parameters<typeof findInArchive>
): Promise<SentItem> {
  const item = await findInArchive(tx, who, id, now);
  if (item.state === 'published') throw new Refusal('conflict');
  return item;
}

/** The same for an item that this member of our team has taken. Only then do they read it. */
export async function findTaken(
  tx: SystemTransaction,
  who: SignedIn,
  id: string,
  now: Date,
): Promise<SentItem & { readonly until: Date }> {
  const item = await findWaiting(tx, who, id, now);
  if (item.taken?.by !== who.member.id) throw new Refusal('conflict');
  return { ...item, until: item.taken.until };
}

/** Nobody else takes the item, sends it back or changes it until we have finished. */
export async function holdWaiting(
  tx: SystemTransaction,
  who: SignedIn,
  id: string,
  now: Date,
): Promise<SentItem> {
  await lockItem(tx, id);
  return await findWaiting(tx, who, id, now);
}

/** From when on everybody can hear a recording: whoever speaks in it has some days to think again. */
export function notBefore(interview: KeptInterview | null): Date | null {
  const given = interview?.speakers.flatMap(({ consent }) => consent?.givenAt ?? []) ?? [];
  return given.length > 0 ? heardFrom(given) : null;
}
