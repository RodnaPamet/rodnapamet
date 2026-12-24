import { randomUUID } from 'node:crypto';
import { emailAddress, Refusal } from '@rodnapamet/contracts';
import { holdMember, type Database, type SignedIn, type SystemTransaction } from '@rodnapamet/db';
import { may, STAFF, type Role } from '@rodnapamet/domain';
import type { Clock } from './clock.ts';
import { mustBeAllowed } from './policies/allowed.ts';

export interface StaffTools {
  readonly database: Pick<Database, 'withSystem'>;
  readonly clock: Clock;
}

/** A role and whose it is. A steward has it for one settlement, everybody else for none. */
export type RoleOfMember = { readonly memberId: string } & (
  | { readonly role: 'steward'; readonly settlement: string }
  | { readonly role: Exclude<Role, 'steward'>; readonly settlement: null }
);

/**
 * Gives a role. If the member has it already, it begins anew: that is how somebody of our team gets
 * theirs back after they changed the app for the second step.
 */
export const appoint = (
  admin: SignedIn,
  wanted: RoleOfMember,
  { database, clock }: StaffTools,
): Promise<void> =>
  database.withSystem('Give a role', async (tx) => {
    const now = clock.now();
    await holdBoth(tx, admin, wanted.memberId, now);
    if (STAFF.includes(wanted.role) && !(await hasApp(tx, wanted.memberId))) {
      throw new Refusal('conflict');
    }
    await give(tx, wanted, admin.member.id, now);
  });

/** Takes a role away. It counts no more from the next request on. */
export const dismiss = (
  admin: SignedIn,
  { memberId, role, settlement }: RoleOfMember,
  { database, clock }: StaffTools,
): Promise<void> =>
  database.withSystem('Take a role away', async (tx) => {
    const now = clock.now();
    await holdBoth(tx, admin, memberId, now);
    const { count } = await tx.roleGrant.updateMany({
      where: { memberId, role, settlement, endedAt: null },
      data: { endedAt: now, endedBy: admin.member.id },
    });
    if (count === 0) throw new Refusal('not_found');
  });

/** For whoever has the server in their hands. Without this there could never be a first admin. */
export const makeAdmin = (
  address: string,
  { database, clock }: StaffTools,
): Promise<'done' | 'nobody' | 'no_app'> =>
  database.withSystem('Make somebody an admin from the server', async (tx) => {
    const email = emailAddress().safeParse(address).data;
    const member = email === undefined ? undefined : await holdMember(tx, { email });
    if (!member) return 'nobody';
    if (!(await hasApp(tx, member.id))) return 'no_app';
    await give(tx, { memberId: member.id, role: 'admin', settlement: null }, null, clock.now());
    return 'done';
  });

/**
 * Makes sure that an admin asks, about somebody else. Two admins who take the role from each other at
 * the same moment wait here for one another, so there is always one left.
 */
async function holdBoth(tx: SystemTransaction, admin: SignedIn, memberId: string, now: Date) {
  const { id } = admin.member;
  let isThere = false;
  for (const either of [id, memberId].toSorted()) {
    const held = await holdMember(tx, { id: either });
    if (held?.id === memberId) isThere = true;
  }
  await mustBeAllowed(tx, admin, now, (who) => memberId !== id && may(who, 'appoint'));
  if (!isThere) throw new Refusal('not_found');
}

const hasApp = async (tx: SystemTransaction, memberId: string) =>
  (await tx.authenticator.count({ where: { memberId, confirmedAt: { not: null } } })) > 0;

async function give(
  tx: SystemTransaction,
  { memberId, role, settlement }: RoleOfMember,
  by: string | null,
  now: Date,
) {
  await tx.roleGrant.updateMany({
    where: { memberId, role, settlement, endedAt: null },
    data: { endedAt: now, endedBy: by },
  });
  await tx.roleGrant.createMany({
    data: { id: randomUUID(), memberId, role, settlement, grantedAt: now, grantedBy: by },
  });
}
