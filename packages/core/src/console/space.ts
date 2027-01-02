import type { FoundMember, SpaceGiven } from '@rodnapamet/contracts';
import { storageOf, type SignedIn, type SystemTransaction } from '@rodnapamet/db';
import { ALLOWANCES, may } from '@rodnapamet/domain';
import { randomUUID } from 'node:crypto';
import { allowancesOf } from '../allowances.ts';
import { writeDown } from '../audit.ts';
import { holdToChange } from './hold.ts';
import type { ConsoleTools } from './open.ts';

const DAY = 86_400_000;

/** More space that somebody has at this moment. What ended stays in the table, but says nothing any more. */
const spaceNow = (memberId: string, now: Date) => ({
  memberId,
  kind: 'gigabytes' as const,
  OR: [{ until: null }, { until: { gt: now } }],
});

/** How much space a member has for files, and how much of it is taken. */
export async function spaceOf(
  tx: SystemTransaction,
  memberId: string,
  now: Date,
): Promise<FoundMember['space']> {
  const given = await tx.extraAllowance.findFirst({
    where: spaceNow(memberId, now),
    orderBy: { amount: 'desc' },
    select: { until: true },
  });
  const { gigabytes } = await allowancesOf(tx, memberId, now);
  return {
    used: await storageOf(tx, memberId),
    gigabytes,
    until: given?.until?.toISOString() ?? null,
  };
}

/**
 * Says how much space a member has from now on, such as a village library that brings its whole collection.
 * It costs us money for years, so only an admin gives it. Whoever gets less than they have brought already
 * loses nothing, and can bring nothing more.
 */
export async function giveSpace(
  staff: SignedIn,
  memberId: string,
  { gigabytes, days, reason }: SpaceGiven,
  { database, clock }: ConsoleTools,
): Promise<FoundMember['space']> {
  const now = clock.now();
  return database.withSystem('Change how much space a member has', async (tx) => {
    await holdToChange(tx, staff, memberId, now, (who) => may(who, 'give_space'));
    await tx.extraAllowance.updateMany({ where: spaceNow(memberId, now), data: { until: now } });
    if (gigabytes > ALLOWANCES.gigabytes) {
      const until = days === null ? null : new Date(now.getTime() + days * DAY);
      await tx.extraAllowance.createMany({
        data: {
          ...{ id: randomUUID(), memberId, kind: 'gigabytes' as const, amount: gigabytes },
          ...{ grantedAt: now, until },
        },
      });
    }
    const space = await spaceOf(tx, memberId, now);
    // Last, and before the rest is kept: what cannot be written down does not happen.
    await writeDown(database, staff.member, {
      action: 'space_given',
      to: memberId,
      purpose: 'help',
      reason,
    });
    return space;
  });
}
