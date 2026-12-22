import type { SystemTransaction } from './database.ts';
import { Prisma } from './generated/client.ts';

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

function isMember(who: { readonly id: string } | Contact): Prisma.Sql {
  if ('id' in who) return Prisma.sql`id = ${who.id}::uuid`;
  return 'email' in who ? Prisma.sql`email = ${who.email}` : Prisma.sql`phone = ${who.phone}`;
}
