import type { SignedIn, SystemTransaction } from '@rodnapamet/db';
import { may, STAFF, type Standing } from '@rodnapamet/domain';
import { holdOther, mustBeAllowed } from '../policies/allowed.ts';

/**
 * Holds an account before our team changes what its member may do. Nobody does it to themselves, and
 * somebody of our team is up to whoever gives the roles.
 */
export async function holdToChange(
  tx: SystemTransaction,
  staff: SignedIn,
  memberId: string,
  now: Date,
  isAllowed: (who: Standing | undefined) => boolean,
): Promise<void> {
  await holdOther(tx, staff, memberId, now, isAllowed);
  const ofTeam = { memberId, endedAt: null, role: { in: [...STAFF] } };
  if ((await tx.roleGrant.count({ where: ofTeam })) > 0) {
    await mustBeAllowed(tx, staff, now, (who) => may(who, 'appoint'));
  }
}
