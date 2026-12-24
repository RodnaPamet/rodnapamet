import { randomUUID } from 'node:crypto';
import { Refusal, type SuspensionWish } from '@rodnapamet/contracts';
import type { SignedIn, SystemTransaction } from '@rodnapamet/db';
import { may, STAFF } from '@rodnapamet/domain';
import { notify } from '../accounts/notices.ts';
import { writeDown } from '../audit.ts';
import { holdOther, mustBeAllowed } from '../policies/allowed.ts';
import { lastsAt } from '../suspension.ts';
import type { ConsoleTools } from './open.ts';

const DAY = 86_400_000;

/**
 * Closes an account for some time. Its member hears at once what for, for how long and what they can do
 * about it, as article 17 of the Digital Services Act asks. They can still sign in, take their data and go.
 */
export async function suspend(
  staff: SignedIn,
  memberId: string,
  { ground, cause, explanation, days }: SuspensionWish,
  { database, clock }: ConsoleTools,
): Promise<void> {
  const now = clock.now();
  const until = days === null ? null : new Date(now.getTime() + days * DAY);
  await database.withSystem('Suspend an account', async (tx) => {
    await holdForSuspension(tx, staff, memberId, now);
    if ((await tx.suspension.count({ where: { memberId, ...lastsAt(now) } })) > 0) {
      throw new Refusal('conflict');
    }
    const id = randomUUID();
    const by = staff.member.id;
    const why = { ground, cause, explanation };
    await tx.suspension.createMany({
      data: { id, memberId, ...why, beganAt: now, beganBy: by, until },
    });
    await notify(tx, memberId, 'suspended', now);
    // Last, and before the rest is kept: what cannot be written down does not happen.
    await writeDown(database, staff.member, { action: 'suspended', to: memberId });
  });
}

/** Opens a suspended account before its time. When the time is over it opens by itself. */
export async function liftSuspension(
  staff: SignedIn,
  memberId: string,
  { database, clock }: ConsoleTools,
): Promise<void> {
  const now = clock.now();
  await database.withSystem('Lift a suspension', async (tx) => {
    await holdForSuspension(tx, staff, memberId, now);
    const { count } = await tx.suspension.updateMany({
      where: { memberId, ...lastsAt(now) },
      data: { endedAt: now, endedBy: staff.member.id },
    });
    if (count === 0) throw new Refusal('not_found');
    await notify(tx, memberId, 'suspension_lifted', now);
    await writeDown(database, staff.member, { action: 'suspension_lifted', to: memberId });
  });
}

/** Nobody does it to themselves, and somebody of our team is up to whoever gives the roles. */
async function holdForSuspension(
  tx: SystemTransaction,
  staff: SignedIn,
  memberId: string,
  now: Date,
) {
  await holdOther(tx, staff, memberId, now, (who) => may(who, 'suspend_member'));
  const ofTeam = { memberId, endedAt: null, role: { in: [...STAFF] } };
  if ((await tx.roleGrant.count({ where: ofTeam })) > 0) {
    await mustBeAllowed(tx, staff, now, (who) => may(who, 'appoint'));
  }
}
