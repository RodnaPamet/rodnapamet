import { randomUUID } from 'node:crypto';
import * as api from '@rodnapamet/contracts';
import type { Task } from '@rodnapamet/contracts/task';
import { openRecovery } from '@rodnapamet/core/accounts';
import { answerProof, sendContactCode } from '@rodnapamet/core/accounts/letters';
import { tellOfRecovery } from '@rodnapamet/core/accounts/recovery-news';
import { sendPhoneCode, textContactCode } from '@rodnapamet/core/accounts/texts';
import { bringOldAccounts } from '@rodnapamet/core/old-accounts';
import {
  memoryFiles,
  memoryPost,
  memorySms,
  oldHash,
  oldSiteExport,
  shownByApp,
  testPasskey,
  type TestPasskey,
} from '@rodnapamet/core/testing';
import { testDatabase, type TestDatabase } from '@rodnapamet/db/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { connect, useDatabase } from './connect.ts';

// Finding real answers has its own tests, and takes a while. Here the number 7 is right.
vi.mock('@rodnapamet/contracts/task', async (original) => ({
  ...(await original<object>()),
  isSolved: (answer: string) => answer.endsWith('.7'),
  solveTask: ({ challenge }: Task) => Promise.resolve(`${challenge}.7`),
}));

const LINK_SECRET = 'only for this test, and long enough for it';
const FIREFOX = 'Mozilla/5.0 (X11; Linux x86_64; rv:140.0) Gecko/20100101 Firefox/140.0';
const EMAIL = 'ana@example.org';
/** As somebody types it. */
const NUMBER = '088 123 45 67';
const [PASSWORD, NEW_PASSWORD] = ['три синджира роби', 'покарали синджир роби'];

let database: TestDatabase;

beforeEach(async () => {
  vi.resetModules();
  vi.spyOn(process.stdout, 'write').mockReturnValue(true);
  vi.stubEnv('RATE_LIMIT_SECRET', 'also only for this test, and long enough');
  vi.stubEnv('LINK_SECRET', LINK_SECRET);
  vi.stubEnv(
    'SECOND_STEP_KEYS',
    'for apps, and only for this test, and long enough'.replaceAll(' ', '-'),
  );
  database = await testDatabase();
  useDatabase(database);
});

const browser = () => connect({ 'user-agent': FIREFOX }).ask;
const app = (token: string) => connect({ authorization: `Bearer ${token}` }).ask;

/** What the worker needs for its letters and text messages. */
const worker = () => ({
  database,
  clock: { now: () => new Date() },
  linkSecret: LINK_SECRET,
  siteUrl: 'https://example.test',
  teamMailbox: 'team@example.org',
});

/** The token in the letter that the worker writes. */
async function letterFor(id: string) {
  const post = memoryPost();
  await answerProof(id, { ...worker(), post });
  return /#(?<token>[\w-]{64})/u.exec(post.letters[0]?.text ?? '')?.groups?.['token'] ?? '';
}

/** The code in the text message that the worker writes. */
async function codeFor(id: string, send = sendPhoneCode) {
  const sms = memorySms();
  await send(id, { ...worker(), sms });
  return sms.messages[0]?.text.slice(-6) ?? '';
}

async function mailedCode(id: string) {
  const post = memoryPost();
  await sendContactCode(id, { ...worker(), post });
  return /\d{6}/u.exec(post.letters[0]?.text ?? '')?.[0] ?? '';
}

async function askForCode(ask = connect().ask, phone = NUMBER) {
  const id = randomUUID();
  expect(await ask(api.askForCode, { body: { id, phone, language: 'bg' } })).toEqual({ id });
  return { id, code: await codeFor(id) };
}

async function join(ask = browser(), email = EMAIL) {
  const id = randomUUID();
  const body = { id, email, password: PASSWORD, language: 'bg' } as const;
  expect(await ask(api.signUp, { body })).toEqual({ id });
  await ask(api.confirmSignUp, { body: { token: await letterFor(id), password: PASSWORD } });
  return ask;
}

const devicesOf = async (ask: api.Client) =>
  (await ask(api.listSessions)).sessions.map(({ device, isCurrent }) => [device, isCurrent]);

const refused = { code: 'unauthenticated', status: 401 };

describe('a member', () => {
  it('is signed in on each device until that device is signed out', async () => {
    const atHome = await join();
    const credentials = { email: EMAIL, password: PASSWORD };
    const { token } = await connect().ask(api.signInWithApp, {
      body: { ...credentials, device: 'Телефонът на Ана' },
    });
    const phone = app(token);
    expect(await devicesOf(phone)).toEqual([
      ['Телефонът на Ана', true],
      ['Firefox, Linux', false],
    ]);

    const { sessions } = await atHome(api.listSessions);
    const lost = sessions.find(({ kind }) => kind === 'app');
    await atHome(api.endSession, { params: { id: lost?.id ?? '' } });
    await expect(phone(api.listSessions)).rejects.toMatchObject(refused);
    expect(await devicesOf(atHome)).toEqual([['Firefox, Linux', true]]);

    await atHome(api.signOut);
    await expect(atHome(api.listSessions)).rejects.toMatchObject(refused);
    // Somebody who is signed out can still leave.
    expect(await atHome(api.signOut)).toEqual({});
  });

  it('can sign all other devices out', async () => {
    const [atHome, atWork] = [await join(), browser()];
    await atWork(api.signIn, { body: { email: EMAIL, password: PASSWORD } });
    await atWork(api.endOtherSessions);

    await expect(atHome(api.listSessions)).rejects.toMatchObject(refused);
    expect(await devicesOf(atWork)).toHaveLength(1);
  });

  it('leaves no session behind when somebody else signs in with the same browser', async () => {
    const ask = await join();
    await join(ask, 'boris@example.org');
    const { rows } = await database.admin.query('SELECT FROM session');
    expect(rows).toHaveLength(1);
  });

  it('tells us their name and birthday once, and can change the name', async () => {
    const ask = await join();
    expect(await ask(api.getProfile)).toMatchObject({
      profile: null,
      sessions: [{ device: 'Firefox, Linux', isCurrent: true }],
    });
    const body = { name: 'Ана', bornOn: '1961-05-04' };
    expect(await ask(api.fillInProfile, { body })).toEqual({
      outcome: 'filled_in',
      leavesAt: null,
    });
    // Who has told us their age can not tell us another one.
    const other = { name: 'Ана', bornOn: '2010-05-04' };
    expect(await ask(api.fillInProfile, { body: other })).toEqual({
      outcome: 'filled_in',
      leavesAt: null,
    });
    await ask(api.changeName, { body: { name: 'Ана Петрова' } });
    const { profile } = await ask(api.getProfile);
    expect(profile).toEqual({ name: 'Ана Петрова', grownUpOn: null });
  });

  it('has no account any more if they are under 14, and their browser forgets it', async () => {
    const { ask, last } = connect();
    await join(ask);
    const body = { name: 'Ана', bornOn: '2020-05-04' };
    expect(await ask(api.fillInProfile, { body })).toEqual({
      outcome: 'too_young',
      leavesAt: null,
    });
    expect(last()?.headers.get('set-cookie')).toMatch(/Max-Age=0|1970/u);
    await expect(ask(api.getProfile)).rejects.toMatchObject(refused);
    const { rows } = await database.admin.query('SELECT FROM member');
    expect(rows).toHaveLength(0);
  });

  it('from the old site opens their profile with the password from there', async () => {
    const people = [
      { Name: 'Ана Стоянова', EMail: EMAIL, Password: await oldHash(PASSWORD) },
      { EMail: 'boyan@example.org', Password: await oldHash(PASSWORD) },
    ];
    const tools = { database, files: memoryFiles(), clock: { now: () => new Date() } };
    await bringOldAccounts(oldSiteExport(people), { isToWrite: true }, tools);

    const { ask, last } = connect();
    expect(await ask(api.signIn, { body: { email: EMAIL, password: PASSWORD } })).toBeTruthy();
    const { profile, broughtOver } = await ask(api.getProfile);
    expect({ profile, broughtOver }).toEqual({
      profile: null,
      broughtOver: { name: 'Ана Стоянова' },
    });
    // Until they have told us their age, nothing else is open to them.
    const body = { name: 'Ана', bornOn: '2020-05-04' };
    const { outcome, leavesAt } = await ask(api.fillInProfile, { body });
    expect(outcome).toBe('too_young');
    expect(last()?.headers.get('set-cookie')).toBeNull();
    expect(leavesAt).not.toBeNull();
    expect((await ask(api.getProfile)).leavesAt).toBe(leavesAt);
    // The date was wrong.
    await ask(api.stay);
    const right = { name: 'Ана', bornOn: '1961-05-04' };
    expect(await ask(api.fillInProfile, { body: right })).toEqual({
      outcome: 'filled_in',
      leavesAt: null,
    });
    const { rows } = await database.admin.query('SELECT name FROM old_account ORDER BY name');
    expect(rows).toEqual([{ name: 'Member 2' }, { name: null }]);
  });

  it('can set a new password, and is then signed out everywhere', async () => {
    const ask = await join();
    const id = randomUUID();
    await ask(api.askForNewPassword, { body: { id, email: EMAIL, language: 'bg' } });
    const body = { token: await letterFor(id), password: NEW_PASSWORD };
    await browser()(api.setNewPassword, { body });

    await expect(ask(api.listSessions)).rejects.toMatchObject(refused);
    const [old, current] = [PASSWORD, NEW_PASSWORD].map((password) => ({
      body: { email: EMAIL, password },
    })) as [{ body: api.Credentials }, { body: api.Credentials }];
    await expect(ask(api.signIn, old)).rejects.toMatchObject(refused);
    expect(await ask(api.signIn, current)).toEqual({});
  });
});

describe('a member for whose account somebody else asks', () => {
  it('stops our team with the link from the letter, once and without signing in', async () => {
    await join();
    const { rows: members } = await database.admin.query<{ id: string }>('SELECT id FROM member');
    const [memberId = ''] = members.map(({ id }) => id);
    const contact = { email: 'somebody@example.org' };
    const lost = { memberId, contact, check: 'seen', by: randomUUID() } as const;
    const id = await database.withSystem('Prepare a test', (tx) =>
      openRecovery(tx, lost, new Date()),
    );
    const { rows: notices } = await database.admin.query<{ id: string }>(
      'SELECT id FROM recovery_notice',
    );
    const post = memoryPost();
    for (const notice of notices) await tellOfRecovery(notice.id, { ...worker(), post });
    expect(post.letters.map(({ to }) => to)).toEqual([EMAIL]);
    const token = post.letters[0]?.text.split('/spri-promyanata#')[1]?.slice(0, 64) ?? '';

    const body = { token };
    const nobody = { token: `${token.slice(0, -1)}${token.endsWith('a') ? 'b' : 'a'}` };
    await expect(browser()(api.objectToRecovery, { body: nobody })).rejects.toMatchObject({
      code: 'not_found',
    });
    expect(await browser()(api.objectToRecovery, { body })).toEqual({});
    await expect(browser()(api.objectToRecovery, { body })).rejects.toMatchObject({
      code: 'conflict',
    });
    const { rows } = await database.admin.query(
      'SELECT id FROM account_recovery WHERE objected_at IS NOT NULL',
    );
    expect(rows).toEqual([{ id }]);
  });
});

describe('a member with a telephone and nothing else', () => {
  it('gets the same account in a browser and in the app', async () => {
    const atHome = browser();
    await atHome(api.signInWithCode, { body: await askForCode(atHome) });
    const { token } = await connect().ask(api.signInWithCodeInApp, {
      body: { ...(await askForCode()), device: 'Телефонът на Ана' },
    });

    expect(await devicesOf(app(token))).toEqual([
      ['Телефонът на Ана', true],
      ['Firefox, Linux', false],
    ]);
    const { rows } = await database.admin.query('SELECT email, phone FROM member');
    expect(rows).toEqual([{ email: null, phone: '+359881234567' }]);
  });

  it('leaves no session behind when somebody else signs in with the same browser', async () => {
    const ask = await join();
    await ask(api.signInWithCode, { body: await askForCode(ask) });
    expect(await devicesOf(ask)).toHaveLength(1);
    expect((await database.admin.query('SELECT FROM session')).rows).toHaveLength(1);
  });

  it('hears which field is wrong, and when a code is of no use any more', async () => {
    const { id, code } = await askForCode();
    const { ask } = connect();
    const wrong = String((Number(code) + 1) % 1_000_000).padStart(6, '0');
    await expect(ask(api.signInWithCode, { body: { id, code: wrong } })).rejects.toMatchObject({
      code: 'bad_request',
      details: { fields: ['body.code'] },
    });
    await ask(api.signInWithCode, { body: { id, code } });
    await expect(ask(api.signInWithCode, { body: { id, code } })).rejects.toMatchObject({
      code: 'not_found',
    });
  });
});

describe('a number that was last confirmed long ago', () => {
  const longAgo = () =>
    database.admin.query("UPDATE member SET phone_proved_at = now() - interval '91 days'");

  it('leads to the old account or to a new one, as the owner of the telephone says', async () => {
    const { ask } = connect();
    await ask(api.signInWithCode, { body: await askForCode() });
    await longAgo();

    const given = await askForCode();
    await expect(connect().ask(api.signInWithCode, { body: given })).rejects.toMatchObject({
      code: 'bad_request',
      details: { fields: ['body.isMine'] },
    });
    await connect().ask(api.signInWithCode, { body: { ...given, isMine: true } });
    expect((await database.admin.query('SELECT FROM member')).rows).toHaveLength(1);
  });

  it('opens a profile only to whoever knows the name in it', async () => {
    const { ask } = connect();
    await ask(api.signInWithCode, { body: await askForCode() });
    await ask(api.fillInProfile, { body: { name: 'Ана Петрова', bornOn: '1950-05-24' } });
    await longAgo();

    const given = { ...(await askForCode()), isMine: true };
    for (const name of [undefined, 'Мария']) {
      await expect(
        connect().ask(api.signInWithCode, { body: { ...given, name } }),
      ).rejects.toMatchObject({ code: 'bad_request', details: { fields: ['body.name'] } });
    }
    const phone = { ...given, name: 'Ана Петрова', device: 'Телефонът на Ана' };
    const { token } = await connect().ask(api.signInWithCodeInApp, { body: phone });
    expect((await app(token)(api.getProfile)).profile?.name).toBe('Ана Петрова');
  });

  it('can not open an account that has an address too', async () => {
    const ask = await join();
    const id = randomUUID();
    await ask(api.askForContactCode, { body: { id, kind: 'phone', phone: NUMBER } });
    await ask(api.changeContact, { body: { id, code: await codeFor(id, textContactCode) } });
    // The seven days in which the change can be taken back are over as well.
    await database.admin.query("UPDATE former_contact SET until = now() - interval '1 day'");
    await longAgo();

    const given = { ...(await askForCode()), device: 'Телефонът на Борис' };
    await expect(
      connect().ask(api.signInWithCodeInApp, { body: { ...given, isMine: true } }),
    ).rejects.toMatchObject({ code: 'sign_in_again' });
    const { token } = await connect().ask(api.signInWithCodeInApp, {
      body: { ...given, isMine: false },
    });

    expect(await app(token)(api.getAccount)).toMatchObject({ email: null, phone: '+359881234567' });
    expect(await ask(api.getAccount)).toMatchObject({ email: EMAIL, phone: null });
  });
});

describe('with what a member signs in', () => {
  const OTHER = 'rada@example.org';
  /** As if the member had signed in a while ago. */
  const wait = () =>
    database.admin.query("UPDATE session SET created_at = created_at - interval '16 minutes'");

  it('can be changed, with a code that goes to the new address', async () => {
    const ask = await join();
    const id = randomUUID();
    const wish = { id, kind: 'email', email: OTHER } as const;
    expect(await ask(api.askForContactCode, { body: wish })).toEqual({ id });
    await ask(api.changeContact, { body: { id, code: await mailedCode(id) } });

    expect(await ask(api.getAccount)).toEqual({
      email: OTHER,
      phone: null,
      hasPassword: true,
      secondStep: null,
      passkeys: [],
      canChangeUntil: expect.stringMatching(/^\d{4}-.*Z$/u) as string,
      leavesAt: null,
      itemsStay: false,
      itemsThatMayStay: 0,
    });
    const credentials = { email: OTHER, password: PASSWORD };
    expect(await browser()(api.signIn, { body: credentials })).toEqual({});
  });

  it('can become a telephone alone', async () => {
    const ask = await join();
    const id = randomUUID();
    await ask(api.askForContactCode, { body: { id, kind: 'phone', phone: NUMBER } });
    await ask(api.changeContact, { body: { id, code: await codeFor(id, textContactCode) } });
    await ask(api.removeContact, { params: { kind: 'email' } });

    expect(await ask(api.getAccount)).toMatchObject({
      email: null,
      phone: '+359881234567',
      hasPassword: false,
    });
    const last = ask(api.removeContact, { params: { kind: 'phone' } });
    await expect(last).rejects.toMatchObject({ code: 'conflict', status: 409 });
  });

  it('can be another password, and only this device stays signed in', async () => {
    const [atHome, atWork] = [await join(), browser()];
    await atWork(api.signIn, { body: { email: EMAIL, password: PASSWORD } });
    await atWork(api.changePassword, { body: { password: NEW_PASSWORD } });

    await expect(atHome(api.listSessions)).rejects.toMatchObject(refused);
    expect(await devicesOf(atWork)).toHaveLength(1);
    const credentials = { email: EMAIL, password: NEW_PASSWORD };
    expect(await atHome(api.signIn, { body: credentials })).toEqual({});
  });

  it('changes only soon after signing in', async () => {
    const ask = await join();
    await wait();
    expect(await ask(api.getAccount)).toMatchObject({ canChangeUntil: null });
    const id = randomUUID();
    const answers = [
      ask(api.askForContactCode, { body: { id, kind: 'email', email: OTHER } }),
      ask(api.removeContact, { params: { kind: 'email' } }),
      ask(api.changePassword, { body: { password: NEW_PASSWORD } }),
    ];
    const again = { code: 'sign_in_again', status: 401 };
    await Promise.all(answers.map((answer) => expect(answer).rejects.toMatchObject(again)));
  });

  it('is nobody else’s business', async () => {
    const { ask } = connect();
    await expect(ask(api.getAccount)).rejects.toMatchObject(refused);
    const boris = await join(browser(), 'boris@example.org');
    const [ana, id] = [await join(), randomUUID()];
    await ana(api.askForContactCode, { body: { id, kind: 'email', email: OTHER } });
    const stolen = { id, code: await mailedCode(id) };
    await expect(boris(api.changeContact, { body: stolen })).rejects.toMatchObject({
      code: 'not_found',
    });
  });

  it('can not be used to keep the mailbox of somebody else busy', async () => {
    const [ana, boris] = [await join(), await join(browser(), 'boris@example.org')];
    const wish = (ask: api.Client) =>
      ask(api.askForContactCode, { body: { id: randomUUID(), kind: 'email', email: OTHER } });
    for (let time = 1; time <= 5; time += 1) await wish(ana);
    await expect(wish(boris)).rejects.toMatchObject({ code: 'rate_limited' });
  });
});

describe('a member who wants to leave', () => {
  it('keeps the profile for a while, and can think again', async () => {
    const ask = await join();
    await ask(api.leave, { query: {} });
    const leaving = expect.stringMatching(/^\d{4}-.*Z$/u) as string;
    expect(await ask(api.getAccount)).toMatchObject({ leavesAt: leaving });
    expect(await ask(api.getProfile)).toMatchObject({ leavesAt: leaving });

    // Anybody who still signs in is asked, and not kept out.
    const other = browser();
    await other(api.signIn, { body: { email: EMAIL, password: PASSWORD } });
    await other(api.stay);
    expect(await ask(api.getAccount)).toMatchObject({ leavesAt: null });
  });

  it('can leave what everybody sees to the archive', async () => {
    const ask = await join();
    expect(await ask(api.getAccount)).toMatchObject({ itemsStay: false, itemsThatMayStay: 0 });
    await ask(api.leave, { query: { items: 'stay' } });
    expect(await ask(api.getAccount)).toMatchObject({ itemsStay: true });

    // The last word counts.
    await ask(api.leave, { query: { items: 'go' } });
    expect(await ask(api.getAccount)).toMatchObject({ itemsStay: false });
  });

  it('says so only soon after signing in, but may stay at any time', async () => {
    const ask = await join();
    await ask(api.leave, { query: {} });
    vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + 60 * 60 * 1000 });
    try {
      await ask(api.stay);
      const again = { code: 'sign_in_again', status: 401 };
      await expect(ask(api.leave, { query: {} })).rejects.toMatchObject(again);
    } finally {
      vi.useRealTimers();
    }
  });

  it('is nobody else', async () => {
    const { ask } = connect();
    await Promise.all(
      [ask(api.leave, { query: {} }), ask(api.stay)].map((answer) =>
        expect(answer).rejects.toMatchObject(refused),
      ),
    );
  });
});

describe('a member who wants to know what we keep', () => {
  it('gets a copy of their own data, and of nobody else', async () => {
    const ask = await join();
    const { madeAt, sections } = await ask(api.copyAccount, { body: { language: 'en' } });
    expect(Math.abs(Date.parse(madeAt) - Date.now())).toBeLessThan(60_000);
    expect(sections.map(({ title }) => title)).toEqual(['Profile', 'Where you signed in']);
    expect(sections[0]?.entries.flat()).toContainEqual({
      name: 'member.email',
      title: 'E-mail',
      value: EMAIL,
      text: EMAIL,
    });

    const { ask: stranger } = connect();
    await expect(stranger(api.copyAccount, { body: { language: 'en' } })).rejects.toMatchObject(
      refused,
    );
  });
});

describe('a member with an authenticator app', () => {
  const credentials = { email: EMAIL, password: PASSWORD };

  /** Turns the second step on. The app shows its next code, because each code counts once. */
  async function addApp(ask: api.Client) {
    const { key } = await ask(api.addAuthenticator);
    const shown = (later = 0) => shownByApp(key, new Date(Date.now() + later));
    const { recoveryCodes } = await ask(api.confirmAuthenticator, { body: { code: shown() } });
    return { recoveryCodes, next: () => shown(30_000) };
  }

  /** What the first step brings. */
  const half = (answer: Promise<unknown>) =>
    answer.then(
      () => undefined,
      (error: unknown) => (error as api.Refusal).details.secondStep?.id,
    );

  it('signs in with two steps', async () => {
    const atHome = await join();
    const { next } = await addApp(atHome);
    const { ask, last } = connect({ 'user-agent': FIREFOX });

    const id = await half(ask(api.signIn, { body: credentials }));
    expect(last()?.status).toBe(401);
    expect(last()?.headers.getSetCookie()).toEqual([]);
    await expect(ask(api.listSessions)).rejects.toMatchObject(refused);

    expect(await ask(api.finishSignIn, { body: { id: String(id), code: next() } })).toEqual({});
    expect(
      last()
        ?.headers.getSetCookie()
        .map((cookie) => cookie.split('=', 1).join()),
    ).toEqual(['__Host-session', '__Host-known']);
    expect(await devicesOf(ask)).toHaveLength(2);
  });

  it('does so in the app on the telephone too', async () => {
    const { recoveryCodes } = await addApp(await join());
    const device = 'Телефонът на Ана';
    const { ask } = connect();
    const id = await half(ask(api.signInWithApp, { body: { ...credentials, device } }));

    const body = { id: String(id), code: recoveryCodes[0] ?? '', device };
    const { token } = await ask(api.finishSignInInApp, { body });
    expect(await devicesOf(app(token))).toContainEqual([device, true]);
    const { secondStep } = await app(token)(api.getAccount);
    expect(secondStep).toMatchObject({ recoveryCodesLeft: 9 });
  });

  it('can get new recovery codes, and can do without the app again', async () => {
    const ask = await join();
    const { recoveryCodes: old } = await addApp(ask);
    const { recoveryCodes } = await ask(api.renewRecoveryCodes);
    expect(recoveryCodes).toHaveLength(10);
    expect(recoveryCodes).not.toEqual(old);

    expect(await ask(api.removeAuthenticator)).toEqual({});
    expect(await ask(api.getAccount)).toMatchObject({ secondStep: null });
    expect(await browser()(api.signIn, { body: credentials })).toEqual({});
  });
});

describe('a member with a passkey', () => {
  const WINDOWS = `Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:140.0) Gecko/20100101 Firefox/140.0`;
  const signInWith = async (ask: api.Client, passkey: TestPasskey) =>
    ask(api.signInWithPasskey, { body: passkey.answer(await ask(api.askPasskey)) });

  async function addPasskey(ask: api.Client) {
    const passkey = testPasskey({ origin: 'http://localhost:3000' });
    await ask(api.addPasskey, { body: passkey.made(await ask(api.beginPasskey)) });
    return passkey;
  }

  it('signs in with it alone, and sees it in the profile', async () => {
    const passkey = await addPasskey(await join());

    const { ask, last } = connect({ 'user-agent': WINDOWS });
    expect(await signInWith(ask, passkey)).toEqual({});
    expect(last()?.status).toBe(201);
    expect(
      last()
        ?.headers.getSetCookie()
        .map((cookie) => cookie.split('=', 1).join()),
    ).toEqual(['__Host-session', '__Host-known']);

    expect(await devicesOf(ask)).toContainEqual(['Firefox, Windows', true]);
    const { passkeys } = await ask(api.getAccount);
    expect(passkeys).toMatchObject([{ device: 'Firefox, Linux' }]);
    expect(passkeys[0]?.lastUsedAt).toMatch(/Z$/u);
  });

  it('does not sign in with it once it is removed', async () => {
    const ask = await join();
    const passkey = await addPasskey(ask);
    const { passkeys } = await ask(api.getAccount);
    await ask(api.removePasskey, { params: { id: String(passkeys[0]?.id) } });

    expect(await ask(api.getAccount)).toMatchObject({ passkeys: [] });
    await expect(signInWith(browser(), passkey)).rejects.toMatchObject({ code: 'not_found' });
  });

  it('can only be somebody who has signed in', async () => {
    const stranger = browser();
    await expect(stranger(api.beginPasskey)).rejects.toMatchObject(refused);
    await expect(addPasskey(stranger)).rejects.toMatchObject(refused);
  });
});

describe('whoever asks for codes', () => {
  const from = (place: number) => connect({ 'x-forwarded-for': `192.0.2.${place}` }).ask;
  const wish = (place: number, phone: string) =>
    from(place)(api.askForCode, { body: { id: randomUUID(), phone, language: 'bg' } });
  const refusedToo = { code: 'rate_limited', status: 429 };

  it('can not keep one telephone ringing, however its number is written', async () => {
    for (let place = 1; place <= 5; place += 1) await wish(place, NUMBER);

    await expect(wish(6, '+359 881 234 567')).rejects.toMatchObject(refusedToo);
    expect(await wish(6, '0887654321')).toHaveProperty('id');
  });

  it('can not keep a member out who has used this browser before', async () => {
    const atHome = browser();
    await atHome(api.signInWithCode, { body: await askForCode(atHome) });
    for (let place = 1; place <= 4; place += 1) await wish(place, NUMBER);

    await expect(wish(5, NUMBER)).rejects.toMatchObject(refusedToo);
    expect(await askForCode(atHome)).toMatchObject({ code: /^\d{6}$/u });
  });

  it('can not spend all our money, from many places and for many telephones', async () => {
    const number = (n: number) => `0887${String(n).padStart(6, '0')}`;
    for (let n = 1; n <= 60; n += 1) await wish(n, number(n));

    await expect(wish(61, number(61))).rejects.toMatchObject(refusedToo);
  });
});

describe('whoever is not a member', () => {
  it('hears the same about an address with an account and one without', async () => {
    await join();
    const answers = [EMAIL, 'nobody@example.org'].map(async (email) => {
      const { ask, last } = connect();
      const body = { email, password: 'грешна тайна дума' };
      await expect(ask(api.signIn, { body })).rejects.toMatchObject(refused);
      const { error } = (await last()?.json()) as api.ErrorBody;
      return { ...error, requestId: '', cookie: last()?.headers.get('set-cookie') };
    });
    const [known, unknown] = await Promise.all(answers);
    expect(known).toEqual(unknown);
  });

  it('can not go on trying one address from many places', async () => {
    const from = (place: number) => connect({ 'x-forwarded-for': `192.0.2.${place}` }).ask;
    const wish = (place: number, email = EMAIL) =>
      from(place)(api.askForNewPassword, { body: { id: randomUUID(), email, language: 'bg' } });
    for (let place = 1; place <= 5; place += 1) await wish(place);

    await expect(wish(6)).rejects.toMatchObject({ code: 'rate_limited', status: 429 });
    expect(await wish(6, 'boris@example.org')).toHaveProperty('id');
  });

  // It really checks a hundred passwords, and each check is slow on purpose.
  it('can not shut a member out by guessing the password', { timeout: 20_000 }, async () => {
    const atHome = await join();
    const credentials = { email: EMAIL, password: PASSWORD };
    const guess = async (n: number) => {
      const { ask } = connect({ 'x-forwarded-for': `192.0.2.${n}` });
      const body = { email: EMAIL, password: `грешна тайна дума ${n}` };
      return ask(api.signIn, { body }).catch((error: unknown) => (error as api.Refusal).code);
    };
    const answers = await Promise.all(Array.from({ length: 101 }, (_, n) => guess(n)));
    expect(answers.filter((answer) => answer === 'unauthenticated')).toHaveLength(100);
    expect(answers.filter((answer) => answer === 'rate_limited')).toHaveLength(1);

    // Where the member has been before, the guesses of others do not count.
    expect(await atHome(api.signIn, { body: credentials })).toEqual({});
    // Anywhere else a letter opens the way.
    const atWork = browser();
    await expect(atWork(api.signIn, { body: credentials })).rejects.toMatchObject({
      code: 'rate_limited',
    });
    const id = randomUUID();
    await atWork(api.askForNewPassword, { body: { id, email: EMAIL, language: 'bg' } });
    const body = { token: await letterFor(id), password: NEW_PASSWORD };
    await atWork(api.setNewPassword, { body });
    const renewed = { email: EMAIL, password: NEW_PASSWORD };
    expect(await atWork(api.signIn, { body: renewed })).toEqual({});
  });
});
