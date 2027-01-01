import { Refusal } from '@rodnapamet/contracts';
import { standingNow, type SignedIn } from '@rodnapamet/db';
import { HOURS_TO_REVIEW, may } from '@rodnapamet/domain';
import { writeDown } from '../audit.ts';
import type { StaffTools } from '../staff.ts';
import { holdWaiting } from './item.ts';

const HOUR = 60 * 60 * 1000;

/**
 * Takes an item, so that nobody else of us works on it meanwhile, and answers until when. Only now can this member of our
 * team open it, so this is what the record says.
 */
export async function takeReview(
  who: SignedIn,
  id: string,
  { database, clock }: StaffTools,
): Promise<Date> {
  const until = await database.withSystem('Take an item to review it', async (tx) => {
    const now = clock.now();
    const { memberId, taken } = await holdWaiting(tx, who, id, now);
    const reviewer = who.member.id;
    if (taken && taken.by !== reviewer) throw new Refusal('conflict');
    const taking = {
      ...{ reviewer, takenAt: now },
      until: new Date(now.getTime() + HOURS_TO_REVIEW * HOUR),
    };
    const { count } = await tx.itemReview.updateMany({ where: { itemId: id }, data: taking });
    if (count === 0) await tx.itemReview.createMany({ data: { itemId: id, memberId, ...taking } });
    return taking.until;
  });
  await writeDown(database, who.member, { action: 'review_begun', item: id });
  return until;
}

/** Leaves it to somebody else. Nothing happens if one has not taken it. */
export const giveBackReview = (
  who: SignedIn,
  id: string,
  { database, clock }: StaffTools,
): Promise<void> =>
  database.withSystem('Leave an item to somebody else', async (tx) => {
    const standing = await standingNow(tx, who, clock.now());
    if (!may(standing, 'review_item', null)) throw new Refusal('forbidden');
    await tx.itemReview.deleteMany({ where: { itemId: id, reviewer: who.member.id } });
  });
