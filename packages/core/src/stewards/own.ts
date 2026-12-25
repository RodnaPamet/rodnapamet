import { randomUUID } from 'node:crypto';
import {
  APPLICATIONS_AT_ONCE,
  Refusal,
  type OwnStewardships,
  type StewardWish,
} from '@rodnapamet/contracts';
import type { Database } from '@rodnapamet/db';
import { may, MOST_WAITING_APPLICATIONS, type Member, type Standing } from '@rodnapamet/domain';
import { writeDown } from '../audit.ts';
import type { Clock } from '../clock.ts';
import { MOST_ROLES } from '../console/roles.ts';
import { mustHavePage, PLACE, placeOf } from '../corrections/page.ts';
import { end } from '../grants.ts';
import type { StaffTools } from '../staff.ts';

export interface StewardTools {
  readonly database: Pick<Database, 'withViewer'>;
  readonly clock: Clock;
}

/** Keeps that a member wants to look after a settlement, until our team decides. */
export const applyForStewardship = (
  member: Member,
  settlement: string,
  { why, shownAs }: StewardWish,
  { database, clock }: StewardTools,
): Promise<void> =>
  database.withViewer(member, async (tx) => {
    await mustHavePage(tx, settlement);
    // The database shows a member only their own.
    const present = await tx.roleGrant.count({
      where: { memberId: member.id, role: 'steward', settlement, endedAt: null },
    });
    if (present > 0) throw new Refusal('conflict');
    const waiting = await tx.stewardApplication.findMany({
      where: { state: 'waiting' },
      select: { settlement: true },
      take: MOST_WAITING_APPLICATIONS,
    });
    const isOther = waiting.every((application) => application.settlement !== settlement);
    if (isOther && waiting.length === MOST_WAITING_APPLICATIONS) throw new Refusal('rate_limited');
    const { count } = await tx.stewardApplication.createMany({
      data: {
        id: randomUUID(),
        memberId: member.id,
        settlement,
        why,
        shownAs,
        sentAt: clock.now(),
      },
      // One that waits for the same settlement stays as it is.
      skipDuplicates: true,
    });
    if (count === 0) throw new Refusal('conflict');
  });

/** What a member looks after, and what became of what they asked for, the latest first. */
export const listOwnStewardships = (
  member: Member,
  standing: Standing,
  { database }: Pick<StewardTools, 'database'>,
): Promise<OwnStewardships> =>
  database.withViewer(member, async (tx) => {
    const grants = await tx.roleGrant.findMany({
      where: { role: 'steward', endedAt: null },
      select: { id: true, grantedAt: true, shownAs: true, lookedAfter: { select: PLACE } },
      orderBy: [{ grantedAt: 'asc' }, { id: 'asc' }],
      take: MOST_ROLES,
    });
    const applications = await tx.stewardApplication.findMany({
      select: {
        ...{ id: true, sentAt: true, state: true, decidedAt: true, reason: true },
        place: { select: PLACE },
      },
      orderBy: [{ sentAt: 'desc' }, { id: 'desc' }],
      take: APPLICATIONS_AT_ONCE,
    });
    return {
      mayApply: may(standing, 'become_steward'),
      stewardships: grants.flatMap(({ id, grantedAt, shownAs, lookedAfter }) =>
        lookedAfter === null
          ? []
          : [{ id, place: placeOf(lookedAfter), since: grantedAt.toISOString(), shownAs }],
      ),
      applications: applications.map(({ place, sentAt, decidedAt, ...application }) => ({
        ...application,
        place: placeOf(place),
        sentAt: sentAt.toISOString(),
        decidedAt: decidedAt?.toISOString() ?? null,
      })),
    };
  });

/** Takes the name of a steward off the page of their settlement. They stay its steward. */
export const hideName = (
  member: Member,
  id: string,
  { database }: Pick<StaffTools, 'database'>,
): Promise<void> =>
  database.withSystem('Take the name of a steward off a page', async (tx) => {
    const { count } = await tx.roleGrant.updateMany({
      where: { id, memberId: member.id, role: 'steward', endedAt: null },
      data: { shownAs: null },
    });
    if (count === 0) throw new Refusal('not_found');
  });

/** For a steward who no longer wants to be one. Whoever asks again begins anew. */
export const stepDown = (
  member: Member,
  id: string,
  { database, clock }: StaffTools,
): Promise<void> =>
  database.withSystem('A steward steps down', async (tx) => {
    const grant = await tx.roleGrant.findUnique({ where: { id } });
    const settlement = grant?.memberId === member.id ? grant.settlement : null;
    // Whoever asks about the role of somebody else does not learn whether there is one.
    if (settlement === null) throw new Refusal('not_found');
    const role = { memberId: member.id, role: 'steward', settlement } as const;
    if (!(await end(tx, role, member.id, clock.now()))) throw new Refusal('not_found');
    await writeDown(database, member, { action: 'steward_left', settlement });
  });
