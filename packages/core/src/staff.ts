import { randomUUID } from 'node:crypto';
import { emailAddress, Refusal } from '@rodnapamet/contracts';
import { holdMember, type Database, type SignedIn, type SystemTransaction } from '@rodnapamet/db';
import { bulgarianMobile, may, STAFF, type Role } from '@rodnapamet/domain';
import { notify } from './accounts/notices.ts';
import { note, writeDown } from './audit.ts';
import type { Clock } from './clock.ts';
import { holdOther } from './policies/allowed.ts';

export interface StaffTools {
  readonly database: Pick<Database, 'withSystem' | 'withViewer'>;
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
    await holdOther(tx, admin, wanted.memberId, now, (who) => may(who, 'appoint'));
    if (STAFF.includes(wanted.role) && !(await hasApp(tx, wanted.memberId))) {
      throw new Refusal('conflict');
    }
    await give(tx, wanted, admin.member.id, now);
    const { memberId, role } = wanted;
    await writeDown(database, admin.member, { action: 'role_given', to: memberId, reason: role });
  });

/** Takes a role away. It counts no more from the next request on. */
export const dismiss = (
  admin: SignedIn,
  { memberId, role, settlement }: RoleOfMember,
  { database, clock }: StaffTools,
): Promise<void> =>
  database.withSystem('Take a role away', async (tx) => {
    const now = clock.now();
    await holdOther(tx, admin, memberId, now, (who) => may(who, 'appoint'));
    const { count } = await tx.roleGrant.updateMany({
      where: { memberId, role, settlement, endedAt: null },
      data: { endedAt: now, endedBy: admin.member.id },
    });
    if (count === 0) throw new Refusal('not_found');
    await notify(tx, memberId, 'roles_changed', now);
    await writeDown(database, admin.member, { action: 'role_taken', to: memberId, reason: role });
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
    await note(tx, 'roles_changed', member.id);
    return 'done';
  });

/**
 * Signs a member out on every device, and answers how many there were. From the server, for whoever has
 * lost a telephone and cannot get in, or when we see that somebody else is in there.
 */
export const signMemberOut = (
  contact: string,
  { database }: Pick<StaffTools, 'database'>,
): Promise<number | undefined> =>
  database.withSystem('Sign a member out everywhere from the server', async (tx) => {
    const email = emailAddress().safeParse(contact).data;
    const phone = bulgarianMobile(contact);
    const whose = email === undefined ? phone !== undefined && { phone } : { email };
    const member = whose ? await holdMember(tx, whose) : undefined;
    if (!member) return undefined;
    const theirs = { where: { memberId: member.id } };
    await tx.halfSession.deleteMany(theirs);
    const { count } = await tx.session.deleteMany(theirs);
    await note(tx, 'signed_out', member.id);
    return count;
  });

/** Signs everybody out, as when a copy of the site or its keys may have come into wrong hands. */
export const signEverybodyOut = ({ database }: Pick<StaffTools, 'database'>): Promise<number> =>
  database.withSystem('Sign everybody out from the server', async (tx) => {
    await tx.halfSession.deleteMany();
    return (await tx.session.deleteMany()).count;
  });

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
  await notify(tx, memberId, 'roles_changed', now);
}
