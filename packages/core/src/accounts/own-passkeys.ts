import { Refusal, type NewPasskey, type PasskeyWish } from '@rodnapamet/contracts';
import type { SignedIn } from '@rodnapamet/db';
import { MOST_PASSKEYS, PASSKEY_MINUTES } from '@rodnapamet/domain';
import { randomUUID } from 'node:crypto';
import { refuseStale } from './fresh.ts';
import { notify } from './notices.ts';
import { hold } from './own-account.ts';
import { KEY_KINDS, passkeySite, readMade } from './passkey-proof.ts';
import type { PasskeyTools } from './passkey.ts';
import { challengeFor, whenAsked } from './tokens.ts';

/** What the browser needs to have a passkey made. We keep nothing until it comes back with one. */
export const beginPasskey = (
  { member: { id: memberId }, session }: SignedIn,
  { database, clock, linkSecret, siteUrl }: PasskeyTools,
): Promise<PasskeyWish> =>
  database.withSystem('Begin a passkey', async (tx) => {
    const now = clock.now();
    const { email, phone } = await hold(tx, memberId);
    await refuseStale(tx, session, now);
    const passkeys = await tx.passkey.findMany({
      where: { memberId },
      select: { credential: true },
      take: MOST_PASSKEYS,
    });
    if (passkeys.length === MOST_PASSKEYS) throw new Refusal('conflict');
    const name = email ?? String(phone);
    const type = 'public-key';
    return {
      rp: { id: passkeySite(siteUrl).id, name: 'RodnaPamet' },
      // The device keeps one passkey for each id, and shows the name where there are several.
      user: { id: Buffer.from(memberId).toString('base64url'), name, displayName: name },
      challenge: challengeFor(linkSecret, { memberId, session }, now),
      pubKeyCredParams: KEY_KINDS.map((alg) => ({ type, alg })),
      timeout: PASSKEY_MINUTES * 60_000,
      excludeCredentials: passkeys.map(({ credential }) => ({ type, id: credential })),
      authenticatorSelection: {
        residentKey: 'required',
        requireResidentKey: true,
        userVerification: 'required',
      },
      attestation: 'none',
    };
  });

/** From now on the member gets in with it alone. We tell the member, in case it was somebody else. */
export async function addPasskey(
  { member: { id: memberId }, session }: SignedIn,
  made: NewPasskey,
  device: string,
  { database, clock, linkSecret, siteUrl }: PasskeyTools,
): Promise<void> {
  const now = clock.now();
  const passkey = readMade(made, passkeySite(siteUrl));
  const askedAt = passkey && whenAsked(linkSecret, { memberId, session }, passkey.challenge, now);
  if (!askedAt) throw new Refusal('bad_request');
  const { credential, publicKey } = passkey;
  await database.withSystem('Add a passkey', async (tx) => {
    await hold(tx, memberId);
    if ((await tx.passkey.count({ where: { memberId } })) >= MOST_PASSKEYS) {
      throw new Refusal('conflict');
    }
    const id = randomUUID();
    const { count } = await tx.passkey.createMany({
      data: { id, memberId, credential, publicKey, askedAt, device, createdAt: now },
      skipDuplicates: true,
    });
    if (count === 0) throw new Refusal('conflict');
    await notify(tx, memberId, 'passkey_added', now);
  });
}

/** The device does not hear of it, so it still offers the passkey. Then the answer is "not_found". */
export const removePasskey = (
  { member: { id: memberId }, session }: SignedIn,
  id: string,
  { database, clock }: PasskeyTools,
): Promise<void> =>
  database.withSystem('Remove a passkey', async (tx) => {
    const now = clock.now();
    await hold(tx, memberId);
    await refuseStale(tx, session, now);
    const { count } = await tx.passkey.deleteMany({ where: { id, memberId } });
    if (count === 0) throw new Refusal('not_found');
    await notify(tx, memberId, 'passkey_removed', now);
  });
