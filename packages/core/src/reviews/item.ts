import { Refusal } from '@rodnapamet/contracts';
import { lockItem, standingNow, type SignedIn, type SystemTransaction } from '@rodnapamet/db';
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

/** An item that waits for a review, and whoever wants to review it. */
export interface WaitingItem extends Pick<Row, 'id' | 'memberId' | 'watched'> {
  readonly sentAt: Date;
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

/**
 * Somebody has taken an item until a certain moment. If it went back to its contributor in the meantime and has been
 * sent again, it is another one, and nobody has taken that.
 */
export const takenIn = (
  { review, sentAt }: Pick<Row, 'review' | 'sentAt'>,
  now: Date,
): WaitingItem['taken'] =>
  review && sentAt && review.until > now && review.takenAt >= sentAt
    ? { by: review.reviewer, until: review.until }
    : null;

/** An item that waits for a review, for somebody who may review it. Whoever may not does not learn whether it is there. */
export async function findWaiting(
  tx: SystemTransaction,
  who: SignedIn,
  id: string,
  now: Date,
): Promise<WaitingItem> {
  const standing = await standingNow(tx, who, now);
  const item = await readItem(tx, id);
  const settlements = item?.settlements.map(({ settlement }) => settlement) ?? [];
  if (!mayReview(standing, who.member.id, item ? { ...item, settlements } : undefined)) {
    throw new Refusal('forbidden');
  }
  if (!item || item.state === 'removed') throw new Refusal('not_found');
  const { memberId, watched, sentAt } = item;
  if (item.state !== 'in_review' || !sentAt) throw new Refusal('conflict');
  return { id, memberId, watched, sentAt, standing, taken: takenIn(item, now) };
}

/** The same for an item that this member of our team has taken. Only then do they read it. */
export async function findTaken(
  tx: SystemTransaction,
  who: SignedIn,
  id: string,
  now: Date,
): Promise<WaitingItem & { readonly until: Date }> {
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
): Promise<WaitingItem> {
  await lockItem(tx, id);
  return await findWaiting(tx, who, id, now);
}

/** From when on everybody can hear a recording: whoever speaks in it has some days to think again. */
export function notBefore(interview: KeptInterview | null): Date | null {
  const given = interview?.speakers.flatMap(({ consent }) => consent?.givenAt ?? []) ?? [];
  return given.length > 0 ? heardFrom(given) : null;
}
