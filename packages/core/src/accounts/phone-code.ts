import { randomUUID } from 'node:crypto';
import { Refusal, type CodeWish, type PhoneCode } from '@rodnapamet/contracts';
import { emit, type SystemTransaction } from '@rodnapamet/db';
import { CODE_MINUTES, NUMBER_DAYS, VISITOR } from '@rodnapamet/domain';
import { giveUpNumber, holdOwner } from './former-contact.ts';
import type { AccountTools } from './links.ts';
import { enter, entered } from './entrance.ts';
import type { Device, NewSession } from './session.ts';
import { isCodeFor } from './tokens.ts';

/** How often one may be typed, wrong or right. */
export const MOST_TRIES = 5;

/** Since when a code has to be asked for, so that it still works. */
export const liveSince = (now: Date) => new Date(now.getTime() - CODE_MINUTES * 60_000);

/**
 * Counts a try of a code that still works. Do it before you look whether it is right, and keep it
 * whatever comes after. So a hundred tries at the same moment are not more than five.
 */
export const oneTry = (id: string, now: Date) => ({
  where: { id, createdAt: { gt: liveSince(now) }, tries: { lt: MOST_TRIES } },
  data: { tries: { increment: 1 } },
});

/** Keeps that somebody waits for a code. The worker sends it. */
export const wishForCode = (
  { id, phone, language }: CodeWish,
  { database, clock }: AccountTools,
): Promise<void> =>
  database.withViewer(VISITOR, async (tx) => {
    const { count } = await tx.phoneCode.createMany({
      data: { id, phone, language, createdAt: clock.now() },
      skipDuplicates: true,
    });
    if (count > 0) await emit(tx, { name: 'phone_code.asked', about: id });
  });

/**
 * Signs in whoever has the code. If the number has no account yet, this opens one: there is nothing
 * else to ask, and so nobody has to know beforehand whether they have one.
 */
export async function signInWithCode(
  { id, code, isMine }: PhoneCode,
  device: Device,
  { database, clock, linkSecret }: AccountTools,
): Promise<{ readonly phone: string; readonly session: NewSession }> {
  const now = clock.now();
  const call = await database.withSystem('Count a try of a code', async (tx) => {
    const { count } = await tx.phoneCode.updateMany(oneTry(id, now));
    return count === 0 ? null : tx.phoneCode.findUnique({ where: { id } });
  });
  if (!call) throw new Refusal('not_found');
  if (!isCodeFor(linkSecret, call, code)) {
    throw new Refusal('bad_request', { fields: ['body.code'] });
  }

  const { phone } = call;
  const entrance = await database.withSystem('Sign in with a telephone', async (tx) => {
    // Every code works once, also when it is used twice in the same moment.
    const { count } = await tx.phoneCode.deleteMany({ where: { id } });
    if (count === 0) throw new Refusal('not_found');
    return enter(tx, await memberWith(tx, call, isMine, now), device, now);
  });
  return { phone, session: entered(entrance) };
}

/**
 * The member with this number, or a new one. If the last code went there long ago, the number may belong
 * to somebody else by now. Then we ask whose account it is, and believe those who say that it is not
 * theirs. Whoever says that it is has to sign in with the address of the account, if it has one.
 */
async function memberWith(
  tx: SystemTransaction,
  { phone, language }: Pick<CodeWish, 'phone' | 'language'>,
  isMine: boolean | undefined,
  now: Date,
): Promise<string> {
  const holdOrOpen = async () => {
    await tx.member.createMany({
      data: { id: randomUUID(), createdAt: now, phone, phoneProvedAt: now, language },
      skipDuplicates: true,
    });
    return holdOwner(tx, { phone }, now);
  };
  const member = await holdOrOpen();
  const { id, email, phoneProvedAt } = member;
  const isOld = now.getTime() - phoneProvedAt.getTime() > NUMBER_DAYS * 86_400_000;
  if (isOld && email !== null && isMine !== undefined) {
    if (isMine) throw new Refusal('sign_in_again');
    await giveUpNumber(tx, member, now);
    return (await holdOrOpen()).id;
  }
  // Without its number nobody would get into an account that has no address, so our team has to help.
  if (isOld && !isMine) throw new Refusal('bad_request', { fields: ['body.isMine'] });
  await tx.member.update({ where: { id }, data: { phoneProvedAt: now } });
  return id;
}
