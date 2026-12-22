import { Refusal, type LinkAndPassword, type NewPasswordWish } from '@rodnapamet/contracts';
import { emit } from '@rodnapamet/db';
import { hashPassword } from './hash.ts';
import { askForProof, openLink, useUp, type AccountTools } from './links.ts';
import { refuseEasy } from './password.ts';

export const wishForPassword = (wish: NewPasswordWish, tools: AccountTools): Promise<void> =>
  askForProof({ ...wish, purpose: 'new_password' }, tools);

/**
 * Whoever knew the old password is signed out everywhere, and so is everybody else. Answers with the
 * address that the link has proved.
 */
export async function replacePassword(
  { token, password }: LinkAndPassword,
  tools: AccountTools,
): Promise<{ readonly email: string }> {
  const purpose = 'new_password';
  const { id, email } = await openLink(purpose, token, tools);
  refuseEasy(password, email);
  const secret = { hash: await hashPassword(password), changedAt: tools.clock.now(), toldAt: null };
  await tools.database.withSystem('Set a new password', async (tx) => {
    await useUp(tx, id);
    await tx.addressProof.deleteMany({ where: { email, purpose } });
    const member = await tx.member.findUnique({ where: { email }, select: { id: true } });
    if (!member) throw new Refusal('not_found');
    const memberId = member.id;
    // The password first. Whoever signs in with the old one at this moment waits for us here, and is
    // then refused: see signIn.
    await tx.password.upsert({
      where: { memberId },
      create: { memberId, ...secret },
      update: secret,
    });
    await tx.session.deleteMany({ where: { memberId } });
    await emit(tx, { name: 'password.changed', about: memberId });
  });
  return { email };
}
