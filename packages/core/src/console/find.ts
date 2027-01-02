import type { FoundMember, MemberWish } from '@rodnapamet/contracts';
import type { SignedIn } from '@rodnapamet/db';
import { may } from '@rodnapamet/domain';
import { writeDown } from '../audit.ts';
import { mustBeAllowed } from '../policies/allowed.ts';
import { suspensionOf } from '../suspension.ts';
import type { ConsoleTools } from './open.ts';
import { MOST_ROLES, PRESENT_ROLES, shownRoles } from './roles.ts';
import { spaceOf } from './space.ts';

/**
 * Finds the account of somebody who has written or called. It is written down also when there is none,
 * because whether somebody has an account here says something about them. What was asked for is not in
 * the record: it can be the address of anybody.
 */
export async function findMember(
  staff: SignedIn,
  wish: MemberWish,
  { database, clock }: ConsoleTools,
): Promise<FoundMember | null> {
  const now = clock.now();
  const found = await database.withSystem('Find an account for our team', async (tx) => {
    await mustBeAllowed(tx, staff, now, (who) => may(who, 'see_member'));
    const member = await tx.member.findUnique({
      where: whom(wish),
      select: {
        id: true,
        createdAt: true,
        roles: { ...PRESENT_ROLES, take: MOST_ROLES },
        departure: { select: { dueAt: true } },
      },
    });
    return (
      member && {
        ...member,
        suspension: await suspensionOf(tx, member.id, now),
        space: await spaceOf(tx, member.id, now),
      }
    );
  });
  await writeDown(database, staff.member, {
    action: 'member_sought',
    ...(found && { to: found.id }),
  });
  return (
    found && {
      id: found.id,
      since: found.createdAt.toISOString(),
      roles: shownRoles(found.roles),
      leavesAt: found.departure?.dueAt.toISOString() ?? null,
      isSuspended: found.suspension !== null,
      isYou: found.id === staff.member.id,
      space: found.space,
    }
  );
}

/** One account, by what is known about it. */
export function whom(wish: MemberWish) {
  switch (wish.by) {
    case 'email':
      return { email: wish.email };
    case 'phone':
      return { phone: wish.phone };
    case 'id':
      return { id: wish.id };
  }
}
