import { randomUUID } from 'node:crypto';
import * as api from '@rodnapamet/contracts';
import { answerProof } from '@rodnapamet/core/accounts/letters';
import { memoryPost } from '@rodnapamet/core/testing';
import { testDatabase, type TestDatabase } from '@rodnapamet/db/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { connect, useDatabase } from './connect.ts';

const LINK_SECRET = 'only for this test, and long enough for it';
const FIREFOX = 'Mozilla/5.0 (X11; Linux x86_64; rv:140.0) Gecko/20100101 Firefox/140.0';
const EMAIL = 'ana@example.org';
const [PASSWORD, NEW_PASSWORD] = ['три синджира роби', 'покарали синджир роби'];

let database: TestDatabase;

beforeEach(async () => {
  vi.resetModules();
  vi.spyOn(process.stdout, 'write').mockReturnValue(true);
  vi.stubEnv('RATE_LIMIT_SECRET', 'also only for this test, and long enough');
  vi.stubEnv('LINK_SECRET', LINK_SECRET);
  database = await testDatabase();
  useDatabase(database);
});

const browser = () => connect({ 'user-agent': FIREFOX }).ask;
const app = (token: string) => connect({ authorization: `Bearer ${token}` }).ask;

/** The token in the letter that the worker writes. */
async function letterFor(id: string) {
  const post = memoryPost();
  await answerProof(id, {
    database,
    post,
    clock: { now: () => new Date() },
    linkSecret: LINK_SECRET,
    siteUrl: 'https://example.test',
    teamMailbox: 'team@example.org',
  });
  return /#(?<token>[\w-]{64})/u.exec(post.letters[0]?.text ?? '')?.groups?.['token'] ?? '';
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
});
