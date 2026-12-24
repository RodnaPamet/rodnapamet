import type { SignedIn } from '@rodnapamet/db';
import { describe, expect, it } from 'vitest';
import { endOtherSessions, endSession, sessionsOf, signOut } from '../../src/accounts/index.ts';
import { accounts, BROWSER, DAY, PHONE } from './tools.ts';

/** A member with a browser and a telephone. */
async function twoDevices() {
  const all = await accounts();
  const browser = await all.join();
  all.clock.advance(DAY);
  const phone = await all.enter(PHONE);
  const signedIn = await all.whoHas(phone);
  if (!signedIn) throw new Error('Nobody is signed in.');
  return { ...all, browser, phone, ...signedIn };
}

const devices = async ({ tools }: Awaited<ReturnType<typeof accounts>>, signedIn: SignedIn) =>
  (await sessionsOf(signedIn, tools)).map(({ device }) => device);

describe('the list of devices', () => {
  it('begins with the one that was used last', async () => {
    const all = await twoDevices();
    const { tools, clock, session } = all;

    expect(await devices(all, all)).toEqual([PHONE.name, BROWSER.name]);
    const [phone, browser] = await sessionsOf(all, tools);
    expect(phone).toEqual({
      id: session,
      kind: 'app',
      device: PHONE.name,
      isCurrent: true,
      createdAt: clock.now().toISOString(),
      lastUsedAt: clock.now().toISOString(),
    });
    expect(browser).toMatchObject({ kind: 'web', isCurrent: false });
  });

  it('has only those of the member', async () => {
    const all = await twoDevices();
    const other = await all.whoHas(await all.join('boris@example.org'));

    expect(other && (await devices(all, other))).toEqual([BROWSER.name]);
  });

  it('leaves out those that are signed out by now', async () => {
    const all = await twoDevices();
    all.clock.advance(29 * DAY);

    expect(await devices(all, all)).toEqual([PHONE.name]);
  });
});

describe('ending a session', () => {
  it('signs out that device and no other', async () => {
    const { tools, member, session, browser, phone, whoHas } = await twoDevices();
    await endSession(member, session, tools);

    expect(await whoHas(phone)).toBeUndefined();
    expect(await whoHas(browser)).toBeDefined();
  });

  it('does not work with a session of somebody else', async () => {
    const { tools, join, member, whoHas } = await twoDevices();
    const theirs = await join('boris@example.org');
    const { session = '' } = (await whoHas(theirs)) ?? {};

    await expect(endSession(member, session, tools)).rejects.toMatchObject({
      code: 'not_found',
    });
    expect(await whoHas(theirs)).toBeDefined();
  });

  it('of this device can be done twice', async () => {
    const { tools, member, session, browser, phone, whoHas } = await twoDevices();
    await signOut({ member, session }, tools);
    await signOut({ member, session }, tools);

    expect(await whoHas(phone)).toBeUndefined();
    expect(await whoHas(browser)).toBeDefined();
  });

  it('can end all but this one', async () => {
    const { tools, join, member, session, browser, phone, whoHas } = await twoDevices();
    const theirs = await join('boris@example.org');
    await endOtherSessions({ member, session }, tools);

    expect(await whoHas(browser)).toBeUndefined();
    expect(await whoHas(phone)).toBeDefined();
    expect(await whoHas(theirs)).toBeDefined();
  });
});
