import { Refusal, type Credentials } from '@rodnapamet/contracts';
import { holdMember, type Database } from '@rodnapamet/db';
import type { Clock } from '../clock.ts';
import { enter, entered } from './entrance.ts';
import { hashPassword, isOldHash, isPassword } from './hash.ts';
import type { Device, NewSession } from './session.ts';

export interface SignInTools {
  readonly database: Pick<Database, 'withSystem'>;
  readonly clock: Clock;
}

/**
 * Begins a session for whoever knows the password. A wrong password, an unknown address and an account
 * without a password are the same to the outside: one answer, after the same work.
 *
 * An account from the old site has the old hash until its owner signs in here for the first time. Only
 * at that moment do we have the password, and can write a hash of our own.
 */
export async function signIn(
  credentials: Credentials,
  device: Device,
  tools: SignInTools,
): Promise<NewSession> {
  const { email, password } = credentials;
  const { database, clock } = tools;
  const known = await database.withSystem('Look up who signs in', (tx) =>
    tx.password.findFirst({ where: { member: { email } }, select: { memberId: true, hash: true } }),
  );
  const isRight = await isPassword(password, known?.hash);
  if (!known || !isRight) throw new Refusal('unauthenticated');
  const newHash = isOldHash(known.hash) ? await hashPassword(password) : undefined;
  const entrance = await database.withSystem('Sign in', async (tx) => {
    // A new password that is set at this moment comes before us, and then we stop here, or after us, and
    // then it ends our session too.
    await holdMember(tx, { id: known.memberId });
    if ((await tx.password.count({ where: known })) === 0) return undefined;
    // The password stays the same, so the day on which it was chosen does too, and nobody gets a letter.
    if (newHash) await tx.password.updateMany({ where: known, data: { hash: newHash } });
    return enter(tx, known.memberId, device, clock.now());
  });
  if (entrance) return entered(entrance);
  // Perhaps the same person is signing in on two devices, and the other one was first to replace the hash.
  if (newHash) return signIn(credentials, device, tools);
  throw new Refusal('unauthenticated');
}
