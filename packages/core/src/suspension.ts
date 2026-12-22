import type { Suspension } from '@rodnapamet/contracts';
import type { SystemTransaction } from '@rodnapamet/db';

/** One that nobody has ended and that has not ended by itself. */
export const lastsAt = (now: Date) => ({
  endedAt: null,
  OR: [{ until: null }, { until: { gt: now } }],
});

/** Why and until when an account is suspended now, for its member and for our team. */
export async function suspensionOf(
  tx: Pick<SystemTransaction, 'suspension'>,
  memberId: string,
  now: Date,
): Promise<Suspension | null> {
  const found = await tx.suspension.findFirst({
    where: { memberId, ...lastsAt(now) },
    select: { beganAt: true, until: true, ground: true, cause: true, explanation: true },
  });
  if (!found) return null;
  const { beganAt, until, ...why } = found;
  return { since: beganAt.toISOString(), until: until?.toISOString() ?? null, ...why };
}
