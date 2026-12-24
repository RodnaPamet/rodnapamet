import { randomUUID } from 'node:crypto';
import { Refusal, type ContactKind } from '@rodnapamet/contracts';
import {
  emit,
  holdMember,
  type Contact,
  type HeldMember,
  type SystemTransaction,
} from '@rodnapamet/db';
import { TAKE_BACK_DAYS } from '@rodnapamet/domain';
import { note } from '../audit.ts';

/*
 * With what a member signed in before the last changes. For a few days it still gives the account back
 * to whoever has the old mailbox, and nobody else can open an account with it.
 */

/** What we note about a number when a code has just arrived there. */
export const provedNumber = (now: Date) => ({ phoneProvedAt: now, wrongNames: 0 });

/** Of several changes the first one counts: whoever had the address before a thief is not the thief. */
const claim = (email: string, now: Date) =>
  ({
    where: { email, until: { gt: now } },
    orderBy: { createdAt: 'asc' },
  }) as const;

/** Gives a member another address or telephone in place of the old one. */
export async function replaceContact(
  tx: SystemTransaction,
  before: HeldMember,
  contact: Contact,
  now: Date,
): Promise<void> {
  const { id: memberId, ...current } = before;
  const isAddress = 'email' in contact;
  const data = isAddress ? contact : { ...contact, ...provedNumber(now) };
  if (isAddress ? contact.email === current.email : contact.phone === current.phone) {
    await tx.member.update({ where: { id: memberId }, data });
    return;
  }
  // Two members who add the same one at the same moment both get past this. Then the table stops the
  // second one, who tries again and is refused here.
  if ((await tx.member.count({ where: contact })) > 0) throw new Refusal('conflict');
  await tx.member.update({ where: { id: memberId }, data });
  await refuseReserved(tx, contact, memberId, now);
  const isOld = isAddress && (await isOldAddress(tx, memberId, contact.email, now));
  await remember(tx, before, isAddress ? 'email' : 'phone', { now, isOver: isOld });
}

/** Takes the address or the telephone from a member. The other one stays. */
export async function dropContact(
  tx: SystemTransaction,
  before: HeldMember,
  kind: ContactKind,
  now: Date,
): Promise<void> {
  if (before[kind] === null) return;
  if (before[kind === 'email' ? 'phone' : 'email'] === null) throw new Refusal('conflict');
  await tx.member.update({
    where: { id: before.id },
    data: kind === 'email' ? { email: null } : { phone: null },
  });
  await remember(tx, before, kind, { now, isOver: false });
}

/**
 * Takes a number from a member because somebody else has it now. Only a letter tells them: a text message
 * would reach the new owner.
 */
export async function giveUpNumber(
  tx: SystemTransaction,
  before: HeldMember,
  now: Date,
): Promise<void> {
  await tx.member.update({ where: { id: before.id }, data: { phone: null } });
  await remember(tx, before, 'phone', { now, isOver: true, textedAt: now });
}

/**
 * When members put their old address back, whoever has the one in between must not be able to take the
 * account from them in turn.
 */
async function isOldAddress(tx: SystemTransaction, memberId: string, email: string, now: Date) {
  const { where, orderBy } = claim(email, now);
  const old = await tx.formerContact.findFirst({ where: { ...where, memberId }, orderBy });
  if (!old) return false;
  await tx.formerContact.deleteMany({
    where: { memberId, email: { not: email }, createdAt: { gte: old.createdAt } },
  });
  return true;
}

/** Keeps with what the member signed in before, and lets the worker tell them there. */
async function remember(
  tx: SystemTransaction,
  { id: memberId, email, phone }: Pick<HeldMember, 'id' | 'email' | 'phone'>,
  changed: ContactKind,
  {
    now,
    isOver,
    textedAt = null,
  }: {
    readonly now: Date;
    /** Whether the account must not go back to what stands here. */
    readonly isOver: boolean;
    /** Set it if the telephone has to hear nothing of this. */
    readonly textedAt?: Date | null;
  },
): Promise<void> {
  const id = randomUUID();
  const until = isOver ? now : new Date(now.getTime() + TAKE_BACK_DAYS * 86_400_000);
  await tx.formerContact.create({
    data: { id, createdAt: now, memberId, email, phone, changed, until, textedAt },
  });
  await note(tx, 'contact_changed', memberId);
  await emit(tx, { name: 'contact.changed', about: id });
}

/**
 * Refuses an address or a telephone that another member had until a few days ago. They may take their
 * account back, and need it for that. Call it after you have given it to somebody: a change that comes
 * at the same moment is over by then, and we see it.
 */
export async function refuseReserved(
  tx: SystemTransaction,
  contact: Contact,
  memberId: string,
  now: Date,
): Promise<void> {
  const others = await tx.formerContact.count({
    where: { ...contact, memberId: { not: memberId }, until: { gt: now } },
  });
  if (others > 0) throw new Refusal('conflict');
}

/** Whose address or telephone this is, now that it has been proved and given to whoever had none. */
export async function holdOwner(
  tx: SystemTransaction,
  contact: Contact,
  now: Date,
): Promise<HeldMember> {
  const member = await holdMember(tx, contact);
  // Somebody has changed it a moment ago.
  if (!member) throw new Refusal('conflict');
  await refuseReserved(tx, contact, member.id, now);
  return member;
}

/** The member whose mailbox this is, or was until a few days ago. */
export async function holdMemberOf(
  tx: SystemTransaction,
  email: string,
  now: Date,
): Promise<HeldMember> {
  const old = await tx.formerContact.findFirst(claim(email, now));
  const member = await holdMember(tx, old ? { id: old.memberId } : { email });
  if (!member) throw new Refusal('not_found');
  return member;
}

/**
 * Makes everything as it was when the member still signed in with this address, if somebody has changed
 * it in the last days. The caller has made sure that the mailbox is theirs. What was added since then
 * goes too, because it could be a back door.
 */
export async function takeBack(
  tx: SystemTransaction,
  { id: memberId, ...current }: HeldMember,
  email: string,
  now: Date,
): Promise<void> {
  const { where, orderBy } = claim(email, now);
  const old = await tx.formerContact.findFirst({ where: { ...where, memberId }, orderBy });
  if (!old) {
    // The member may have put another address back while we waited.
    if (current.email !== email) throw new Refusal('not_found');
    return;
  }
  const since = { memberId, createdAt: { gte: old.createdAt } };
  await tx.formerContact.deleteMany({ where: since });
  await tx.outsideIdentity.deleteMany({ where: since });
  const { phone } = old;
  // They had the old telephone when it was changed. When it was last proved, nobody knows any more.
  const phoneProvedAt = current.phone === phone ? current.phoneProvedAt : old.createdAt;
  await tx.member.update({ where: { id: memberId }, data: { email, phone, phoneProvedAt } });
  const dropped = {
    id: memberId,
    email: current.email === email ? null : current.email,
    phone: current.phone === phone ? null : current.phone,
  };
  if (dropped.email === null && dropped.phone === null) return;
  await remember(tx, dropped, dropped.email === null ? 'phone' : 'email', { now, isOver: true });
}
