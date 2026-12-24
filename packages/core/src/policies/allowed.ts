import { Refusal } from '@rodnapamet/contracts';
import { holdMember, standingNow, type SignedIn, type SystemTransaction } from '@rodnapamet/db';
import type { Standing } from '@rodnapamet/domain';

/**
 * Refuses somebody of our team who may not do this. Their rights are read again in the transaction that
 * does the work, because they can have ended since the request came in.
 */
export async function mustBeAllowed(
  tx: SystemTransaction,
  staff: SignedIn,
  now: Date,
  isAllowed: (who: Standing | undefined) => boolean,
): Promise<void> {
  if (!isAllowed(await standingNow(tx, staff, now))) throw new Refusal('forbidden');
}

/**
 * The same for what somebody of our team does to the account of somebody else, which nobody may do to
 * their own. Both accounts are held, always in the same order: of two who do it to one another at the
 * same moment one waits, and then may no longer, so there is always somebody left.
 */
export async function holdOther(
  tx: SystemTransaction,
  staff: SignedIn,
  memberId: string,
  now: Date,
  isAllowed: (who: Standing | undefined) => boolean,
): Promise<void> {
  const { id } = staff.member;
  let isThere = false;
  for (const either of [id, memberId].toSorted()) {
    const held = await holdMember(tx, { id: either });
    if (held?.id === memberId) isThere = true;
  }
  await mustBeAllowed(tx, staff, now, (who) => memberId !== id && isAllowed(who));
  if (!isThere) throw new Refusal('not_found');
}
