import { randomUUID } from 'node:crypto';
import {
  emailAddress,
  Refusal,
  visitOf,
  type MailedCode,
  type ProviderAnswer,
  type ProviderVisit,
  type ProviderWish,
} from '@rodnapamet/contracts';
import { emit, holdMember, type SystemTransaction } from '@rodnapamet/db';
import type { Providers } from '../providers.ts';
import { holdOwner } from './former-contact.ts';
import type { AccountTools } from './links.ts';
import { oneTry } from './phone-code.ts';
import { enter, entered, type Entrance } from './entrance.ts';
import type { Device, NewSession } from './session.ts';
import { isCodeFor, isSame, newTicket, visitWith } from './tokens.ts';

export interface VisitTools extends AccountTools {
  readonly providers: Providers;
}

/** Where to go, and the ticket with which only this browser can come back. We keep nothing. */
export function goToProvider(
  { provider, language }: ProviderWish,
  { providers, linkSecret }: VisitTools,
): { readonly address: string; readonly ticket: string } {
  const ticket = newTicket();
  return {
    address: providers.addressToGo(visitWith(linkSecret, ticket, provider, language)),
    ticket,
  };
}

interface Profile {
  readonly provider: ProviderWish['provider'];
  readonly subject: string;
}

/** Of whom the provider has told us. */
interface Newcomer extends Profile {
  readonly email: string;
  readonly language: ProviderWish['language'];
}

/**
 * Signs in whoever comes back from Google or Apple. If the provider does not run the mailbox, it cannot
 * know whose it is today, so whoever has it has to type a code first.
 */
export async function signInWithProvider(
  { code, state }: ProviderVisit,
  ticket: string | undefined,
  device: Device,
  { database, clock, linkSecret, providers }: VisitTools,
): Promise<ProviderAnswer & { readonly session?: NewSession }> {
  const { provider, language } = visitOf(state);
  const visit = visitWith(linkSecret, ticket ?? '', provider, language);
  if (ticket === undefined || !isSame(state, visit.state)) throw new Refusal('not_found');
  const { subject, email: given, hasMailbox } = await providers.profileFor(visit, code);

  const now = clock.now();
  const { letter, entrance } = await database.withSystem(
    'Sign in with a profile elsewhere',
    async (tx) => {
      const memberId = await holdMemberWith(tx, { provider, subject });
      if (memberId) return { letter: null, entrance: await enter(tx, memberId, device, now) };

      const email = emailAddress().safeParse(given).data;
      // Whoever keeps their address to themselves can sign in with their telephone.
      if (email === undefined) throw new Refusal('not_found');
      const newcomer = { provider, subject, email, language };
      if (hasMailbox) return { letter: null, entrance: await welcome(tx, newcomer, device, now) };

      const id = randomUUID();
      await tx.identityCode.create({ data: { id, ...newcomer, createdAt: now } });
      await emit(tx, { name: 'identity_code.asked', about: id });
      return { letter: { id, email } };
    },
  );
  return { letter, ...(entrance && { session: entered(entrance) }) };
}

/** Signs in whoever has the code from the letter that follows some visits. */
export async function signInWithMailedCode(
  { id, code }: MailedCode,
  device: Device,
  { database, clock, linkSecret }: AccountTools,
): Promise<NewSession> {
  const now = clock.now();
  const call = await database.withSystem('Count a try of a mailed code', async (tx) => {
    const { count } = await tx.identityCode.updateMany(oneTry(id, now));
    return count === 0 ? null : tx.identityCode.findUnique({ where: { id } });
  });
  if (!call) throw new Refusal('not_found');
  if (!isCodeFor(linkSecret, call, code)) {
    throw new Refusal('bad_request', { fields: ['body.code'] });
  }
  const entrance = await database.withSystem('Sign in with a mailed code', async (tx) => {
    // Every code works once, also when it is used twice in the same moment.
    const { count } = await tx.identityCode.deleteMany({ where: { id } });
    if (count === 0) throw new Refusal('not_found');
    // Another letter may have joined the same profile to the account of an earlier address meanwhile.
    const memberId = await holdMemberWith(tx, call);
    return memberId ? enter(tx, memberId, device, now) : welcome(tx, call, device, now);
  });
  return entered(entrance);
}

/**
 * Joins a profile to the account of its address, or opens one. The caller has made sure that the
 * mailbox is theirs. So had whoever opened the account: there is no other way to have one with an
 * address, and so nobody finds an account here that a stranger has prepared.
 */
async function welcome(
  tx: SystemTransaction,
  { provider, subject, email, language }: Newcomer,
  device: Device,
  now: Date,
): Promise<Entrance> {
  await tx.member.createMany({
    data: { id: randomUUID(), createdAt: now, email, language },
    skipDuplicates: true,
  });
  const { id: memberId } = await holdOwner(tx, { email }, now);
  await tx.outsideIdentity.createMany({
    data: { provider, subject, memberId, createdAt: now },
    skipDuplicates: true,
  });
  return enter(tx, memberId, device, now);
}

/** The member to whose account this profile is joined, if there is one. */
async function holdMemberWith(tx: SystemTransaction, { provider, subject }: Profile) {
  const joined = async () => {
    const where = { provider_subject: { provider, subject } };
    return (await tx.outsideIdentity.findUnique({ where, select: { memberId: true } }))?.memberId;
  };
  const memberId = await joined();
  if (memberId === undefined) return undefined;
  await holdMember(tx, { id: memberId });
  // It is no longer joined if the account has been taken back while we waited.
  return joined();
}
