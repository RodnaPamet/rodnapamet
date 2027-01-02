import {
  eraseMember,
  holdMember,
  type Database,
  type SignedIn,
  type SystemTransaction,
} from '@rodnapamet/db';
import { LEAVING_DAYS, RECOVERY_OPEN_DAYS } from '@rodnapamet/domain';
import type { Clock } from '../clock.ts';
import { refuseStale } from './fresh.ts';
import { notify } from './notices.ts';
import { hold } from './own-account.ts';

const DAY = 86_400_000;
/** How many accounts go in one round. The next round begins at once if there are more. */
const MOST_AT_ONCE = 100;

export interface DepartureTools {
  readonly database: Pick<Database, 'withSystem'>;
  readonly clock: Clock;
}

/**
 * A member wants their account to go. It stays as it is for two weeks more, because they may think again,
 * and because it may be somebody else who asks. Whoever asks twice does not wait longer, and can decide anew
 * whether the items that everybody sees stay without them.
 */
export const leave = (
  { member: { id: memberId }, session }: SignedIn,
  { itemsStay }: { readonly itemsStay: boolean },
  { database, clock }: DepartureTools,
): Promise<void> =>
  database.withSystem('Note that a member leaves us', async (tx) => {
    const now = clock.now();
    await hold(tx, memberId);
    await refuseStale(tx, session, now);
    // Whoever signs in and asks for this has not died, so the family gets nothing of it.
    await tx.departure.deleteMany({ where: { memberId, requestId: { not: null } } });
    await begin(tx, { memberId, requestId: null }, now);
    await tx.departure.updateMany({ where: { memberId }, data: { itemsStay } });
  });

/**
 * The account of a held member goes in two weeks, because they want it or because the family has told us
 * with this request that they have died. The member hears of it, and can object until the end.
 */
export async function begin(
  tx: SystemTransaction,
  { memberId, requestId }: { readonly memberId: string; readonly requestId: string | null },
  now: Date,
): Promise<void> {
  const data = { memberId, requestId, dueAt: new Date(now.getTime() + LEAVING_DAYS * DAY) };
  const { count } = await tx.departure.createMany({ data, skipDuplicates: true });
  if (count > 0) await notify(tx, memberId, requestId ? 'death_reported' : 'leaving', now);
}

/** The member has thought again. As long as the account is there, this is never too late. */
export const stay = (
  { member: { id } }: SignedIn,
  { database, clock }: DepartureTools,
): Promise<void> =>
  database.withSystem('Note that a member stays after all', async (tx) => {
    await hold(tx, id);
    await keep(tx, id, clock.now());
  });

/** The account of a held member does not go, if it was about to: at all, or because of this request. */
export async function keep(
  tx: SystemTransaction,
  memberId: string,
  now: Date,
  requestId?: string,
): Promise<void> {
  const because = requestId === undefined ? {} : { requestId };
  const { count } = await tx.departure.deleteMany({ where: { memberId, ...because } });
  if (count > 0) await notify(tx, memberId, 'staying', now);
}

/**
 * Whose two weeks are over without an objection. Not as long as our team looks at who an account belongs to:
 * the thief may have asked for this, and an account that is gone can be given back to nobody.
 */
export const isOver = (now: Date) => {
  const goesOn = {
    finishedAt: null,
    droppedAt: null,
    openedAt: { gt: new Date(now.getTime() - RECOVERY_OPEN_DAYS * DAY) },
  };
  return { dueAt: { lte: now }, member: { recoveries: { none: goesOn } } };
};

/** Whose account goes now. After a death not before the family has our answer, and with it their copy. */
const isDue = (now: Date) => ({
  ...isOver(now),
  OR: [{ requestId: null }, { request: { outcome: 'done' as const } }],
});

/**
 * Deletes the accounts whose two weeks are over, each on its own, so that one that cannot be deleted does
 * not keep the others. Answers whether there may be more.
 */
export async function eraseDue({ database, clock }: DepartureTools): Promise<boolean> {
  const where = isDue(clock.now());
  const due = await database.withSystem('Look whose two weeks are over', (tx) =>
    tx.departure.findMany({ where, orderBy: { dueAt: 'asc' }, take: MOST_AT_ONCE }),
  );
  const mistakes: unknown[] = [];
  for (const { memberId } of due) {
    await database
      .withSystem('Delete the account of a member who has left us', async (tx) => {
        const member = await holdMember(tx, { id: memberId });
        // They may have thought again while we waited for them.
        const isStillDue = (await tx.departure.count({ where: { ...where, memberId } })) > 0;
        if (member && isStillDue) await eraseMember(tx, member, clock.now());
      })
      .catch((mistake: unknown) => mistakes.push(mistake));
  }
  const [cause] = mistakes;
  if (cause !== undefined) throw new Error('Not every account could be deleted.', { cause });
  return due.length === MOST_AT_ONCE;
}
