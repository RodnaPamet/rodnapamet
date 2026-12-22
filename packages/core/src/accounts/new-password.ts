import type { LinkAndPassword, NewPasswordWish } from '@rodnapamet/contracts';
import { holdMemberOf, takeBack } from './former-contact.ts';
import { hashPassword } from './hash.ts';
import { askForProof, openLink, useUp, type AccountTools } from './links.ts';
import { refuseEasy, setPassword } from './password.ts';

export const wishForPassword = (wish: NewPasswordWish, tools: AccountTools): Promise<void> =>
  askForProof({ ...wish, purpose: 'new_password' }, tools);

/**
 * Whoever knew the old password is signed out everywhere, and so is everybody else. If the address or the
 * telephone was changed in the last days, that is undone too: this is how members get their account back
 * from somebody who has taken it. Answers with the address that the link has proved.
 */
export async function replacePassword(
  { token, password }: LinkAndPassword,
  tools: AccountTools,
): Promise<{ readonly email: string }> {
  const purpose = 'new_password';
  const { id, email } = await openLink(purpose, token, tools);
  refuseEasy(password, email);
  const hash = await hashPassword(password);
  const now = tools.clock.now();
  await tools.database.withSystem('Set a new password', async (tx) => {
    await useUp(tx, id);
    await tx.addressProof.deleteMany({ where: { email, purpose } });
    const member = await holdMemberOf(tx, email, now);
    const memberId = member.id;
    // The password first. Whoever signs in with the old one at this moment waits for us here, and is
    // then refused: see signIn.
    await setPassword(tx, memberId, hash, now);
    await tx.session.deleteMany({ where: { memberId } });
    await tx.contactCode.deleteMany({ where: { memberId } });
    await takeBack(tx, member, email, now);
  });
  return { email };
}
