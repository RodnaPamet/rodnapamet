import { Refusal } from '@rodnapamet/contracts';
import type { SystemTransaction, ViewerTransaction } from '@rodnapamet/db';
import { FRESH_MINUTES } from '@rodnapamet/domain';

type Transaction = ViewerTransaction | SystemTransaction;

/** Until when a session may do what could cost its member the account. */
export async function freshUntil(tx: Transaction, session: string): Promise<Date | undefined> {
  const where = { id: session };
  const found = await tx.session.findUnique({ where, select: { createdAt: true } });
  return found ? new Date(found.createdAt.getTime() + FRESH_MINUTES * 60_000) : undefined;
}

/** Asks for a new sign-in, unless the last one was a few minutes ago. */
export async function refuseStale(tx: Transaction, session: string, now: Date): Promise<void> {
  const until = await freshUntil(tx, session);
  if (!until || until <= now) throw new Refusal('sign_in_again');
}
