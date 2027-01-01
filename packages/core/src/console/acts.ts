import { ACTS_AT_ONCE, type Acts, type ActsWish } from '@rodnapamet/contracts';
import type { SignedIn, SystemTransaction } from '@rodnapamet/db';
import { may, requestNumber } from '@rodnapamet/domain';
import { mustBeAllowed } from '../policies/allowed.ts';
import { namesOfTeam } from './names.ts';
import type { ConsoleTools } from './open.ts';

/**
 * Shows our team what it has done and why, and what happened to accounts, the latest first. That the
 * system did its work is not among it: such entries are for whoever looks for a mistake.
 */
export const listActs = (
  staff: SignedIn,
  { to, by, after }: ActsWish,
  { database, clock }: ConsoleTools,
): Promise<Acts> =>
  database.withSystem('Show our team the record', async (tx) => {
    await mustBeAllowed(tx, staff, clock.now(), (who) => may(who, 'see_audit'));
    const found = await tx.auditEntry.findMany({
      where: {
        action: { not: 'system.work' },
        ...(to !== undefined && { subjectType: 'member', subjectId: to }),
        ...(by !== undefined && { memberId: by }),
      },
      // The program makes the ids, so only the time of the database says what came first.
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      ...(after !== undefined && { cursor: { id: after }, skip: 1 }),
      take: ACTS_AT_ONCE + 1,
    });
    const shown = found.slice(0, ACTS_AT_ONCE);
    const names = await namesOfTeam(
      tx,
      shown.flatMap(({ memberId }) => memberId ?? []),
    );
    const places = await placesOf(
      tx,
      shown.flatMap(({ settlement }) => settlement ?? []),
    );
    const items = await itemsOf(
      tx,
      shown.flatMap(({ subjectType, subjectId }) =>
        subjectType === 'item' && subjectId !== null ? [subjectId] : [],
      ),
    );
    return {
      acts: shown.map(
        ({
          id,
          createdAt,
          action,
          memberId,
          subjectType,
          subjectId,
          requestId,
          settlement,
          purpose,
          reason,
        }) => ({
          id,
          at: createdAt.toISOString(),
          action,
          by: memberId === null ? null : { id: memberId, name: names.get(memberId) ?? null },
          to: subjectType === 'item' ? null : subjectId,
          request: requestId === null ? null : { id: requestId, number: requestNumber(requestId) },
          settlement: places.find((place) => place.id === settlement) ?? null,
          item:
            subjectType === 'item' && subjectId !== null
              ? { id: subjectId, title: items.find(({ id }) => id === subjectId)?.title ?? null }
              : null,
          purpose,
          reason,
        }),
      ),
      next: found.length > shown.length ? (shown.at(-1)?.id ?? null) : null,
    };
  });

const itemsOf = (tx: SystemTransaction, ids: string[]) =>
  tx.archiveItem.findMany({
    where: { id: { in: ids } },
    select: { id: true, title: true },
    take: ACTS_AT_ONCE,
  });

const placesOf = (tx: SystemTransaction, ids: string[]) =>
  tx.settlement.findMany({
    where: { id: { in: ids } },
    select: { id: true, name: true },
    take: ACTS_AT_ONCE,
  });
