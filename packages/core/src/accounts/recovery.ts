import { randomUUID } from 'node:crypto';
import { Refusal } from '@rodnapamet/contracts';
import { emit, type Contact, type HeldMember, type SystemTransaction } from '@rodnapamet/db';
import { RECOVERY_DAYS, RECOVERY_OPEN_DAYS } from '@rodnapamet/domain';
import { keep } from './departure.ts';
import { provedNumber, refuseReserved } from './former-contact.ts';
import type { AccountTools } from './links.ts';
import type { RECOVERY_NEWS } from './notices.ts';
import { hold } from './own-account.ts';
import { idInLink, isObjectionTo } from './tokens.ts';

/*
 * A way back for members who have lost every way in. Our team gives the account a new address or
 * telephone. Nobody of the team can do that alone: a second one has to agree, and then the member has a
 * week in which one press of a button stops it. We write to every address and telephone that the account
 * has or had a few days ago. docs/procedures/account-recovery.md says what the team has to look at.
 */

const DAY = 86_400_000;
/** The first of them count, because a thief can only have added the later ones. */
const MOST_FORMER = 20;

/** How somebody of the team made sure that the account belongs to whoever asks for it. */
export type RecoveryCheck = 'old_contact' | 'knows_account' | 'seen';

/** With what one signs in, as the database keeps it: exactly one of the two. */
interface Way {
  readonly email: string | null;
  readonly phone: string | null;
}

/** Somebody of the team, and what they do it to. */
interface Act {
  readonly id: string;
  /** The member of the team who does this. */
  readonly by: string;
}

/** Keeps that somebody asks for an account, and warns the member. Answers under which id. */
export const openRecovery = (
  {
    memberId,
    contact,
    check,
    by,
  }: {
    readonly memberId: string;
    /** With what the member wants to sign in. They have answered from there. */
    readonly contact: Contact;
    readonly check: RecoveryCheck;
    readonly by: string;
  },
  { database, clock }: AccountTools,
): Promise<string> =>
  database.withSystem('Open the recovery of an account', async (tx) => {
    const now = clock.now();
    const member = await hold(tx, memberId);
    refuseOwn(memberId, by);
    await refuseTaken(tx, contact, memberId);
    await refuseReserved(tx, contact, memberId, now);
    const isOpen = { memberId, finishedAt: null, droppedAt: null };
    if ((await tx.accountRecovery.count({ where: isOpen })) > 0) throw new Refusal('conflict');
    const id = randomUUID();
    await tx.accountRecovery.create({
      data: { id, memberId, ...contact, openedAt: now, openedBy: by, openedCheck: check },
    });
    const ways = await waysOf(tx, member, now);
    await tell(tx, id, now, ways.map(hears('claimed')));
    return id;
  });

/**
 * The second of the team agrees. From now on the member has a week to say no. If they did so before, the
 * second one must have heard why, and the week begins again.
 */
export const approveRecovery = (
  {
    id,
    check,
    by,
    knowsObjection = false,
  }: Act & {
    readonly check: RecoveryCheck;
    /** Whether they know that the member has said no. */
    readonly knowsObjection?: boolean;
  },
  { database, clock }: AccountTools,
): Promise<void> =>
  database.withSystem('Approve the recovery of an account', async (tx) => {
    const now = clock.now();
    const { recovery, member } = await holdRecovery(tx, id);
    refuseOwn(member.id, by);
    if (by === recovery.openedBy) throw new Refusal('forbidden');
    const isRefused = hasObjection(recovery);
    if (isRefused ? !knowsObjection : recovery.approvedAt !== null) throw new Refusal('conflict');
    await tx.accountRecovery.update({
      where: { id },
      data: { approvedAt: now, approvedBy: by, approvedCheck: check },
    });
    const ways = await waysOf(tx, member, now);
    // Whoever asked from an old address of the account reads the day in the same letter as the member.
    const waits = ways.some(isNew(recovery)) ? [] : [recovery];
    await tell(tx, id, now, [...ways.map(hears('granted')), ...waits.map(hears('waits'))]);
  });

/**
 * The member says no, with the link in one of our letters. It counts once: afterwards our team hears both
 * sides, and a thief who has the old mailbox cannot go on saying no for ever.
 */
export async function objectToRecovery(
  token: string,
  { database, clock, linkSecret }: AccountTools,
): Promise<void> {
  const id = idInLink(token);
  await database.withSystem('Stop the recovery of an account', async (tx) => {
    const { recovery } = await holdRecovery(tx, id);
    if (!isObjectionTo(linkSecret, recovery, token)) throw new Refusal('not_found');
    if (recovery.objectedAt) throw new Refusal('conflict');
    await tx.accountRecovery.update({ where: { id }, data: { objectedAt: clock.now() } });
  });
}

/** Ends it without a change, because the member is back, or because we do not believe the other one. */
export const dropRecovery = ({ id, by }: Act, { database, clock }: AccountTools): Promise<void> =>
  database.withSystem('Drop the recovery of an account', async (tx) => {
    await holdRecovery(tx, id);
    const data = { droppedAt: clock.now(), droppedBy: by };
    await tx.accountRecovery.update({ where: { id }, data });
  });

/**
 * Gives the account its new address or telephone after the week, if nobody has said no. Every other way in
 * goes, because we do not know who has it. We hand nobody a key: the member asks for a letter or a code
 * there, like everybody else.
 */
export const finishRecovery = ({ id, by }: Act, { database, clock }: AccountTools): Promise<void> =>
  database.withSystem('Give an account back', async (tx) => {
    const now = clock.now();
    const { recovery, member } = await holdRecovery(tx, id);
    const memberId = member.id;
    refuseOwn(memberId, by);
    const { approvedAt } = recovery;
    const days = approvedAt === null ? 0 : (now.getTime() - approvedAt.getTime()) / DAY;
    const isTime = days >= RECOVERY_DAYS && days < RECOVERY_OPEN_DAYS;
    if (!isTime || hasObjection(recovery)) throw new Refusal('conflict');
    const ways = await waysOf(tx, member, now);
    const { email, phone } = recovery;
    const contact = email === null ? { phone: String(phone) } : { email };
    await refuseTaken(tx, contact, memberId);
    await tx.member.update({
      where: { id: memberId },
      data: { email, phone, ...(phone !== null && provedNumber(now)) },
    });
    await refuseReserved(tx, contact, memberId, now);
    const theirs = { where: { memberId } };
    await tx.password.deleteMany(theirs);
    await tx.session.deleteMany(theirs);
    await tx.halfSession.deleteMany(theirs);
    await tx.authenticator.deleteMany(theirs);
    await tx.passkey.deleteMany(theirs);
    await tx.outsideIdentity.deleteMany(theirs);
    await tx.contactCode.deleteMany(theirs);
    // Whoever had the account may have wanted it to go.
    await keep(tx, memberId, now);
    // From here on nobody takes the account back with an address that it had before.
    await tx.formerContact.deleteMany(theirs);
    await tx.accountRecovery.update({ where: { id }, data: { finishedAt: now, finishedBy: by } });
    const moved = ways.filter((way) => !isNew(recovery)(way));
    await tell(tx, id, now, [...moved.map(hears('moved')), hears('ready')(recovery)]);
  });

/** A recovery that goes on, and its member, whom nobody else changes until we are done. */
async function holdRecovery(tx: SystemTransaction, id: string) {
  const found = await tx.accountRecovery.findUnique({ where: { id }, select: { memberId: true } });
  if (!found) throw new Refusal('not_found');
  const member = await hold(tx, found.memberId);
  // Whoever held the member before us may have ended it.
  const recovery = await tx.accountRecovery.findUnique({
    where: { id, finishedAt: null, droppedAt: null },
  });
  if (!recovery) throw new Refusal('not_found');
  return { recovery, member };
}

/** Whether somebody has said no since the last approval. */
const hasObjection = ({
  objectedAt,
  approvedAt,
}: {
  readonly objectedAt: Date | null;
  readonly approvedAt: Date | null;
}) => objectedAt !== null && (approvedAt === null || objectedAt > approvedAt);

/** Nobody of our team decides about an account of their own. */
function refuseOwn(memberId: string, by: string) {
  if (memberId === by) throw new Refusal('forbidden');
}

async function refuseTaken(tx: SystemTransaction, contact: Contact, memberId: string) {
  const others = await tx.member.count({ where: { ...contact, id: { not: memberId } } });
  if (others > 0) throw new Refusal('conflict');
}

/** Says of an old address or telephone whether it is also the one that the account gets. */
const isNew = (recovery: Way) => (way: Way) =>
  way.email === recovery.email && way.phone === recovery.phone;

/** Every address and telephone where the member may still hear us, each of them once. */
async function waysOf(
  tx: SystemTransaction,
  member: HeldMember,
  now: Date,
): Promise<readonly Way[]> {
  const former = await tx.formerContact.findMany({
    where: { memberId: member.id, until: { gt: now } },
    orderBy: { createdAt: 'asc' },
    take: MOST_FORMER,
    select: { email: true, phone: true },
  });
  const all: readonly Way[] = [member, ...former];
  const emails = new Set(all.flatMap(({ email }) => email ?? []));
  const phones = new Set(all.flatMap(({ phone }) => phone ?? []));
  return [
    ...[...emails].map((email) => ({ email, phone: null })),
    ...[...phones].map((phone) => ({ email: null, phone })),
  ];
}

/** What one address or telephone has to hear. */
const hears =
  (kind: keyof typeof RECOVERY_NEWS) =>
  ({ email, phone }: Way) => ({ id: randomUUID(), kind, email, phone });

/** Keeps who has to hear what. The worker writes to them. */
async function tell(
  tx: SystemTransaction,
  recoveryId: string,
  createdAt: Date,
  notices: readonly ReturnType<ReturnType<typeof hears>>[],
): Promise<void> {
  const data = notices.map((notice) => ({ ...notice, recoveryId, createdAt }));
  await tx.recoveryNotice.createMany({ data });
  await emit(tx, ...data.map(({ id }) => ({ name: 'recovery_notice.added', about: id }) as const));
}
