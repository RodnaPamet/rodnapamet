import type { SystemTransaction } from '@rodnapamet/db';
import { STAFF } from '@rodnapamet/domain';

/** More than one page of any list names. */
const MOST_NAMES = 200;

/** Of those who are or were of our team. Everybody else stays a number until somebody opens them. */
export async function namesOfTeam(tx: SystemTransaction, ids: readonly string[]) {
  const roles = { some: { role: { in: [...STAFF] } } };
  const found = await tx.profile.findMany({
    where: { memberId: { in: [...new Set(ids)] }, member: { roles } },
    take: MOST_NAMES,
    select: { memberId: true, name: true },
  });
  return new Map(found.map(({ memberId, name }) => [memberId, name]));
}
