import { createHash } from 'node:crypto';
import { emailAddress, memberName } from '@rodnapamet/contracts';
import { z } from 'zod';
import { isOldHash } from '../accounts/hash.ts';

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

/** The file is not what we expect. It says where, but never what stands there. */
export class NotTheExport extends Error {
  override readonly name = 'NotTheExport';
}

/** One program writes every value as text, and another one numbers as numbers. */
const value = z.union([z.string(), z.number().transform(String)]).nullable();

const USER = z.object({
  Id: z.coerce.number().int().positive(),
  EMail: value,
  EMailVerified: value,
  Name: value,
  Password: value,
  Registered: value,
});
type User = z.output<typeof USER>;

/** The table of the old database that has the accounts. */
const TABLE = 'users';
const EXPORT = z.array(z.looseObject({ type: z.string() }));
const USERS = z.tuple([
  z.object({
    data: z
      .array(USER)
      .refine((users) => new Set(users.map(({ Id }) => Id)).size === users.length, 'twice'),
  }),
]);

/** Reads what phpMyAdmin exports as JSON. A row that is not like the others stops everything. */
export function readOldAccounts(text: string): OldAccounts {
  const tables = expect(EXPORT, parse(text)).filter(
    ({ type, name }) => type === 'table' && name === TABLE,
  );
  const [{ data }] = expect(USERS, tables);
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
    since: dayOf(user.Registered),
  };
}

/**
 * The same number gives the same id for ever. So the import can run again, whatever else moves later finds
 * its owner by the number alone, and whoever has left is known without their number being written down.
 */
export function oldAccountId(number: number): string {
  const bytes = createHash('sha256').update(`www.rodnapamet.bg/users/${number}`).digest();
  // Version 8 is for ids that somebody makes in a way of their own: RFC 9562.
  bytes.writeUInt8((bytes.readUInt8(6) & 0x0f) | 0x80, 6);
  bytes.writeUInt8((bytes.readUInt8(8) & 0x3f) | 0x80, 8);
  const digits = bytes.toString('hex', 0, 16);
  return digits.replace(/^(.{8})(.{4})(.{4})(.{4})/u, '$1-$2-$3-$4-');
}

/** MySQL writes "2021-05-04 10:11:12", and zeros if it was never told. A few hours more or less do not matter. */
function dayOf(registered: string | null): Date | null {
  const day = new Date(`${registered?.replace(' ', 'T')}Z`);
  return Number.isNaN(day.getTime()) ? null : day;
}

function parse(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    // The error of the parser would show a piece of the file.
    throw new NotTheExport('This is not JSON.');
  }
}

function expect<Shape extends z.ZodType>(shape: Shape, found: unknown): z.output<Shape> {
  const { success, data, error } = shape.safeParse(found);
  if (success) return data;
  // The first ones are enough, however many rows there are.
  const places = error.issues.slice(0, 5).map(({ path }) => path.join('.') || TABLE);
  throw new NotTheExport(`This is not the export of "${TABLE}". Look at: ${places.join(', ')}`);
}
