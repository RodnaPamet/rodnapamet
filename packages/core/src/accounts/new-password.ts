import type { LinkAndPassword, NewPasswordWish } from '@rodnapamet/contracts';
import { TAKE_BACK_DAYS } from '@rodnapamet/domain';
import { keep } from './departure.ts';
import { holdMemberOf, takeBack } from './former-contact.ts';
import { hashPassword } from './hash.ts';
import { askForProof, openLink, useUp, type AccountTools } from './links.ts';
import { refuseEasy, setPassword } from './password.ts';

export const wishForPassword = (wish: NewPasswordWish, tools: AccountTools): Promise<void> =>
  askForProof({ ...wish, purpose: 'new_password' }, tools);

/**
 * Whoever knew the old password is signed out everywhere, and so is everybody else. If the address or the
 * telephone was changed in the last days, that is undone too: this is how members get their account back
 * from somebody who has taken it. An authenticator app and passkeys that were added in these days go too:
 * the app would shut the member out, and a passkey would let the other one in. Older ones stay: whoever
 * has the mailbox does not get past the app. An account that was about to be deleted stays, because the
 * other one may have asked for that. Answers with the address that the link has proved.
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
    await setPassword(tx, memberId, hash, now);
    await tx.session.deleteMany({ where: { memberId } });
    await tx.contactCode.deleteMany({ where: { memberId } });
    const lately = { gt: new Date(now.getTime() - TAKE_BACK_DAYS * 86_400_000) };
    await tx.authenticator.deleteMany({
      where: { memberId, OR: [{ confirmedAt: null }, { confirmedAt: lately }] },
    });
    await tx.passkey.deleteMany({ where: { memberId, createdAt: lately } });
    await takeBack(tx, member, email, now);
    await keep(tx, memberId, now);
  });
  return { email };
}
