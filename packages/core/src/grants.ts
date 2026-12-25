import { randomUUID } from 'node:crypto';
import type { SystemTransaction } from '@rodnapamet/db';
import type { Role } from '@rodnapamet/domain';
import { notify } from './accounts/notices.ts';

/** A role and whose it is. A steward has it for one settlement, everybody else for none. */
export type Grant = { readonly memberId: string } & (
  | { readonly role: 'steward'; readonly settlement: string; readonly shownAs: string | null }
  | { readonly role: Exclude<Role, 'steward'>; readonly settlement: null }
);

/** Which grant is meant. */
type Named = Pick<Grant, 'memberId' | 'role' | 'settlement'>;

/**
 * Ends a role, and answers whether there was one. The name that a steward had on the page of their
 * settlement goes with it.
 */
export async function end(
  tx: SystemTransaction,
  { memberId, role, settlement }: Named,
  by: string | null,
  now: Date,
): Promise<boolean> {
  const { count } = await tx.roleGrant.updateMany({
    where: { memberId, role, settlement, endedAt: null },
    data: { endedAt: now, endedBy: by, shownAs: null },
  });
  return count > 0;
}

/** Gives a role, anew if the member has it already, and tells them of it. */
export async function give(
  tx: SystemTransaction,
  { memberId, ...grant }: Grant,
  by: string | null,
  now: Date,
): Promise<void> {
  await end(tx, { memberId, ...grant }, by, now);
  await tx.roleGrant.createMany({
    data: { id: randomUUID(), memberId, ...grant, grantedAt: now, grantedBy: by },
  });
  await notify(tx, memberId, 'roles_changed', now);
}
