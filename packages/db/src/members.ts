import { takeBackEverything } from './consents.ts';
import type { SystemTransaction } from './database.ts';
import { emit } from './events.ts';
import { Prisma } from './generated/client.ts';
import { leaveToNobody, NOBODY } from './nobody.ts';

/** Of one member. The old site took an address once, but not always written the same way. */
const MOST_OLD_ACCOUNTS = 1000;

/** With what somebody signs in. */
export type Contact = { readonly email: string } | { readonly phone: string };

export interface HeldMember {
  readonly id: string;
  readonly email: string | null;
  readonly phone: string | null;
  /** When a code last arrived at this telephone. */
  readonly phoneProvedAt: Date;
}

/**
 * Finds a member and holds them until the end of the transaction: whoever else wants to hold them waits,
 * and then finds what we have left. Signing in, changing with what one signs in and taking an account
 * back all begin with this, so that none of them works with what another has just changed.
 */
export async function holdMember(
  tx: SystemTransaction,
  who: { readonly id: string } | Contact,
): Promise<HeldMember | undefined> {
  const [held] = await (tx as Prisma.TransactionClient).$queryRaw<HeldMember[]>`
    SELECT id, email, phone, phone_proved_at AS "phoneProvedAt" FROM member
    WHERE ${isMember(who)} LIMIT 1 FOR NO KEY UPDATE`;
  return held;
}

/**
 * Deletes a held member and everything of theirs. Most of it hangs on the member and goes with them. What
 * was only sent to their address or telephone has to be named here. The proof of what they agreed to
 * stays for a while, under an id that no longer leads to anybody. An account from the old site is named as
 * gone too, so that the next import does not bring it back.
 */
export async function eraseMember(
  tx: SystemTransaction,
  member: HeldMember,
  at: Date,
): Promise<void> {
  const { id, email, phone } = member;
  const leaves = await tx.departure.findUnique({ where: { memberId: id } });
  const itemsStay = leaves?.itemsStay ?? false;
  if (itemsStay) await leaveToNobody(tx, id);
  await takeBackEverything(tx, member, at);
  await tx.idempotencyKey.deleteMany({ where: { memberId: id } });
  await tx.contactMessage.deleteMany({ where: { memberId: id } });
  if (email !== null) {
    await tx.contactMessage.deleteMany({ where: { email } });
    // One that waits for our answer stays, because whoever asks still wants it.
    await tx.dataRequest.deleteMany({
      where: { email, OR: [{ confirmedAt: null }, { closedAt: { not: null } }] },
    });
    // What they said about an item counts, whoever said it.
    await tx.report.updateMany({ where: { email }, data: { name: null, email: null } });
    await tx.addressProof.deleteMany({ where: { email } });
    await tx.identityCode.deleteMany({ where: { email } });
  }
  if (phone !== null) {
    await tx.phoneCode.deleteMany({ where: { phone } });
    await tx.consentSlip.updateMany({ where: { phone }, data: { phone: null } });
  }
  const old = await tx.oldAccount.findMany({
    where: { memberId: id, id: { not: id } },
    select: { id: true },
    take: MOST_OLD_ACCOUNTS,
  });
  await tx.member.delete({ where: { id } });
  const gone = [{ id }, ...old];
  // The list of those who are gone keeps this too, because an older copy of the database does not know it.
  const data = itemsStay ? { itemsTo: NOBODY } : {};
  await emit(tx, ...gone.map(({ id: about }) => ({ name: 'member.erased', about, data }) as const));
}

function isMember(who: { readonly id: string } | Contact): Prisma.Sql {
  if ('id' in who) return Prisma.sql`id = ${who.id}::uuid`;
  return 'email' in who ? Prisma.sql`email = ${who.email}` : Prisma.sql`phone = ${who.phone}`;
}
