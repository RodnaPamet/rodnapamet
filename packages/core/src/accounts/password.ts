import { Refusal } from '@rodnapamet/contracts';
import { emit, type SystemTransaction } from '@rodnapamet/db';
import { isGuessable } from '@rodnapamet/domain';
import { note } from '../audit.ts';
import common from '../../data/common-passwords.json' with { type: 'json' };

/** Those that programs try first, as far as our own rules do not refuse them anyway. */
const COMMON: ReadonlySet<string> = new Set(common.split(' '));

/** Refuses a new password that others would soon find. The contract looks after its length. */
export function refuseEasy(password: string, email: string): void {
  if (COMMON.has(password.toLowerCase()) || isGuessable(password, email)) throw wrongPassword();
}

export const wrongPassword = () => new Refusal('bad_request', { fields: ['body.password'] });

/** Gives a member a password, and lets the worker tell them of it. */
export async function setPassword(
  tx: SystemTransaction,
  memberId: string,
  hash: string,
  now: Date,
): Promise<void> {
  const secret = { hash, changedAt: now, toldAt: null };
  await tx.password.upsert({
    where: { memberId },
    create: { memberId, ...secret },
    update: secret,
  });
  await note(tx, 'password_changed', memberId);
  await emit(tx, { name: 'password.changed', about: memberId });
}
