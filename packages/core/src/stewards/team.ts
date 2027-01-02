import {
  APPLICATIONS_AT_ONCE,
  Refusal,
  type ApplicationDecision,
  type ApplicationsWish,
  type StewardApplications,
} from '@rodnapamet/contracts';
import type { SignedIn, SystemTransaction } from '@rodnapamet/db';
import { may, type Standing } from '@rodnapamet/domain';
import { writeDown } from '../audit.ts';
import { firstOf, mustHavePage, PLACE, placeOf } from '../corrections/page.ts';
import { notify } from '../accounts/notices.ts';
import { end, give } from '../grants.ts';
import { tell } from '../notifications/tell.ts';
import { holdOther, mustBeAllowed } from '../policies/allowed.ts';
import type { StaffTools } from '../staff.ts';

const mayAppoint = (who: Standing | undefined) => may(who, 'appoint_steward');

/** Who wants to look after a settlement, those who wait the longest first. */
export const listApplications = (
  staff: SignedIn,
  { after }: ApplicationsWish,
  { database, clock }: StaffTools,
): Promise<StewardApplications> =>
  database.withSystem('List who wants to become a steward', async (tx) => {
    await mustBeAllowed(tx, staff, clock.now(), mayAppoint);
    const found = await tx.stewardApplication.findMany({
      where: { state: 'waiting' },
      select: {
        ...{ id: true, memberId: true, why: true, shownAs: true, sentAt: true },
        place: { select: PLACE },
      },
      orderBy: [{ sentAt: 'asc' }, { id: 'asc' }],
      ...(after !== undefined && { cursor: { id: after }, skip: 1 }),
      take: APPLICATIONS_AT_ONCE + 1,
    });
    const { shown, next } = firstOf(found, APPLICATIONS_AT_ONCE);
    const stewards = await stewardsIn(
      tx,
      shown.map(({ place }) => place.id),
    );
    return {
      applications: shown.map(({ memberId, place, sentAt, ...application }) => ({
        ...application,
        place: placeOf(place),
        member: memberId,
        isYours: memberId === staff.member.id,
        sentAt: sentAt.toISOString(),
        stewards: stewards.get(place.id) ?? 0,
      })),
      next,
    };
  });

/** How many look after each of these settlements now. */
async function stewardsIn(
  tx: SystemTransaction,
  settlements: string[],
): Promise<ReadonlyMap<string | null, number>> {
  const counted = await tx.roleGrant.groupBy({
    by: ['settlement'],
    where: { role: 'steward', settlement: { in: settlements }, endedAt: null },
    _count: true,
    orderBy: { settlement: 'asc' },
    take: APPLICATIONS_AT_ONCE,
  });
  return new Map(counted.map(({ settlement, _count }) => [settlement, _count]));
}

/**
 * Makes a member the steward of the settlement that they asked for, or says no. Nobody decides about what
 * they asked for themselves.
 */
export const decideApplication = (
  staff: SignedIn,
  id: string,
  decision: ApplicationDecision,
  { database, clock }: StaffTools,
): Promise<void> =>
  database.withSystem('Decide who becomes a steward', async (tx) => {
    const now = clock.now();
    // First, so that nobody else learns whether there is such an application.
    await mustBeAllowed(tx, staff, now, mayAppoint);
    const asked = { where: { id } };
    const whose = await tx.stewardApplication.findUnique({
      ...asked,
      select: { memberId: true },
    });
    if (whose === null) throw new Refusal('not_found');
    await holdOther(tx, staff, whose.memberId, now, mayAppoint);
    // Read now that both accounts are held, because somebody else can have decided meanwhile.
    const { memberId, settlement, state, shownAs } =
      await tx.stewardApplication.findUniqueOrThrow(asked);
    if (state !== 'waiting') throw new Refusal('conflict');
    const isAccepted = decision.decision === 'accept';
    await tx.stewardApplication.update({
      ...asked,
      data: {
        ...{ state: isAccepted ? 'accepted' : 'declined', shownAs: null },
        ...{ decidedAt: now, decidedBy: staff.member.id },
        ...(!isAccepted && { reason: decision.reason }),
      },
    });
    const act = { to: memberId, settlement };
    if (!isAccepted) {
      // Whoever becomes a steward gets a letter about the new right: see give().
      await tell(tx, { memberId, kind: 'steward_declined', about: { settlement } }, now);
      await writeDown(database, staff.member, { action: 'steward_declined', ...act });
      return;
    }
    await mustHavePage(tx, settlement);
    await give(tx, { memberId, role: 'steward', settlement, shownAs }, staff.member.id, now);
    await writeDown(database, staff.member, { action: 'role_given', ...act, reason: 'steward' });
  });

/** Takes a settlement from its steward. It counts no more from the next request on. */
export const dismissSteward = (
  staff: SignedIn,
  { memberId, settlement }: { readonly memberId: string; readonly settlement: string },
  { database, clock }: StaffTools,
): Promise<void> =>
  database.withSystem('Take a settlement from its steward', async (tx) => {
    const now = clock.now();
    await holdOther(tx, staff, memberId, now, mayAppoint);
    const role = { memberId, role: 'steward', settlement } as const;
    if (!(await end(tx, role, staff.member.id, now))) throw new Refusal('not_found');
    await notify(tx, memberId, 'roles_changed', now);
    const act = { to: memberId, settlement, reason: 'steward' };
    await writeDown(database, staff.member, { action: 'role_taken', ...act });
  });
