import type { SystemTransaction, ViewerTransaction } from '@rodnapamet/db';
import { allowanceOf, type AllowanceKind } from '@rodnapamet/domain';

/** Nobody has this many. */
const MOST_EXTRAS = 100;

/**
 * How much of each thing a member may have now. Whoever is about to add something asks for this in the
 * same transaction in which they count what is there already.
 */
export async function allowancesOf(
  tx: ViewerTransaction | SystemTransaction,
  memberId: string,
  now: Date,
): Promise<Record<AllowanceKind, number>> {
  const extras = await tx.extraAllowance.findMany({
    where: { memberId },
    orderBy: { grantedAt: 'desc' },
    take: MOST_EXTRAS,
    select: { kind: true, amount: true, until: true },
  });
  return {
    trees: allowanceOf('trees', extras, now),
    gigabytes: allowanceOf('gigabytes', extras, now),
  };
}
