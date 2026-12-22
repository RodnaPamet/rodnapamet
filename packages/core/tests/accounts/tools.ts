import { randomBytes, randomUUID } from 'node:crypto';
import { testDatabase } from '@rodnapamet/db/testing';
import {
  goToProvider,
  openAccount,
  recognise,
  signIn,
  signInWithCode,
  signInWithProvider,
  wishForAccount,
  wishForCode,
  wishForPassword,
  type Device,
} from '../../src/accounts/index.ts';
import { answerProof, sendIdentityCode } from '../../src/accounts/letters.ts';
import { sendPhoneCode } from '../../src/accounts/texts.ts';
import { openProviders } from '../../src/providers.ts';
import {
  memoryPost,
  memorySms,
  testClock,
  testProviders,
  type Said,
} from '../../src/testing/index.ts';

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
  const clock = testClock();
  const elsewhere = await testProviders(clock.now);
  const { keys, fetch } = elsewhere;
  const tools = {
    database,
    post,
    sms,
    clock,
    providers: openProviders({ keys, fetch, clock, returnTo: `${SITE}/returns` }),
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
  const join = async (email = EMAIL, device = BROWSER) => {
    const link = { token: await wishAccount(email), password: PASSWORD };
    return (await openAccount(link, device, tools)).session;
  };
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
    (await signInWithCode(await wishCode(phone), device, tools)).session;
  /** Goes to Google or Apple, signs in there, and comes back. */
  const visit = (said: Said, provider: 'google' | 'apple' = 'google') => {
    const { address, ticket } = goToProvider({ provider, language: 'bg' }, tools);
    return { ...elsewhere.agree(address, said), ticket };
  };
  const enterWith = async (said: Said, provider?: 'google' | 'apple', device = BROWSER) => {
    const { ticket, ...brought } = visit(said, provider);
    return signInWithProvider(brought, ticket, device, tools);
  };
  /** Reads the code in the letter that follows a visit. */
  const mailedCode = async (id: string) => {
    await sendIdentityCode(id, tools);
    const letter = post.letters.findLast((each) => each.id === `${id}.code`);
    return { id, code: /(?<code>\d{6})/u.exec(letter?.text ?? '')?.groups?.['code'] ?? '' };
  };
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
    agree: elsewhere.agree,
    visit,
    enterWith,
    mailedCode,
    whoHas,
  };
}

/** How often something is in a table. */
export async function count(
  database: Awaited<ReturnType<typeof testDatabase>>,
  table:
    | 'member'
    | 'password'
    | 'session'
    | 'address_proof'
    | 'phone_code'
    | 'outside_identity'
    | 'identity_code',
): Promise<number> {
  const { rows } = await database.admin.query<{ count: string }>(`SELECT count(*) FROM ${table}`);
  return Number(rows[0]?.count);
}
