import {
  Refusal,
  type AboutMember,
  type OwnProfile,
  type ProfileOutcome,
} from '@rodnapamet/contracts';
import { holdMember, type Database, type SignedIn, type ViewerTransaction } from '@rodnapamet/db';
import { admissionOf, ageOf, dayInBulgaria, type Member } from '@rodnapamet/domain';
import type { Clock } from '../clock.ts';
import { suspensionOf } from '../suspension.ts';
import { begin } from './departure.ts';
import { readSessions } from './session.ts';

export interface ProfileTools {
  readonly database: Pick<Database, 'withViewer' | 'withSystem'>;
  readonly clock: Clock;
}

/** What members have told us about themselves, and where their profile is open. Their roles are read with the session. */
export const profileOf = (
  { member, session }: SignedIn,
  { database, clock }: ProfileTools,
): Promise<Omit<OwnProfile, 'roles'>> =>
  database.withViewer(member, async (tx) => {
    const now = clock.now();
    const kept = await tx.profile.findUnique({
      where: { memberId: member.id },
      select: { name: true, grownUpOn: true },
    });
    const day = kept?.grownUpOn?.toISOString().slice(0, 10) ?? null;
    // The worker clears the day once it has come, but not at midnight.
    const grownUpOn = ageOf({ grownUpOn: day }, dayInBulgaria(now)) === 'young' ? day : null;
    const departure = await tx.departure.findUnique({ where: { memberId: member.id } });
    return {
      profile: kept && { name: kept.name, grownUpOn },
      broughtOver: kept ? null : await oldAccountOf(tx, member.id),
      sessions: await readSessions(tx, session, now),
      leavesAt: departure?.dueAt.toISOString() ?? null,
      suspension: await suspensionOf(tx, member.id, now),
    };
  });

/** The first account that the member had on the old site. If there were two, the one with a name. */
const oldAccountOf = (tx: Pick<ViewerTransaction, 'oldAccount'>, memberId: string) =>
  tx.oldAccount.findFirst({
    where: { memberId },
    select: { name: true },
    orderBy: [{ name: { sort: 'asc', nulls: 'last' } }, { id: 'asc' }],
  });

const FILLED_IN: ProfileOutcome = { outcome: 'filled_in', leavesAt: null };

/**
 * Keeps the name and only as much of the age as we need. Nobody under 14 may have a profile, so for them
 * nothing is kept at all: the account goes with everything in it. Sent again it finds the profile and
 * changes only the name, so an age that somebody has once told us stays as it is.
 *
 * An account from the old site is not gone at once, because it could never be brought over again. It goes
 * like the account of everybody who leaves, so there are two weeks in which a mistyped year can be put right.
 */
export async function fillInProfile(
  { id: memberId }: Member,
  { name, bornOn }: AboutMember,
  { database, clock }: ProfileTools,
): Promise<ProfileOutcome> {
  const now = clock.now();
  const admission = admissionOf(bornOn, dayInBulgaria(now));
  if (admission === 'wrong') throw new Refusal('bad_request', { fields: ['body.bornOn'] });
  return database.withSystem('Fill in a profile', async (tx) => {
    if (!(await holdMember(tx, { id: memberId }))) throw new Refusal('unauthenticated');
    const { count } = await tx.profile.updateMany({ where: { memberId }, data: { name } });
    if (count > 0) return FILLED_IN;
    if (admission === 'too_young') {
      if ((await tx.oldAccount.count({ where: { memberId } })) > 0) {
        await begin(tx, { memberId, requestId: null }, now);
        const { dueAt } = await tx.departure.findUniqueOrThrow({ where: { memberId } });
        return { outcome: 'too_young', leavesAt: dueAt.toISOString() };
      }
      await tx.member.deleteMany({ where: { id: memberId } });
      return { outcome: 'too_young', leavesAt: null };
    }
    const grownUpOn = admission.grownUpOn && new Date(admission.grownUpOn);
    await tx.profile.createMany({ data: { memberId, name, grownUpOn } });
    // Now we know from themselves what they are called.
    await tx.oldAccount.updateMany({ where: { memberId }, data: { name: null } });
    return FILLED_IN;
  });
}

export async function changeName(
  member: Member,
  name: string,
  { database }: ProfileTools,
): Promise<void> {
  const { count } = await database.withViewer(member, (tx) =>
    tx.profile.updateMany({ where: { memberId: member.id }, data: { name } }),
  );
  if (count === 0) throw new Refusal('not_found');
}
