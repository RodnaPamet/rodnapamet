import * as api from '@rodnapamet/contracts';
import { sendIdentityCode } from '@rodnapamet/core/accounts/letters';
import { asSettings, memoryPost, testProviders, type Said } from '@rodnapamet/core/testing';
import { testDatabase, type TestDatabase } from '@rodnapamet/db/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { bring, connect, useDatabase } from './connect.ts';

const LINK_SECRET = 'only for this test, and long enough for it';
const clock = { now: () => new Date() };
const GMAIL = { sub: '1', email: 'ana@gmail.com', email_verified: true };

let database: TestDatabase;
let elsewhere: Awaited<ReturnType<typeof testProviders>>;

beforeEach(async () => {
  vi.resetModules();
  vi.spyOn(process.stdout, 'write').mockReturnValue(true);
  elsewhere = await testProviders(clock.now);
  vi.stubGlobal('fetch', elsewhere.fetch);
  const secrets = {
    RATE_LIMIT_SECRET: 'also only for this test, and long enough',
    LINK_SECRET,
    SECOND_STEP_KEYS: 'this-one-too-and-just-as-long-as-the-others',
  };
  for (const [name, value] of Object.entries({ ...secrets, ...asSettings(elsewhere.keys) })) {
    vi.stubEnv(name, value);
  }
  database = await testDatabase();
  useDatabase(database);
});

/** What the provider makes the browser send us, as a page of theirs and without our cookies. */
const comeBack = (brought: Record<string, string>) =>
  bring(
    new Request(`https://example.test${api.returnFromProvider.path}`, {
      method: 'POST',
      headers: { 'sec-fetch-site': 'cross-site' },
      body: new URLSearchParams(brought),
    }),
  );

/** Goes to a provider, signs in there and comes back to the page that finishes the visit. */
async function visit(ask: api.Client, said: Said, language: 'bg' | 'en' = 'bg') {
  const { address } = await ask(api.goToProvider, { body: { provider: 'google', language } });
  const response = await comeBack(elsewhere.agree(address, said));
  const [page, brought] = response.headers.get('location')?.split('#') ?? [];
  const { code = '', state = '' } = Object.fromEntries(new URLSearchParams(brought));
  return { status: response.status, page, body: { code, state } };
}

const devicesOf = async (ask: api.Client) => (await ask(api.listSessions)).sessions.length;

describe('a visit to Google or Apple', () => {
  it('ends on a page of ours, which signs the same browser in', async () => {
    const { ask } = connect();
    const { status, page, body } = await visit(ask, GMAIL);
    expect([status, page]).toEqual([303, '/vhod-s-profil']);
    expect(await ask(api.signInWithProvider, { body })).toEqual({ letter: null });
    expect(await devicesOf(ask)).toBe(1);
  });

  it('comes back to the language in which it began', async () => {
    expect((await visit(connect().ask, GMAIL, 'en')).page).toBe('/en/sign-in-with-profile');
  });

  it('is worth nothing in another browser', async () => {
    const { body } = await visit(connect().ask, GMAIL);
    const [stranger, another] = [connect().ask, connect().ask];
    await visit(another, GMAIL);
    for (const ask of [stranger, another]) {
      await expect(ask(api.signInWithProvider, { body })).rejects.toMatchObject({ status: 404 });
      await expect(devicesOf(ask)).rejects.toMatchObject({ status: 401 });
    }
  });

  it('that somebody breaks off leads to the same page, with nothing to finish', async () => {
    const { ask } = connect();
    const { address } = await ask(api.goToProvider, {
      body: { provider: 'google', language: 'bg' },
    });
    const state = new URL(address).searchParams.get('state') ?? '';
    const response = await comeBack({ state, error: 'access_denied' });
    expect(response.headers.get('location')).toBe('/vhod-s-profil');
  });

  it('asks for a code if the mailbox is somewhere else', async () => {
    const { ask } = connect();
    const { body } = await visit(ask, { ...GMAIL, email: 'ana@example.org' });
    const { letter } = await ask(api.signInWithProvider, { body });
    expect(letter).toMatchObject({ email: 'ana@example.org' });
    await expect(devicesOf(ask)).rejects.toMatchObject({ status: 401 });

    const [id, post] = [letter?.id ?? '', memoryPost()];
    const site = { siteUrl: 'https://example.test', teamMailbox: 'team@example.org' };
    await sendIdentityCode(id, { database, post, clock, linkSecret: LINK_SECRET, ...site });
    const code = /\d{3} ?\d{3}/u.exec(post.letters[0]?.text ?? '')?.[0] ?? '';
    await ask(api.signInWithMailedCode, { body: { id, code } });
    expect(await devicesOf(ask)).toBe(1);
  });

  it('is not possible while we have no keys', async () => {
    vi.stubEnv('GOOGLE_SIGN_IN', undefined);
    const body = { provider: 'google', language: 'bg' } as const;
    await expect(connect().ask(api.goToProvider, { body })).rejects.toMatchObject({ status: 503 });
  });
});
