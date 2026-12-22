import { MOST_PASSKEYS } from '@rodnapamet/domain';
import { describe, expect, it } from 'vitest';
import {
  accountOf,
  addPasskey,
  askPasskey,
  beginPasskey,
  removePasskey,
} from '../../src/accounts/index.ts';
import { testPasskey } from '../../src/testing/index.ts';
import { accounts, count, DAY, EMAIL, HOUR, NUMBER, PHONE } from './tools.ts';

const GONE = { code: 'not_found' };
const WRONG = { code: 'bad_request', details: {} };
const STALE = { code: 'sign_in_again' };
const FULL = { code: 'conflict' };

describe('making a passkey', () => {
  it('begins with what the device needs to know', async () => {
    const { join, signedIn, tools } = await accounts();
    const who = await signedIn(await join());
    const { user, ...wish } = await beginPasskey(who, tools);

    expect(Buffer.from(user.id, 'base64url').toString()).toBe(who.member.id);
    expect(user).toMatchObject({ name: EMAIL, displayName: EMAIL });
    expect(wish).toMatchObject({
      rp: { id: 'site.invalid' },
      authenticatorSelection: { residentKey: 'required', userVerification: 'required' },
      excludeCredentials: [],
      attestation: 'none',
    });
  });

  it('names the telephone where there is no address', async () => {
    const { enterByPhone, signedIn, tools } = await accounts();
    const { user } = await beginPasskey(await signedIn(await enterByPhone()), tools);

    expect(user.name).toBe(NUMBER);
  });

  it('tells the device which ones there are already, and the member about each', async () => {
    const { join, signedIn, makePasskey, notices, tools } = await accounts();
    const session = await join();
    const { id } = await makePasskey(session);
    const { excludeCredentials } = await beginPasskey(await signedIn(session), tools);

    expect(excludeCredentials).toEqual([{ type: 'public-key', id }]);
    expect(await notices()).toEqual({
      letters: [{ to: EMAIL, subject: 'Нов ключ за достъп' }],
      messages: [],
    });
  });

  it('needs a new session', async () => {
    const { join, signedIn, clock, tools } = await accounts();
    const session = await join();
    clock.advance(HOUR);

    await expect(beginPasskey(await signedIn(session), tools)).rejects.toMatchObject(STALE);
  });

  it('works only for whoever has begun, and soon after', async () => {
    const { join, enter, signedIn, clock, tools } = await accounts();
    const who = await signedIn(await join());
    const others = await Promise.all([join('boris@example.org'), enter()]);
    const passkey = testPasskey();
    const made = passkey.made(await beginPasskey(who, tools));
    for (const other of others) {
      const adding = addPasskey(await signedIn(other), made, '', tools);
      await expect(adding).rejects.toMatchObject(WRONG);
    }
    // The question at the door is not the one for a new passkey.
    const { rpId, challenge } = askPasskey(tools);
    const atTheDoor = passkey.made({ rp: { id: rpId, name: '' }, challenge });
    await expect(addPasskey(who, atTheDoor, '', tools)).rejects.toMatchObject(WRONG);
    clock.advance(HOUR / 12);

    await expect(addPasskey(who, made, '', tools)).rejects.toMatchObject(WRONG);
  });

  it('refuses what is not a passkey, and one that we have already', async () => {
    const { join, signedIn, makePasskey, tools, database } = await accounts();
    const session = await join();
    const who = await signedIn(session);
    const passkey = testPasskey();
    const made = passkey.made(await beginPasskey(who, tools), { flags: 0 });
    await expect(addPasskey(who, made, '', tools)).rejects.toMatchObject(WRONG);
    await makePasskey(session, passkey);

    await expect(makePasskey(session, passkey)).rejects.toMatchObject(FULL);
    await expect(makePasskey(await join('boris@example.org'), passkey)).rejects.toMatchObject(FULL);
    expect(await count(database, 'passkey')).toBe(1);
    expect(await count(database, 'account_notice')).toBe(1);
  });

  it('stops where nobody needs more', async () => {
    const { join, signedIn, makePasskey, tools, database } = await accounts();
    const session = await join();
    const who = await signedIn(session);
    const late = testPasskey().made(await beginPasskey(who, tools));
    for (let made = 0; made < MOST_PASSKEYS; made += 1) await makePasskey(session);

    await expect(beginPasskey(who, tools)).rejects.toMatchObject(FULL);
    await expect(addPasskey(who, late, '', tools)).rejects.toMatchObject(FULL);
    expect(await count(database, 'passkey')).toBe(MOST_PASSKEYS);
  });
});

describe('removing a passkey', () => {
  it('leaves the others, and is told to the member', async () => {
    const { join, signedIn, makePasskey, enterByPasskey, notices, clock, tools } = await accounts();
    const session = await join();
    const first = await makePasskey(session);
    clock.advance(1000);
    const last = await makePasskey(session, testPasskey(), { kind: 'web', name: '' });
    await notices();
    const who = await signedIn(session);
    const [newest] = (await accountOf(who, tools)).passkeys;
    await removePasskey(who, newest?.id ?? '', tools);

    expect((await accountOf(who, tools)).passkeys).toMatchObject([{ device: PHONE.name }]);
    await expect(enterByPasskey(last)).rejects.toMatchObject(GONE);
    expect(await enterByPasskey(first)).toHaveProperty('session.token');
    expect((await notices()).letters).toEqual([{ to: EMAIL, subject: 'Махнат ключ за достъп' }]);
  });

  it('works only for ones own, and with a new session', async () => {
    const { join, signedIn, makePasskey, clock, tools } = await accounts();
    const session = await join();
    await makePasskey(session);
    const who = await signedIn(session);
    const id = (await accountOf(who, tools)).passkeys[0]?.id ?? '';
    const other = await signedIn(await join('boris@example.org'));
    await expect(removePasskey(other, id, tools)).rejects.toMatchObject(GONE);
    expect((await accountOf(other, tools)).passkeys).toEqual([]);
    clock.advance(HOUR);

    await expect(removePasskey(who, id, tools)).rejects.toMatchObject(STALE);
    expect((await accountOf(who, tools)).passkeys).toHaveLength(1);
  });
});

it('goes away with a new password if it is not older than a week', async () => {
  const { join, enter, makePasskey, enterByPasskey, takeBack, clock } = await accounts();
  const old = await makePasskey(await join());
  clock.advance(7 * DAY);
  const young = await makePasskey(await enter());
  await takeBack();

  await expect(enterByPasskey(young)).rejects.toMatchObject(GONE);
  expect(await enterByPasskey(old)).toHaveProperty('session.token');
});
