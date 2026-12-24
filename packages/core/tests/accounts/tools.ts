import { randomBytes, randomUUID } from 'node:crypto';
import { Refusal } from '@rodnapamet/contracts';
import type { Contact } from '@rodnapamet/db';
import { testDatabase } from '@rodnapamet/db/testing';
import {
  accountOf,
  addPasskey,
  askPasskey,
  beginPasskey,
  changeContact,
  confirmApp,
  finishSignIn,
  goToProvider,
  openAccount,
  recognise,
  replacePassword,
  signIn,
  signInWithCode,
  signInWithPasskey,
  signInWithProvider,
  startApp,
  wishForAccount,
  wishForCode,
  wishForContact,
  wishForPassword,
  type Device,
} from '../../src/accounts/index.ts';
import {
  answerProof,
  sendContactCode,
  sendIdentityCode,
  tellOfNewContact,
  tellOfNotice,
} from '../../src/accounts/letters.ts';
import {
  sendPhoneCode,
  textContactCode,
  textOfNewContact,
  textOfNotice,
} from '../../src/accounts/texts.ts';
import { openProviders } from '../../src/providers.ts';
import {
  memoryPost,
  memorySms,
  shownByApp,
  testClock,
  testPasskey,
  testProviders,
  type Said,
  type TestPasskey,
  type Told,
} from '../../src/testing/index.ts';

export const SITE = 'https://site.invalid';
export const EMAIL = 'ana@example.org';
export const PASSWORD = 'три синджира роби';
export const OTHER_PASSWORD = 'покарали синджир роби';
export const BROWSER: Device = { kind: 'web', name: 'Firefox, Linux' };
export const PHONE: Device = { kind: 'app', name: 'iPhone' };
export const NUMBER = '+359881234567';
export const HOUR = 3_600_000;
export const DAY = 24 * HOUR;
/** For so long an app shows the same code. */
export const HALF_MINUTE = 30_000;

interface Session {
  readonly token: string;
}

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
    secondStepKeys: [randomBytes(16).toString('hex')] as const,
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
  const enter = async (device = BROWSER, password = PASSWORD, email = EMAIL) =>
    signIn({ email, password }, device, tools);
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
  const signedIn = async (session: Session) => {
    const who = await recognise(session.token, tools);
    if (!who) throw new Error('This session has ended.');
    return who;
  };
  /** Asks for a code to another address or telephone, and reads it there. */
  const codeAt = async (session: Session, contact: Contact) => {
    const id = randomUUID();
    const wish =
      'email' in contact
        ? ({ id, kind: 'email', ...contact } as const)
        : ({ id, kind: 'phone', ...contact } as const);
    await wishForContact(await signedIn(session), wish, tools);
    await sendContactCode(id, tools);
    await textContactCode(id, tools);
    const sent = [...post.letters, ...sms.messages].find((each) => each.id === `${id}.code`);
    return { id, code: /(?<code>\d{6})/u.exec(sent?.text ?? '')?.groups?.['code'] ?? '' };
  };
  /** Signs in with this from now on, after typing the code. */
  const change = async (session: Session, contact: Contact) => {
    await changeContact(await signedIn(session), await codeAt(session, contact), tools);
  };
  /** Chooses a new password with the link in a letter, as whoever has this mailbox. */
  const takeBack = async (email = EMAIL, password = OTHER_PASSWORD) =>
    replacePassword({ token: await wishPassword(email), password }, tools);
  /** With what this device signs in. */
  const contacts = async (session: Session) => {
    const { email, phone } = await accountOf(await signedIn(session), tools);
    return { email, phone };
  };
  /** What an app shows now into which somebody has typed this key. */
  const shownFor = (key: string) => shownByApp(key, clock.now());
  /** Turns the second step on with an app on a telephone. The app shows another code after that. */
  const addApp = async (session: Session) => {
    const who = await signedIn(session);
    const { key } = await startApp(who, tools);
    const app = () => shownFor(key);
    const { recoveryCodes } = await confirmApp(who, app(), tools);
    clock.advance(HALF_MINUTE);
    return { app, recoveryCodes };
  };
  const finish = (id: string, code: string, device = BROWSER) =>
    finishSignIn({ id, code }, device, tools);
  /** Makes a passkey on this device, which can sign in with it from now on. */
  const makePasskey = async (session: Session, passkey = testPasskey(), device = PHONE) => {
    const who = await signedIn(session);
    await addPasskey(who, passkey.made(await beginPasskey(who, tools)), device.name, tools);
    // Whatever comes next is another moment. Questions of the same one are the same.
    clock.advance(1);
    return passkey;
  };
  const enterByPasskey = async (passkey: TestPasskey, lies?: Partial<Told>, device = PHONE) =>
    signInWithPasskey(passkey.answer(askPasskey(tools), lies), device, tools);
  /** What the worker does after each change. Answers with the letters and messages that go out. */
  const notices = async () => {
    const before = { letters: post.letters.length, messages: sms.messages.length };
    const { rows } = await database.admin.query<{ id: string }>(
      'SELECT id FROM former_contact WHERE written_at IS NULL ORDER BY created_at',
    );
    for (const { id } of rows) {
      await tellOfNewContact(id, tools);
      await textOfNewContact(id, tools);
    }
    const news = await database.admin.query<{ id: string }>(
      'SELECT id FROM account_notice WHERE told_at IS NULL ORDER BY created_at',
    );
    for (const { id } of news.rows) {
      await tellOfNotice(id, tools);
      await textOfNotice(id, tools);
    }
    return {
      letters: post.letters.slice(before.letters).map(({ to, subject }) => ({ to, subject })),
      messages: sms.messages.slice(before.messages).map(({ to, text }) => ({ to, text })),
    };
  };
  const whoHas = ({ token }: Session) => recognise(token, tools);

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
    signedIn,
    codeAt,
    change,
    takeBack,
    contacts,
    shownFor,
    addApp,
    finish,
    makePasskey,
    enterByPasskey,
    notices,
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
    | 'identity_code'
    | 'contact_code'
    | 'former_contact'
    | 'authenticator'
    | 'recovery_code'
    | 'half_session'
    | 'account_notice'
    | 'passkey'
    | 'account_recovery'
    | 'profile'
    | 'consent'
    | 'consent_slip'
    | 'consent_withdrawal'
    | 'news_reader'
    | 'old_account'
    | 'outbox'
    | 'departure',
): Promise<number> {
  const { rows } = await database.admin.query<{ count: string }>(`SELECT count(*) FROM ${table}`);
  return Number(rows[0]?.count);
}

/** Under which name the site waits for the second step of whoever has just shown the first one. */
export async function halfOf(entering: Promise<unknown>): Promise<string> {
  const refusal: unknown = await entering.catch((error: unknown) => error);
  const id = refusal instanceof Refusal ? refusal.details.secondStep?.id : undefined;
  if (id === undefined) throw new Error('Nobody asked for a second step.', { cause: refusal });
  return id;
}
