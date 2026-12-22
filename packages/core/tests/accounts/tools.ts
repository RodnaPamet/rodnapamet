import { randomBytes, randomUUID } from 'node:crypto';
import { testDatabase } from '@rodnapamet/db/testing';
import {
  openAccount,
  recognise,
  signIn,
  signInWithCode,
  wishForAccount,
  wishForCode,
  wishForPassword,
  type Device,
} from '../../src/accounts/index.ts';
import { answerProof } from '../../src/accounts/letters.ts';
import { sendPhoneCode } from '../../src/accounts/texts.ts';
import { memoryPost, memorySms, testClock } from '../../src/testing/index.ts';

export const SITE = 'https://site.invalid';
export const EMAIL = 'ana@example.org';
export const PASSWORD = 'три синджира роби';
export const BROWSER: Device = { kind: 'web', name: 'Firefox, Linux' };
export const PHONE: Device = { kind: 'app', name: 'iPhone' };
export const NUMBER = '+359881234567';
export const HOUR = 3_600_000;
export const DAY = 24 * HOUR;

/** An empty site with everything that accounts need, and the usual ways through it. */
export async function accounts(unknownAddresses: readonly string[] = []) {
  const database = await testDatabase();
  const post = memoryPost(unknownAddresses);
  const sms = memorySms();
  const tools = {
    database,
    post,
    sms,
    clock: testClock(),
    linkSecret: randomBytes(16).toString('hex'),
    siteUrl: SITE,
    teamMailbox: 'team@example.org',
  };

  /** What the worker does for one wish. Answers the token in the letter, or nothing if it has none. */
  const letterFor = async (id: string) => {
    await answerProof(id, tools);
    const letter = post.letters.findLast((each) => each.id === `${id}.letter`);
    return /#(?<token>[\w-]+)/u.exec(letter?.text ?? '')?.groups?.['token'] ?? '';
  };
  const wishAccount = async (email = EMAIL, password = PASSWORD) => {
    const id = randomUUID();
    await wishForAccount({ id, email, password, language: 'bg' }, tools);
    return letterFor(id);
  };
  const wishPassword = async (email = EMAIL) => {
    const id = randomUUID();
    await wishForPassword({ id, email, language: 'bg' }, tools);
    return letterFor(id);
  };
  const join = async (email = EMAIL, device = BROWSER) =>
    openAccount({ token: await wishAccount(email), password: PASSWORD }, device, tools);
  const enter = async (device = BROWSER, password = PASSWORD) =>
    signIn({ email: EMAIL, password }, device, tools);
  /** Asks for a code and reads it on the telephone. */
  const wishCode = async (phone = NUMBER, id: string = randomUUID()) => {
    await wishForCode({ id, phone, language: 'bg' }, tools);
    await sendPhoneCode(id, tools);
    const message = sms.messages.findLast((each) => each.id === `${id}.code`);
    return { id, code: /: (?<code>\d+)\./u.exec(message?.text ?? '')?.groups?.['code'] ?? '' };
  };
  const enterByPhone = async (phone = NUMBER, device = PHONE) =>
    signInWithCode(await wishCode(phone), device, tools);
  const whoHas = ({ token }: { readonly token: string }) => recognise(token, tools);

  return {
    ...tools,
    tools,
    letterFor,
    wishAccount,
    wishPassword,
    wishCode,
    join,
    enter,
    enterByPhone,
    whoHas,
  };
}

/** How often something is in a table. */
export async function count(
  database: Awaited<ReturnType<typeof testDatabase>>,
  table: 'member' | 'password' | 'session' | 'address_proof' | 'phone_code',
): Promise<number> {
  const { rows } = await database.admin.query<{ count: string }>(`SELECT count(*) FROM ${table}`);
  return Number(rows[0]?.count);
}
