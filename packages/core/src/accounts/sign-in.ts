import { Refusal, type Credentials } from '@rodnapamet/contracts';
import type { Database } from '@rodnapamet/db';
import type { Clock } from '../clock.ts';
import { isPassword } from './hash.ts';
import { beginSession, type Device, type NewSession } from './session.ts';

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
  return database.withSystem('Sign in', async (tx) => {
    // Changes nothing, but holds the password: a new one that is set at this moment comes before us,
    // and then we stop here, or after us, and then it ends our session too.
    const { count } = await tx.password.updateMany({ where: known, data: { hash: known.hash } });
    if (count === 0) throw new Refusal('unauthenticated');
    return beginSession(tx, known.memberId, device, clock.now());
  });
}
