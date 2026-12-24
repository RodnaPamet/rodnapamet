import {
  RECOVERIES_AT_ONCE,
  Refusal,
  type ListedRecoveries,
  type RecoveriesWish,
  type RecoveryApproval,
  type RecoveryWish,
} from '@rodnapamet/contracts';
import type { SignedIn, SystemTransaction } from '@rodnapamet/db';
import { may, recoveryState, type Standing } from '@rodnapamet/domain';
import * as steps from '../accounts/recovery.ts';
import { writeDown, type ActName } from '../audit.ts';
import { holdOther, mustBeAllowed } from '../policies/allowed.ts';
import { namesOfTeam } from './names.ts';
import type { ConsoleTools } from './open.ts';

const isAllowed = (who: Standing | undefined) => may(who, 'recover_account');

/**
 * Shows our team every lost account that it gives back, the oldest first, or those that are over, the
 * latest first. Whoever may do it sees what the others do.
 */
export const listRecoveries = (
  staff: SignedIn,
  { ended, after }: RecoveriesWish,
  { database, clock }: ConsoleTools,
): Promise<ListedRecoveries> =>
  database.withSystem('List the lost accounts for our team', async (tx) => {
    const now = clock.now();
    await mustBeAllowed(tx, staff, now, isAllowed);
    const isOver = ended === 'yes';
    const found = await tx.accountRecovery.findMany({
      where: isOver ? { NOT: steps.GOES_ON } : steps.GOES_ON,
      orderBy: [{ openedAt: isOver ? 'desc' : 'asc' }, { id: 'asc' }],
      ...(after !== undefined && { cursor: { id: after }, skip: 1 }),
      take: RECOVERIES_AT_ONCE + 1,
    });
    const shown = found.slice(0, RECOVERIES_AT_ONCE);
    const names = await namesOfTeam(
      tx,
      shown.flatMap(({ openedBy, approvedBy, finishedBy, droppedBy }) =>
        [openedBy, approvedBy, finishedBy, droppedBy].filter((id) => id !== null),
      ),
    );
    /** What somebody did, or null if nobody has yet. */
    const step = (at: Date | null, id: string | null) =>
      at && id !== null ? { at: at.toISOString(), by: { id, name: names.get(id) ?? null } } : null;
    return {
      recoveries: shown.map((one) => {
        const { state, until } = recoveryState(one, now);
        const approved = step(one.approvedAt, one.approvedBy);
        return {
          id: one.id,
          member: one.memberId,
          isYours: one.memberId === staff.member.id,
          state,
          until: until?.toISOString() ?? null,
          opened: {
            at: one.openedAt.toISOString(),
            by: { id: one.openedBy, name: names.get(one.openedBy) ?? null },
            check: one.openedCheck,
          },
          isOpenedByYou: one.openedBy === staff.member.id,
          objectedAt: one.objectedAt?.toISOString() ?? null,
          approved:
            approved && one.approvedCheck ? { ...approved, check: one.approvedCheck } : null,
          ended: step(one.finishedAt, one.finishedBy) ?? step(one.droppedAt, one.droppedBy),
        };
      }),
      next: found.length > shown.length ? (shown.at(-1)?.id ?? null) : null,
    };
  });

/** Begins to give a lost account back. Its member hears of it wherever we can reach them. */
export const openRecovery = (
  staff: SignedIn,
  memberId: string,
  wish: RecoveryWish,
  tools: ConsoleTools,
): Promise<void> =>
  tools.database.withSystem('Open the recovery of an account', async (tx) => {
    const { check } = wish;
    const contact = wish.by === 'email' ? { email: wish.email } : { phone: wish.phone };
    await actOn(tx, staff, memberId, 'recovery_opened', tools, (by, now) =>
      steps.openRecovery(tx, { memberId, contact, check, by }, now),
    );
  });

/** Agrees as the second one. From then on the member has a week to say no. */
export const approveRecovery = (
  staff: SignedIn,
  id: string,
  { check, knowsObjection }: RecoveryApproval,
  tools: ConsoleTools,
): Promise<void> =>
  tools.database.withSystem('Approve the recovery of an account', async (tx) => {
    await actOn(tx, staff, await whose(tx, id), 'recovery_approved', tools, (by, now) =>
      steps.approveRecovery(tx, { id, check, knowsObjection, by }, now),
    );
  });

/** Gives the account back after that week. */
export const finishRecovery = (staff: SignedIn, id: string, tools: ConsoleTools): Promise<void> =>
  tools.database.withSystem('Give an account back', async (tx) => {
    await actOn(tx, staff, await whose(tx, id), 'recovery_finished', tools, (by, now) =>
      steps.finishRecovery(tx, { id, by }, now),
    );
  });

/** Leaves the account as it is. */
export const dropRecovery = (staff: SignedIn, id: string, tools: ConsoleTools): Promise<void> =>
  tools.database.withSystem('Drop the recovery of an account', async (tx) => {
    await actOn(tx, staff, await whose(tx, id), 'recovery_dropped', tools, (by, now) =>
      steps.dropRecovery(tx, { id, by }, now),
    );
  });

async function whose(tx: SystemTransaction, id: string): Promise<string> {
  const found = await tx.accountRecovery.findUnique({ where: { id }, select: { memberId: true } });
  if (!found) throw new Refusal('not_found');
  return found.memberId;
}

/** One step of somebody of our team, if they may take it, and the entry about it. */
async function actOn(
  tx: SystemTransaction,
  staff: SignedIn,
  memberId: string,
  action: ActName,
  { database, clock }: ConsoleTools,
  step: (by: string, now: Date) => Promise<unknown>,
): Promise<void> {
  const now = clock.now();
  await holdOther(tx, staff, memberId, now, isAllowed);
  await step(staff.member.id, now);
  // Last, and before the rest is kept: what cannot be written down does not happen.
  await writeDown(database, staff.member, { action, to: memberId });
}
