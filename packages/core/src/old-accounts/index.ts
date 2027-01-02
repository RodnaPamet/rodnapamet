import type { Database, SystemTransaction } from '@rodnapamet/db';
import type { Clock } from '../clock.ts';
import type { FileStore } from '../files.ts';
import { goneMembers } from '../gone.ts';
import { readOldAccounts, type OldAccount } from './read.ts';

export { NotTheExport } from '../old-site/export.ts';
export { oldAccountId } from './read.ts';

export interface OldAccountsTools {
  readonly database: Pick<Database, 'withSystem'>;
  /** Knows who has left us. */
  readonly files: Pick<FileStore, 'list'>;
  readonly clock: Clock;
}

/** What becomes of an account. Each one has exactly one of these. */
export const OUTCOMES = [
  /** It is an account here now, under the same address. */
  'brought',
  /** An older account has the same address, so both belong to the same member. */
  'sameAddress',
  /** Its owner has joined this site already, and keeps that account. */
  'joined',
  /** An earlier import has brought it. */
  'already',
  /** Its owner has left this site, and does not come back by themselves. */
  'left',
  /** A member had this address a few days ago and can still take it back. The next import tries again. */
  'reserved',
  /** Nobody has ever shown that the address is theirs. */
  'unconfirmed',
  /** The address is none. */
  'noAddress',
] as const;
export type Outcome = (typeof OUTCOMES)[number];

/** The numbers of the accounts on the old site, and never an address or a name. */
export type OldAccountsReport = Readonly<Record<Outcome, readonly number[]>> & {
  /** Of those that are brought: who needs a letter to choose a new password. */
  readonly noPassword: readonly number[];
  /** Of those that are brought: whose name we could not show. They are asked for it anyway. */
  readonly noName: readonly number[];
};

type Person = readonly [OldAccount, ...OldAccount[]];

/** How many people come in one transaction. */
const TOGETHER = 100;

/**
 * Brings the accounts of the old site over. It can run as often as you like: what is here already stays as it
 * is, and nobody hears of it. Unless it is told to write it only says what it would do.
 */
export async function bringOldAccounts(
  text: string,
  { isToWrite }: { readonly isToWrite: boolean },
  { database, files, clock }: OldAccountsTools,
): Promise<OldAccountsReport> {
  const { people, unconfirmed, noAddress } = readOldAccounts(text);
  const gone = await goneMembers(files);
  const decisions: Decision[] = [];
  for (let from = 0; from < people.length; from += TOGETHER) {
    const some = people.slice(from, from + TOGETHER);
    const what = isToWrite ? 'Bring accounts of the old site over' : 'Rehearse the old accounts';
    decisions.push(
      ...(await database.withSystem(what, async (tx) => {
        const now = clock.now();
        const decided = await decide(tx, some, gone, now);
        if (isToWrite) await write(tx, decided, now);
        return decided;
      })),
    );
  }
  const numbers = (which: (decision: Decision) => boolean) =>
    decisions.filter(which).map(({ account }) => account.number);
  const all = (outcome: Outcome) => numbers((decision) => decision.outcome === outcome);
  return {
    brought: all('brought'),
    sameAddress: all('sameAddress'),
    joined: all('joined'),
    already: all('already'),
    left: all('left'),
    reserved: all('reserved'),
    unconfirmed,
    noAddress,
    noPassword: numbers(({ account, outcome }) => outcome === 'brought' && account.hash === null),
    noName: numbers(({ account, outcome }) => outcome === 'brought' && account.name === null),
  };
}

interface Decision {
  readonly account: OldAccount;
  readonly outcome: Outcome;
  /** Whose the account is from now on, if this import says so. */
  readonly memberId?: string;
  /** Whether that member has told us a name already. */
  readonly hasProfile?: boolean;
}

/** What becomes of the accounts of these people. It only reads. */
async function decide(
  tx: SystemTransaction,
  people: readonly Person[],
  gone: ReadonlySet<string>,
  now: Date,
): Promise<Decision[]> {
  const ids = people.flatMap((accounts) => accounts.map(({ id }) => id));
  const emails = people.map(([{ email }]) => email);
  const known = { select: { memberId: true } };
  const here = await tx.oldAccount.findMany({
    where: { id: { in: ids } },
    select: { id: true, member: { select: { id: true, profile: known } } },
    take: ids.length,
  });
  const members = await tx.member.findMany({
    where: { email: { in: emails } },
    select: { id: true, email: true, profile: known },
    take: emails.length,
  });
  const reserved = await tx.formerContact.findMany({
    where: { email: { in: emails }, until: { gt: now } },
    select: { email: true },
    distinct: ['email'],
    take: emails.length,
  });
  // Whoever left a moment ago is not on the list yet.
  const leaving = await tx.outboxEvent.findMany({
    where: { name: 'member.erased', aggregateId: { in: ids } },
    select: { aggregateId: true },
    distinct: ['aggregateId'],
    take: ids.length,
  });
  const brought = new Map(here.map(({ id, member }) => [id, member]));
  const joined = new Map(members.map((member) => [member.email, member]));
  const held = new Set(reserved.map(({ email }) => email));
  const left = new Set([...gone, ...leaving.map(({ aggregateId }) => aggregateId)]);

  return people.flatMap((accounts): Decision[] => {
    const [oldest, ...others] = accounts;
    const everyone = (outcome: Outcome) => accounts.map((account) => ({ account, outcome }));
    if (accounts.some(({ id }) => left.has(id))) return everyone('left');
    const [mine] = accounts.flatMap(({ id }) => brought.get(id) ?? []);
    const owner = mine ?? joined.get(oldest.email);
    if (owner) {
      const whose = { memberId: owner.id, hasProfile: owner.profile !== null };
      return accounts.map((account) =>
        brought.has(account.id)
          ? { account, outcome: 'already' }
          : { account, outcome: mine ? 'sameAddress' : 'joined', ...whose },
      );
    }
    if (held.has(oldest.email)) return everyone('reserved');
    const whose = { memberId: oldest.id, hasProfile: false };
    return [
      { account: oldest, outcome: 'brought', ...whose },
      ...others.map((account) => ({ account, outcome: 'sameAddress' as const, ...whose })),
    ];
  });
}

async function write(
  tx: SystemTransaction,
  decisions: readonly Decision[],
  now: Date,
): Promise<void> {
  const brought = decisions.filter(({ outcome }) => outcome === 'brought');
  await tx.member.createMany({
    data: brought.map(({ account: { id, email, since } }) => ({
      id,
      email,
      createdAt: since ?? now,
      // Nobody has given us a telephone. The old site knew only Bulgarian.
      phoneProvedAt: since ?? now,
      language: 'bg',
    })),
  });
  await tx.password.createMany({
    data: brought.flatMap(({ account: { id, hash, since } }) => {
      const changedAt = since ?? now;
      return hash === null ? [] : [{ memberId: id, hash, changedAt, toldAt: changedAt }];
    }),
  });
  await tx.oldAccount.createMany({
    data: decisions.flatMap(({ account: { id, name }, memberId, hasProfile }) =>
      memberId === undefined ? [] : [{ id, memberId, name: hasProfile ? null : name }],
    ),
  });
}
