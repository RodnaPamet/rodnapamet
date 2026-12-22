import { ACCOUNT_LIMITS } from '@rodnapamet/contracts';
import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

/** Whoever has it is signed in, so it cannot be guessed, and only its hash is kept. */
export const newSessionToken = (): string => randomBytes(32).toString('base64url');

/** A fast hash is enough here, because nobody can try all tokens. */
export const hashOfToken = (token: string): Buffer => createHash('sha256').update(token).digest();

/** What a link in a letter is good for. A link for one thing does not open another. */
export type LinkPurpose = 'new_account' | 'new_password';

/** What somebody wants, as the database keeps it. */
export interface Wish {
  readonly id: string;
  readonly purpose: LinkPurpose;
  readonly email: string;
  readonly createdAt: Date;
}

const ID_BYTES = 16;

/**
 * What stands in the link of a letter: the id of the wish, and what only we can calculate from all of
 * it. So neither the site, which gets the id from the sender, nor the database has anything that would
 * do. The sender may use an id twice, so the address and the time belong to the signature: otherwise
 * the link of one wish would open the next one, whoever that is for.
 */
export const linkToken = (secret: string, wish: Wish): string =>
  Buffer.concat([bytesOf(wish.id), signature(secret, wish)]).toString('base64url');

/** Which wish a link is about. Whether it is ours is another question: see isLinkOf. */
export const idInLink = (token: string): string =>
  Buffer.from(token, 'base64url')
    .subarray(0, ID_BYTES)
    .toString('hex')
    .padEnd(2 * ID_BYTES, '0')
    .replace(/^(.{8})(.{4})(.{4})(.{4})/u, '$1-$2-$3-$4-');

/** Whether we have made this link, for exactly this wish. */
export function isLinkOf(secret: string, wish: Wish, token: string): boolean {
  const given = Buffer.from(token, 'base64url').subarray(ID_BYTES);
  const expected = signature(secret, wish);
  return given.length === expected.length && timingSafeEqual(given, expected);
}

const bytesOf = (id: string) => Buffer.from(id.replaceAll('-', ''), 'hex');

const signature = (secret: string, { id, purpose, email, createdAt }: Wish) =>
  seal(secret, [purpose, id, email, createdAt.getTime()]);

/** Somebody says that a telephone is theirs, as the database keeps it. */
export interface Call {
  readonly id: string;
  readonly phone: string;
  readonly createdAt: Date;
}

/**
 * The code for a text message. Like the token of a link it is calculated from the whole wish and kept
 * nowhere. It is short enough to type, so whoever checks it has to count the tries.
 */
export const codeFor = (secret: string, { id, phone, createdAt }: Call): string =>
  String(
    seal(secret, ['phone_code', id, phone, createdAt.getTime()]).readUIntBE(0, 6) %
      10 ** ACCOUNT_LIMITS.code,
  ).padStart(ACCOUNT_LIMITS.code, '0');

export const isCodeFor = (secret: string, call: Call, given: string): boolean =>
  timingSafeEqual(hashOfToken(given), hashOfToken(codeFor(secret, call)));

/** The first part says what the seal is for, so that one for this never does for that. */
const seal = (secret: string, parts: readonly (string | number)[]) =>
  createHmac('sha256', secret).update(JSON.stringify(parts)).digest();
