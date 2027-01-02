import {
  Refusal,
  type ContactCode,
  type ContactKind,
  type ContactWish,
  type OwnAccount,
} from '@rodnapamet/contracts';
import {
  emit,
  holdMember,
  itemsThatMayStay,
  type SignedIn,
  type SystemTransaction,
} from '@rodnapamet/db';
import { MOST_PASSKEYS } from '@rodnapamet/domain';
import { dropContact, replaceContact } from './former-contact.ts';
import { freshUntil, refuseStale } from './fresh.ts';
import { hashPassword } from './hash.ts';
import type { AccountTools } from './links.ts';
import { refuseEasy, setPassword } from './password.ts';
import { oneTry } from './phone-code.ts';
import { isCodeFor } from './tokens.ts';

/** With what the member signs in, and until when this device may change it. */
export const accountOf = (
  { member, session }: SignedIn,
  { database, clock }: AccountTools,
): Promise<OwnAccount> =>
  database.withViewer(member, async (tx) => {
    const { id } = member;
    const contacts = await tx.member.findUniqueOrThrow({
      where: { id },
      select: { email: true, phone: true },
    });
    const passwords = await tx.password.count({ where: { memberId: id } });
    const until = await freshUntil(tx, session);
    const app = await tx.authenticator.findUnique({
      where: { memberId: id },
      select: { confirmedAt: true },
    });
    // Only this column, because members may not read what stands for a code.
    const { memberId: recoveryCodesLeft } = await tx.recoveryCode.count({
      where: { memberId: id },
      select: { memberId: true },
    });
    const since = app?.confirmedAt?.toISOString();
    const passkeys = await tx.passkey.findMany({
      where: { memberId: id },
      orderBy: { createdAt: 'desc' },
      take: MOST_PASSKEYS,
      select: { id: true, device: true, createdAt: true, usedAt: true },
    });
    const departure = await tx.departure.findUnique({ where: { memberId: id } });
    return {
      ...contacts,
      hasPassword: passwords > 0,
      canChangeUntil: until && until > clock.now() ? until.toISOString() : null,
      secondStep: since === undefined ? null : { since, recoveryCodesLeft },
      passkeys: passkeys.map(({ createdAt, usedAt, ...passkey }) => ({
        ...passkey,
        since: createdAt.toISOString(),
        lastUsedAt: usedAt?.toISOString() ?? null,
      })),
      leavesAt: departure?.dueAt.toISOString() ?? null,
      itemsStay: departure?.itemsStay ?? false,
      itemsThatMayStay: await itemsThatMayStay(tx, id),
    };
  });

/** Keeps that a member waits for a code from another address or telephone. The worker sends it. */
export const wishForContact = (
  { member, session }: SignedIn,
  wish: ContactWish,
  { database, clock }: AccountTools,
): Promise<void> =>
  database.withViewer(member, async (tx) => {
    const now = clock.now();
    await refuseStale(tx, session, now);
    const { id } = wish;
    const contact = wish.kind === 'email' ? { email: wish.email } : { phone: wish.phone };
    const { count } = await tx.contactCode.createMany({
      data: { id, memberId: member.id, createdAt: now, ...contact },
      skipDuplicates: true,
    });
    if (count > 0) await emit(tx, { name: 'contact_code.asked', about: id });
  });

/**
 * Whoever has the code has the address too, so from now on the member signs in with it. The session may
 * have grown old meanwhile: it was new when the member asked for the code, a few minutes ago.
 */
export async function changeContact(
  { member: { id: memberId } }: SignedIn,
  { id, code }: ContactCode,
  { database, clock, linkSecret }: AccountTools,
): Promise<void> {
  const now = clock.now();
  const call = await database.withSystem('Count a try of a code for an address', async (tx) => {
    const { where, data } = oneTry(id, now);
    const { count } = await tx.contactCode.updateMany({ where: { ...where, memberId }, data });
    return count === 0 ? null : tx.contactCode.findUnique({ where: { id } });
  });
  if (!call) throw new Refusal('not_found');
  if (!isCodeFor(linkSecret, call, code)) {
    throw new Refusal('bad_request', { fields: ['body.code'] });
  }
  const contact = call.email === null ? { phone: String(call.phone) } : { email: call.email };
  await database.withSystem('Change with what a member signs in', async (tx) => {
    const before = await hold(tx, memberId);
    // Every code works once. It is also gone if the account has been taken back meanwhile.
    const { count } = await tx.contactCode.deleteMany({ where: { id } });
    if (count === 0) throw new Refusal('not_found');
    await replaceContact(tx, before, contact, now);
  });
}

/** Without an address there is no password either, and no letter with which to choose another. */
export const removeContact = (
  { member, session }: SignedIn,
  kind: ContactKind,
  { database, clock }: AccountTools,
): Promise<void> =>
  database.withSystem('Remove with what a member signs in', async (tx) => {
    const now = clock.now();
    const before = await hold(tx, member.id);
    await refuseStale(tx, session, now);
    if (kind === 'email') await tx.password.deleteMany({ where: { memberId: member.id } });
    await dropContact(tx, before, kind, now);
  });

/** Signs the other devices out, in case somebody else knows the old password. */
export async function changePassword(
  { member: { id: memberId }, session }: SignedIn,
  password: string,
  { database, clock }: AccountTools,
): Promise<void> {
  const hash = await hashPassword(password);
  const now = clock.now();
  await database.withSystem('Change a password', async (tx) => {
    const { email } = await hold(tx, memberId);
    await refuseStale(tx, session, now);
    if (email === null) throw new Refusal('conflict');
    refuseEasy(password, email);
    await setPassword(tx, memberId, hash, now);
    await tx.session.deleteMany({ where: { memberId, id: { not: session } } });
  });
}

export async function hold(tx: SystemTransaction, id: string) {
  const member = await holdMember(tx, { id });
  if (!member) throw new Refusal('not_found');
  return member;
}
