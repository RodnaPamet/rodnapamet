import { randomUUID } from 'node:crypto';
import {
  MISSING_AT_ONCE,
  Refusal,
  type MissingPlaceWish,
  type OwnMissingPlaces,
} from '@rodnapamet/contracts';
import { pageOf, type Database } from '@rodnapamet/db';
import { MOST_WAITING_MISSING, wrongOfMissing, type Member } from '@rodnapamet/domain';
import type { Clock } from '../clock.ts';
import { PLACE, placeOf } from '../corrections/page.ts';
import { statusOf, TOLD } from './told.ts';

export interface MissingTools {
  readonly database: Pick<Database, 'withViewer'>;
  readonly clock: Clock;
}

/** Keeps what a member tells of a place that we do not have, until our team decides. */
export const tellOfMissingPlace = (
  member: Member,
  { point, ...wish }: MissingPlaceWish,
  { database, clock }: MissingTools,
): Promise<void> =>
  database.withViewer(member, async (tx) => {
    const neighbour = await pageOf(tx, wish.near);
    const wrong: string[] =
      neighbour === undefined
        ? ['near']
        : wrongOfMissing({ ...wish, point }, neighbour.facts.point);
    if (wrong.length > 0) {
      throw new Refusal('bad_request', { fields: wrong.map((part) => `body.${part}`) });
    }
    // The database shows a member only their own.
    const waiting = await tx.missingPlace.count({ where: { state: 'waiting' } });
    if (waiting >= MOST_WAITING_MISSING) throw new Refusal('rate_limited');
    await tx.missingPlace.createMany({
      data: { id: randomUUID(), memberId: member.id, ...wish, ...point, sentAt: clock.now() },
    });
  });

/** What a member told us of, the latest first, and what became of it. */
export const listOwnMissingPlaces = (
  member: Member,
  { database }: Pick<MissingTools, 'database'>,
): Promise<OwnMissingPlaces> =>
  database.withViewer(member, async (tx) => {
    const found = await tx.missingPlace.findMany({
      select: {
        ...{ ...TOLD, state: true, decidedAt: true, reason: true },
        ...{ neighbour: { select: PLACE }, settlement: { select: PLACE } },
      },
      orderBy: [{ sentAt: 'desc' }, { id: 'desc' }],
      take: MISSING_AT_ONCE,
    });
    return {
      places: found.map(({ neighbour, settlement, status, sentAt, decidedAt, ...place }) => ({
        ...{ ...place, status: statusOf(status), near: placeOf(neighbour) },
        ...{ sentAt: sentAt.toISOString(), decidedAt: decidedAt?.toISOString() ?? null },
        became: settlement && placeOf(settlement),
      })),
    };
  });
