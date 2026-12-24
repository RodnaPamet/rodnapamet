import { randomUUID } from 'node:crypto';
import { Refusal, type CodeWish, type PhoneCode } from '@rodnapamet/contracts';
import { emit, type SystemTransaction } from '@rodnapamet/db';
import { CODE_MINUTES, isSameName, NUMBER_DAYS, VISITOR } from '@rodnapamet/domain';
import { giveUpNumber, holdOwner, provedNumber } from './former-contact.ts';
import type { AccountTools } from './links.ts';
import { enter, entered } from './entrance.ts';
import type { Device, NewSession } from './session.ts';
import { isCodeFor } from './tokens.ts';

/** How often one may be typed, wrong or right. */
export const MOST_TRIES = 5;

/** How many wrong names somebody with an old number may give, over all codes. Then our team has to help. */
export const MOST_NAMES = 5;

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

/** The last code has to have arrived since then. Before that, the number may have gone to somebody else. */
const knownSince = (now: Date) => new Date(now.getTime() - NUMBER_DAYS * 86_400_000);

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
  { id, code, isMine, name }: PhoneCode,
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
    throw wrong('code');
  }

  const { phone } = call;
  if (isMine && name !== undefined) {
    // Counted before we look whether it is right, as with the code. A sign-in begins again with none.
    await database.withSystem('Count a name for an old number', (tx) =>
      tx.member.updateMany({
        where: { phone, email: null, phoneProvedAt: { lt: knownSince(now) } },
        data: { wrongNames: { increment: 1 } },
      }),
    );
  }
  const entrance = await database.withSystem('Sign in with a telephone', async (tx) => {
    // Every code works once, also when it is used twice in the same moment.
    const { count } = await tx.phoneCode.deleteMany({ where: { id } });
    if (count === 0) throw new Refusal('not_found');
    return enter(tx, await memberWith(tx, call, { isMine, name }, now), device, now);
  });
  return { phone, session: entered(entrance) };
}

/**
 * The member with this number, or a new one. If the last code went there long ago, the number may belong
 * to somebody else by now. Then we ask whose account it is, and believe those who say that it is not
 * theirs. Whoever says that it is has to sign in with the address of the account, or to know the name in
 * the profile if there is no address.
 */
async function memberWith(
  tx: SystemTransaction,
  { phone, language }: Pick<CodeWish, 'phone' | 'language'>,
  { isMine, name }: Pick<PhoneCode, 'isMine' | 'name'>,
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
  if (phoneProvedAt < knownSince(now)) {
    if (isMine === undefined) throw wrong('isMine');
    if (email !== null) {
      if (isMine) throw new Refusal('sign_in_again');
      await giveUpNumber(tx, member, now);
      return (await holdOrOpen()).id;
    }
    // Without its number nobody would get into an account that has no address, so our team has to help.
    if (!isMine) throw wrong('isMine');
    await refuseStranger(tx, id, name);
  }
  await tx.member.update({ where: { id }, data: provedNumber(now) });
  return id;
}

/** Lets nobody pass who does not know the name in the profile. Without a profile there is nothing to guard. */
async function refuseStranger(tx: SystemTransaction, id: string, name: string | undefined) {
  const { wrongNames, profile } = await tx.member.findUniqueOrThrow({
    where: { id },
    select: { wrongNames: true, profile: { select: { name: true } } },
  });
  if (!profile) return;
  const isOver = name === undefined ? wrongNames >= MOST_NAMES : wrongNames > MOST_NAMES;
  if (isOver) throw new Refusal('rate_limited');
  if (name === undefined || !isSameName(name, profile.name)) throw wrong('name');
}

const wrong = (field: keyof PhoneCode) => new Refusal('bad_request', { fields: [`body.${field}`] });
