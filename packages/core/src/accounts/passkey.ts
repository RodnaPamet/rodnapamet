import { Refusal, type PasskeyAnswer, type PasskeyQuestion } from '@rodnapamet/contracts';
import { holdMember } from '@rodnapamet/db';
import { PASSKEY_MINUTES } from '@rodnapamet/domain';
import type { AccountTools } from './links.ts';
import { passkeySite, readShown } from './passkey-proof.ts';
import type { Finished } from './second-step.ts';
import { beginSession, type Device } from './session.ts';
import { challengeFor, whenAsked } from './tokens.ts';

export interface PasskeyTools extends AccountTools {
  /** Passkeys belong to its name, and work nowhere else. */
  readonly siteUrl: string;
}

/** What somebody has to have signed by a passkey. The device itself finds the ones that it has for us. */
export const askPasskey = ({ clock, linkSecret, siteUrl }: PasskeyTools): PasskeyQuestion => ({
  challenge: challengeFor(linkSecret, 'enter', clock.now()),
  rpId: passkeySite(siteUrl).id,
  timeout: PASSKEY_MINUTES * 60_000,
  userVerification: 'required',
});

/**
 * Begins a session for whoever has the device and can open it. Those are two things, so nobody is asked
 * for a code from an app as well.
 */
export async function signInWithPasskey(
  answer: PasskeyAnswer,
  device: Device,
  { database, clock, linkSecret, siteUrl }: PasskeyTools,
): Promise<Finished> {
  const now = clock.now();
  const passkey = await database.withSystem('Look up a passkey', (tx) =>
    tx.passkey.findUnique({
      where: { credential: answer.id },
      select: { id: true, memberId: true, publicKey: true },
    }),
  );
  if (!passkey) throw new Refusal('not_found');
  const { id, memberId, publicKey } = passkey;
  const shown = readShown(answer, publicKey, passkeySite(siteUrl));
  const askedAt = shown && whenAsked(linkSecret, 'enter', shown.challenge, now);
  if (!askedAt) throw new Refusal('bad_request');
  const { counter } = shown;
  return database.withSystem('Sign in with a passkey', async (tx) => {
    const member = await holdMember(tx, { id: memberId });
    // Each question is answered once. A device that counts and goes back is a copy of the right one.
    const last = counter === 0 ? 0 : { lt: counter };
    const { count } = await tx.passkey.updateMany({
      where: { id, askedAt: { lt: askedAt }, counter: last },
      data: { askedAt, counter, usedAt: now },
    });
    if (!member || count === 0) throw new Refusal('bad_request');
    const session = await beginSession(tx, memberId, device, now, { bothSteps: true });
    const contacts = [member.email, member.phone].filter((contact) => contact !== null);
    return { session, contacts };
  });
}
