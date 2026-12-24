import { ACTS_AT_ONCE, type Acts, type ActsWish } from '@rodnapamet/contracts';
import type { SignedIn, SystemTransaction } from '@rodnapamet/db';
import { may, requestNumber, STAFF } from '@rodnapamet/domain';
import { mustBeAllowed } from '../policies/allowed.ts';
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
    return {
      acts: shown.map(
        ({ id, createdAt, action, memberId, subjectId, requestId, purpose, reason }) => ({
          id,
          at: createdAt.toISOString(),
          action,
          by: memberId === null ? null : { id: memberId, name: names.get(memberId) ?? null },
          to: subjectId,
          request: requestId === null ? null : { id: requestId, number: requestNumber(requestId) },
          purpose,
          reason,
        }),
      ),
      next: found.length > shown.length ? (shown.at(-1)?.id ?? null) : null,
    };
  });

/** Of those who are or were of our team. Everybody else stays a number until somebody opens them. */
async function namesOfTeam(tx: SystemTransaction, ids: readonly string[]) {
  const roles = { some: { role: { in: [...STAFF] } } };
  const found = await tx.profile.findMany({
    where: { memberId: { in: [...new Set(ids)] }, member: { roles } },
    take: ACTS_AT_ONCE,
    select: { memberId: true, name: true },
  });
  return new Map(found.map(({ memberId, name }) => [memberId, name]));
}
