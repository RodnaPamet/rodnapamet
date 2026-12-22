import { PASSKEY_MINUTES } from '@rodnapamet/domain';
import { describe, expect, it } from 'vitest';
import { accountOf, askPasskey, signInWithPasskey } from '../../src/accounts/index.ts';
import { testPasskey, type TestPasskey } from '../../src/testing/index.ts';
import { accounts, BROWSER, count, EMAIL, NUMBER, PHONE } from './tools.ts';

const GONE = { code: 'not_found' };
const WRONG = { code: 'bad_request', details: {} };
const MINUTE = 60_000;

describe('signing in with a passkey', () => {
  it('begins a session, and says what this browser may remember', async () => {
    const { join, change, makePasskey, enterByPasskey, whoHas, signedIn } = await accounts();
    const session = await join();
    await change(session, { phone: NUMBER });
    const passkey = await makePasskey(session);
    const { session: next, contacts } = await enterByPasskey(passkey);

    expect(contacts).toEqual([EMAIL, NUMBER]);
    expect((await whoHas(next))?.member).toEqual((await signedIn(session)).member);
  });

  it('works for members who have only a telephone', async () => {
    const { enterByPhone, makePasskey, enterByPasskey } = await accounts();
    const { contacts } = await enterByPasskey(await makePasskey(await enterByPhone()));

    expect(contacts).toEqual([NUMBER]);
  });

  it('stands for both steps', async () => {
    const { join, addApp, makePasskey, enterByPasskey, database } = await accounts();
    const session = await join();
    await addApp(session);
    const passkey = await makePasskey(session);

    expect(await enterByPasskey(passkey)).toHaveProperty('session.token');
    expect(await count(database, 'half_session')).toBe(0);
  });

  it('ends the session that this browser had before', async () => {
    const { join, makePasskey, enterByPasskey, signedIn, whoHas } = await accounts();
    const session = await join();
    const passkey = await makePasskey(session);
    const { session: before } = await signedIn(session);
    await enterByPasskey(passkey, {}, { ...BROWSER, session: before });

    expect(await whoHas(session)).toBeUndefined();
  });

  it('shows the member when it was used last', async () => {
    const { join, makePasskey, enterByPasskey, signedIn, clock, tools } = await accounts();
    const session = await join();
    const since = clock.now().toISOString();
    const passkey = await makePasskey(session);
    expect((await accountOf(await signedIn(session), tools)).passkeys).toMatchObject([
      { device: PHONE.name, since, lastUsedAt: null },
    ]);
    clock.advance(MINUTE);
    await enterByPasskey(passkey);

    expect((await accountOf(await signedIn(session), tools)).passkeys).toMatchObject([
      { since, lastUsedAt: clock.now().toISOString() },
    ]);
  });
});

describe('a passkey that gets nobody in', () => {
  it('is one that we do not know', async () => {
    const { join, makePasskey, enterByPasskey } = await accounts();
    await makePasskey(await join());

    await expect(enterByPasskey(testPasskey())).rejects.toMatchObject(GONE);
  });

  it('is one for another page, or from a device that did not look who asks', async () => {
    const { join, makePasskey, enterByPasskey } = await accounts();
    const passkey = await makePasskey(await join());

    for (const lies of [{ origin: 'https://site.example' }, { flags: 1 }]) {
      await expect(enterByPasskey(passkey, lies)).rejects.toMatchObject(WRONG);
    }
  });

  it('answers a question that nobody here has asked', async () => {
    const { join, makePasskey, enterByPasskey, tools } = await accounts();
    const passkey = await makePasskey(await join());
    const { challenge } = askPasskey({ ...tools, linkSecret: 'the secret of another site' });

    for (const lie of ['', 'question', challenge]) {
      const entering = enterByPasskey(passkey, { challenge: lie });
      await expect(entering).rejects.toMatchObject(WRONG);
    }
  });

  it('answers too late', async () => {
    const { join, makePasskey, clock, tools } = await accounts();
    const session = await join();
    const [quick, slow] = [await makePasskey(session), await makePasskey(session)];
    const question = askPasskey(tools);
    const enter = (passkey: TestPasskey) =>
      signInWithPasskey(passkey.answer(question), BROWSER, tools);
    clock.advance(PASSKEY_MINUTES * MINUTE - 1);
    expect(await enter(quick)).toHaveProperty('session.token');
    clock.advance(1);

    await expect(enter(slow)).rejects.toMatchObject(WRONG);
  });

  it('answers the same question again, or an older one', async () => {
    const { join, makePasskey, clock, tools } = await accounts();
    const passkey = await makePasskey(await join());
    const older = passkey.answer(askPasskey(tools));
    clock.advance(1000);
    const answer = passkey.answer(askPasskey(tools));
    // Two requests at the same moment are one answer that somebody has copied.
    const entering = [answer, answer].map((each) => signInWithPasskey(each, BROWSER, tools));
    const outcomes = await Promise.allSettled(entering);
    expect(outcomes.map(({ status }) => status).sort()).toEqual(['fulfilled', 'rejected']);

    for (const each of [older, answer]) {
      await expect(signInWithPasskey(each, BROWSER, tools)).rejects.toMatchObject(WRONG);
    }
  });

  it('counts less than it did before', async () => {
    const { join, makePasskey, enterByPasskey, clock } = await accounts();
    const passkey = await makePasskey(await join());
    const enter = (counter: number) => {
      clock.advance(1000);
      return enterByPasskey(passkey, { counter });
    };
    await enter(0);
    await enter(7);
    for (const counter of [0, 6, 7]) await expect(enter(counter)).rejects.toMatchObject(WRONG);

    expect(await enter(8)).toHaveProperty('session.token');
  });
});
