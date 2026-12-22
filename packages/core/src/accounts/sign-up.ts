import { randomUUID } from 'node:crypto';
import { Refusal, type AccountWish, type LinkAndPassword } from '@rodnapamet/contracts';
import { refuseReserved } from './former-contact.ts';
import { hashPassword, isPassword } from './hash.ts';
import { askForProof, openLink, useUp, type AccountTools } from './links.ts';
import { refuseEasy, wrongPassword } from './password.ts';
import { beginSession, type Device, type NewSession } from './session.ts';

/** Nobody has an account before the address is proved with the link in a letter. */
export async function wishForAccount(
  { password, ...wish }: AccountWish,
  tools: AccountTools,
): Promise<void> {
  refuseEasy(password, wish.email);
  const passwordHash = await hashPassword(password);
  await askForProof({ ...wish, purpose: 'new_account', passwordHash }, tools);
}

/**
 * Opens the account and signs in. The password is asked again, because somebody else may have given
 * the address: with the link alone its owner would open an account whose password a stranger knows.
 * Answers with the address too, which the link has proved.
 */
export async function openAccount(
  { token, password }: LinkAndPassword,
  device: Device,
  tools: AccountTools,
): Promise<{ readonly email: string; readonly session: NewSession }> {
  const { id, email, language, passwordHash } = await openLink('new_account', token, tools);
  const hash = passwordHash ?? undefined;
  if (!hash || !(await isPassword(password, hash))) throw wrongPassword();
  const now = tools.clock.now();
  const session = await tools.database.withSystem('Open an account', async (tx) => {
    await useUp(tx, id);
    const memberId = randomUUID();
    const member = { id: memberId, createdAt: now, email, language };
    // Of two letters to one address, the link that is used first opens the account.
    const { count } = await tx.member.createMany({ data: member, skipDuplicates: true });
    if (count === 0) throw new Refusal('not_found');
    await refuseReserved(tx, { email }, memberId, now);
    await tx.password.createMany({ data: { memberId, hash, changedAt: now, toldAt: now } });
    return beginSession(tx, memberId, device, now);
  });
  return { email, session };
}
