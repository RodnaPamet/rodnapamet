import { ACCOUNT_LIMITS } from '@rodnapamet/contracts';
import { PASSKEY_MINUTES, SLIP_DIGITS } from '@rodnapamet/domain';
import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

/** Whoever has it is signed in, so it cannot be guessed, and only its hash is kept. */
export const newSessionToken = (): string => randomBytes(32).toString('base64url');

/** For one visit to Google or Apple. Only the browser that goes there has it. */
export const newTicket = newSessionToken;

/** A fast hash is enough here, because nobody can try all tokens. */
export const hashOfToken = (token: string): Buffer => createHash('sha256').update(token).digest();

/** What a link in a letter is good for. A link for one thing does not open another. */
export type LinkPurpose = 'new_account' | 'new_password' | 'news';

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
export const idInLink = (token: string): string => uuidOf(Buffer.from(token, 'base64url'));

const uuidOf = (bytes: Buffer): string =>
  bytes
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

/** Somebody asks our team for the account of a member, as the database keeps it. */
export interface Asked {
  readonly id: string;
  readonly memberId: string;
  readonly openedAt: Date;
}

/** What stands in the link with which the member says no. Like all links it is kept nowhere. */
export const objectionToken = (secret: string, { id, memberId, openedAt }: Asked): string =>
  Buffer.concat([
    bytesOf(id),
    seal(secret, ['objection', id, memberId, openedAt.getTime()]),
  ]).toString('base64url');

export const isObjectionTo = (secret: string, asked: Asked, token: string): boolean =>
  isSame(token, objectionToken(secret, asked));

/** In the letters about what a member has brought. It stops them, now and in a year, and does nothing else. */
export const stopToken = (secret: string, memberId: string): string =>
  Buffer.concat([bytesOf(memberId), seal(secret, ['stop_notifications', memberId])]).toString(
    'base64url',
  );

export const isStopToken = (secret: string, memberId: string, token: string): boolean =>
  isSame(token, stopToken(secret, memberId));

/** Somebody asks about personal data without an account, as the database keeps it. */
export interface AskedAboutData {
  readonly id: string;
  readonly email: string;
  readonly createdAt: Date;
}

export interface SentReport {
  readonly id: string;
  readonly createdAt: Date;
}

/** What stands in the link with which they say that the address is theirs. */
export const requestToken = (secret: string, { id, email, createdAt }: AskedAboutData): string =>
  Buffer.concat([
    bytesOf(id),
    seal(secret, ['data_request', id, email, createdAt.getTime()]),
  ]).toString('base64url');

export const isRequestToken = (secret: string, asked: AskedAboutData, token: string): boolean =>
  isSame(token, requestToken(secret, asked));

/** In the link to the page about a report. Whoever has it needs no account. */
export const reportToken = (secret: string, { id, createdAt }: SentReport): string =>
  Buffer.concat([bytesOf(id), seal(secret, ['report', id, createdAt.getTime()])]).toString(
    'base64url',
  );

export const isReportToken = (secret: string, sent: SentReport, token: string): boolean =>
  isSame(token, reportToken(secret, sent));

const bytesOf = (id: string) => Buffer.from(id.replaceAll('-', ''), 'hex');

const signature = (secret: string, { id, purpose, email, createdAt }: Wish) =>
  seal(secret, [purpose, id, email, createdAt.getTime()]);

/** Somebody says that a telephone or a mailbox is theirs, as the database keeps it. */
export type Call = { readonly id: string; readonly createdAt: Date } & (
  | { readonly phone: string }
  | { readonly email: string }
  /** A member who wants to add one of the two. */
  | { readonly memberId: string; readonly email: string | null; readonly phone: string | null }
);

/**
 * The code for a text message or a letter. Like the token of a link it is calculated from the whole
 * wish and kept nowhere. It is short enough to type, so whoever checks it has to count the tries.
 */
export function codeFor(secret: string, call: Call): string {
  const parts = [...whoseCode(call), call.id, call.createdAt.getTime()];
  return digitsOf(seal(secret, parts), ACCOUNT_LIMITS.code);
}

/** Six bytes are so many more than the codes that each code is as likely as the next. */
const digitsOf = (sealed: Buffer, length: number): string =>
  String(sealed.readUIntBE(0, 6) % 10 ** length).padStart(length, '0');

/**
 * The code on a slip with which somebody without an account takes a consent back. Nobody counts tries
 * for years, so it is much longer than the codes that work for some minutes.
 */
export const slipCodeFor = (secret: string, slipId: string): string =>
  digitsOf(seal(secret, ['consent_slip', slipId]), SLIP_DIGITS);

/**
 * The slip of whoever wants our news at this address and has no account. It is the same for as long as the
 * secret is, so every letter to them has the code that works, also if they ask twice or lose a letter.
 */
export function newsSlipOf(secret: string, email: string): string {
  const bytes = seal(secret, ['news_slip', email]);
  // The two places that say which kind of UUID it is. This kind is made as its maker likes.
  bytes[6] = 0x80 | (bytes.readUInt8(6) & 0x0f);
  bytes[8] = 0x80 | (bytes.readUInt8(8) & 0x3f);
  return uuidOf(bytes);
}

/** Every kind of code has its own name here, so that none of them does for another. */
function whoseCode(call: Call): readonly (string | null)[] {
  if ('memberId' in call) return ['contact_code', call.memberId, call.email, call.phone];
  return 'phone' in call ? ['phone_code', call.phone] : ['identity_code', call.email];
}

export const isCodeFor = (secret: string, call: Call, given: string): boolean =>
  isSame(given, codeFor(secret, call));

/**
 * What goes with the browser to Google or Apple. All of it is calculated from a ticket that only this
 * browser has, so nobody can finish the visit of somebody else, and we keep nothing meanwhile.
 */
export interface Visit {
  readonly provider: 'google' | 'apple';
  /** Comes back beside the code, and says that this browser has asked for it. */
  readonly state: string;
  /** Comes back inside the answer, and says that it belongs to this visit. */
  readonly nonce: string;
  /** Goes to the provider afterwards, and says that whoever uses the code has also asked for it. */
  readonly verifier: string;
}

export function visitWith(
  secret: string,
  ticket: string,
  provider: Visit['provider'],
  language: 'bg' | 'en',
): Visit {
  const sealed = (use: string) =>
    seal(secret, [use, provider, language, ticket]).toString('base64url');
  return {
    provider,
    state: `${provider}.${language}.${sealed('visit_state')}`,
    nonce: sealed('visit_nonce'),
    verifier: sealed('visit_verifier'),
  };
}

/** For what a passkey answers: to sign somebody in, or to belong to the member of a session. */
export type PasskeyUse = 'enter' | { readonly memberId: string; readonly session: string };

/**
 * A question that only the right passkey can answer. It is calculated from the time, so nothing has to be
 * kept for all those who ask for one and do not come back.
 */
export function challengeFor(secret: string, use: PasskeyUse, now: Date): string {
  const whose = use === 'enter' ? ['passkey'] : ['new_passkey', use.memberId, use.session];
  const sealed = seal(secret, [...whose, now.getTime()]).toString('base64url');
  return Buffer.from(`${now.getTime()}.${sealed}`).toString('base64url');
}

/** When we have asked this. Nothing if we never did, or if it is too long ago. */
export function whenAsked(
  secret: string,
  use: PasskeyUse,
  challenge: string,
  now: Date,
): Date | undefined {
  const time = new Date(Number.parseInt(Buffer.from(challenge, 'base64url').toString(), 10));
  const isOurs = isSame(challenge, challengeFor(secret, use, time));
  return isOurs && now.getTime() - time.getTime() < PASSKEY_MINUTES * 60_000 ? time : undefined;
}

/** Compares in the same time, however much of it is right. */
export const isSame = (one: string, other: string): boolean =>
  timingSafeEqual(hashOfToken(one), hashOfToken(other));

/** The first part says what the seal is for, so that one for this never does for that. */
const seal = (secret: string, parts: readonly (string | number | null)[]) =>
  createHmac('sha256', secret).update(JSON.stringify(parts)).digest();
