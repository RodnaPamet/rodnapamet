import { emailAddress, memberName } from '@rodnapamet/contracts';
import { z } from 'zod';
import { isOldHash } from '../accounts/hash.ts';
import { column, momentOf, oldId, readTable } from '../old-site/export.ts';

/** An account on the old site whose owner had proved the address. */
export interface OldAccount {
  /** Its number there. Only our own team can look up who that is. */
  readonly number: number;
  /** What the number becomes here. */
  readonly id: string;
  readonly email: string;
  /** Nothing if we could not show it here. */
  readonly name: string | null;
  /** Nothing if we cannot check a password against it. Then a letter lets its owner choose a new one. */
  readonly hash: string | null;
  /** When the account was made. */
  readonly since: Date | null;
}

export interface OldAccounts {
  /** Accounts with the same address belong together. The oldest comes first. */
  readonly people: readonly (readonly [OldAccount, ...OldAccount[]])[];
  /** Nobody has shown that the address is theirs, so the account is nobody's. */
  readonly unconfirmed: readonly number[];
  /** We could send no letter there. */
  readonly noAddress: readonly number[];
}

const USER = z.object({
  Id: z.coerce.number().int().positive(),
  EMail: column,
  EMailVerified: column,
  Name: column,
  Password: column,
  Registered: column,
});
type User = z.output<typeof USER>;

/** Reads the accounts of the old site from what phpMyAdmin exports as JSON. */
export function readOldAccounts(text: string): OldAccounts {
  const data = readTable(text, { table: 'users', row: USER, keyOf: ({ Id }) => Id });
  const isConfirmed = ({ EMailVerified }: User) => EMailVerified === '1';

  const people = new Map<string, [OldAccount, ...OldAccount[]]>();
  const noAddress: number[] = [];
  const users = data.toSorted((one, other) => one.Id - other.Id);
  for (const user of users.filter(isConfirmed)) {
    const account = accountOf(user);
    const others = people.get(account?.email ?? '');
    if (!account) noAddress.push(user.Id);
    else if (others) others.push(account);
    else people.set(account.email, [account]);
  }
  const unconfirmed = users.filter((user) => !isConfirmed(user)).map(({ Id }) => Id);
  return { people: [...people.values()], unconfirmed, noAddress };
}

function accountOf(user: User): OldAccount | undefined {
  const email = emailAddress().safeParse(user.EMail).data;
  if (email === undefined) return undefined;
  return {
    number: user.Id,
    id: oldAccountId(user.Id),
    email,
    name: memberName().safeParse(user.Name).data ?? null,
    hash: user.Password !== null && isOldHash(user.Password) ? user.Password : null,
    since: momentOf(user.Registered),
  };
}

/** What the number of an account becomes here. */
export const oldAccountId = (number: number): string => oldId(`users/${number}`);
