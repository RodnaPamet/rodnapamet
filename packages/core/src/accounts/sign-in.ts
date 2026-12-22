import { Refusal, type Credentials } from '@rodnapamet/contracts';
import { holdMember, type Database } from '@rodnapamet/db';
import type { Clock } from '../clock.ts';
import { enter, entered } from './entrance.ts';
import { isPassword } from './hash.ts';
import type { Device, NewSession } from './session.ts';

export interface SignInTools {
  readonly database: Pick<Database, 'withSystem'>;
  readonly clock: Clock;
}

/**
 * Begins a session for whoever knows the password. A wrong password, an unknown address and an account
 * without a password are the same to the outside: one answer, after the same work.
 */
export async function signIn(
  { email, password }: Credentials,
  device: Device,
  { database, clock }: SignInTools,
): Promise<NewSession> {
  const known = await database.withSystem('Look up who signs in', (tx) =>
    tx.password.findFirst({ where: { member: { email } }, select: { memberId: true, hash: true } }),
  );
  const isRight = await isPassword(password, known?.hash);
  if (!known || !isRight) throw new Refusal('unauthenticated');
  const entrance = await database.withSystem('Sign in', async (tx) => {
    // A new password that is set at this moment comes before us, and then we stop here, or after us, and
    // then it ends our session too.
    await holdMember(tx, { id: known.memberId });
    if ((await tx.password.count({ where: known })) === 0) throw new Refusal('unauthenticated');
    return enter(tx, known.memberId, device, clock.now());
  });
  return entered(entrance);
}
