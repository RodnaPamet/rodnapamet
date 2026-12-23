import { randomUUID } from 'node:crypto';
import { CODE_MINUTES } from '@rodnapamet/domain';
import { describe, expect, it } from 'vitest';
import {
  confirmApp,
  signInWithCode,
  signInWithMailedCode,
  startApp,
} from '../../src/accounts/index.ts';
import { MOST_TRIES } from '../../src/accounts/phone-code.ts';
import {
  accounts,
  BROWSER,
  count,
  DAY,
  EMAIL,
  HALF_MINUTE,
  halfOf,
  NUMBER,
  OTHER_PASSWORD,
  PHONE,
} from './tools.ts';

const GONE = { code: 'not_found' };
const WRONG = { code: 'bad_request', details: { fields: ['body.code'] } };
const MISSED = 'Няколко грешни кода при влизане';

/** Somebody who needs an app from now on. */
async function withApp() {
  const site = await accounts();
  const session = await site.join();
  const { app, recoveryCodes } = await site.addApp(session);
  await site.notices();
  /** Never the right one, neither now nor half a minute before or after. */
  const wrong = 'wrong';
  const missOften = async (times: number) => {
    const half = await halfOf(site.enter());
    for (let time = 0; time < times; time++) {
      await expect(site.finish(half, wrong)).rejects.toMatchObject(WRONG);
    }
    return half;
  };
  return { ...site, session, app, recoveryCodes, wrong, missOften };
}

describe('the second step', () => {
  it('begins the session, for which the password alone is not enough', async () => {
    const { session: first, enter, finish, app, whoHas, database } = await withApp();
    const before = await count(database, 'session');
    const half = await halfOf(enter());
    expect(await count(database, 'session')).toBe(before);
    const { session, contacts } = await finish(half, app());

    expect((await whoHas(session))?.member).toEqual((await whoHas(first))?.member);
    expect(contacts).toEqual([EMAIL]);
    expect(await count(database, 'half_session')).toBe(0);
  });

  it('comes after a code by phone, and after Google and its code by letter', async () => {
    const { session, change, wishCode, enterWith, mailedCode, finish, app, ...site } =
      await withApp();
    await change(session, { phone: NUMBER });
    const byPhone = await halfOf(signInWithCode(await wishCode(), PHONE, site.tools));
    expect((await finish(byPhone, app(), PHONE)).contacts).toEqual([EMAIL, NUMBER]);

    site.clock.advance(HALF_MINUTE);
    const { letter } = await enterWith({ sub: 'g-1', email: EMAIL });
    const byLetter = await halfOf(
      signInWithMailedCode(await mailedCode(letter?.id ?? ''), BROWSER, site.tools),
    );
    expect((await finish(byLetter, app())).session).toHaveProperty('token');

    site.clock.advance(HALF_MINUTE);
    const byGoogle = await halfOf(enterWith({ sub: 'g-1', email: EMAIL }));
    expect((await finish(byGoogle, app())).session).toHaveProperty('token');
  });

  it('is needed by whoever signs in at the moment when it is turned on', async () => {
    const { join, enter, signedIn, shownFor, whoHas, tools } = await accounts();
    const session = await join();
    const who = await signedIn(session);
    const { key } = await startApp(who, tools);
    const [turnedOn, ...entered] = await Promise.allSettled([
      confirmApp(who, shownFor(key), tools),
      enter(),
      enter(),
      enter(),
    ]);
    const quick = entered.flatMap((each) => (each.status === 'fulfilled' ? [each.value] : []));

    expect(turnedOn.status).toBe('fulfilled');
    expect(await whoHas(session)).toBeDefined();
    expect((await Promise.all(quick.map(whoHas))).filter((each) => each)).toEqual([]);
  });

  it('ends the session that this browser had before', async () => {
    const { session, enter, finish, app, whoHas } = await withApp();
    const { session: old } = await whoHas(session).then((who) => who ?? { session: '' });
    const half = await halfOf(enter());
    await finish(half, app(), { ...BROWSER, session: old });

    expect(await whoHas(session)).toBeUndefined();
  });

  it('is asked for by nobody else', async () => {
    const { join } = await withApp();

    expect(await join('iva@example.org')).toHaveProperty('token');
  });

  it(`waits for ${CODE_MINUTES} minutes`, async () => {
    const { enter, finish, app, clock } = await withApp();
    const half = await halfOf(enter());
    clock.advance(CODE_MINUTES * 60_000);

    await expect(finish(half, app())).rejects.toMatchObject(GONE);
    await expect(finish(randomUUID(), app())).rejects.toMatchObject(GONE);
  });

  it('is over when a new password comes in between', async () => {
    const { enter, finish, app, takeBack, clock, database } = await withApp();
    clock.advance(8 * DAY);
    const half = await halfOf(enter());
    clock.advance(1);
    await takeBack();

    await expect(finish(half, app())).rejects.toMatchObject(GONE);
    expect(await count(database, 'session')).toBe(0);
  });
});

describe('a code from the app', () => {
  it('works once, also when it is used twice in the same moment', async () => {
    const { enter, finish, app, clock } = await withApp();
    const halves = [await halfOf(enter()), await halfOf(enter())];
    const both = await Promise.allSettled(halves.map((half) => finish(half, app())));
    expect(both.map(({ status }) => status).toSorted()).toEqual(['fulfilled', 'rejected']);

    const code = app();
    clock.advance(HALF_MINUTE);
    await expect(finish(await halfOf(enter()), code)).rejects.toMatchObject(WRONG);
    expect((await finish(await halfOf(enter()), app())).session).toHaveProperty('token');
  });

  it('that turned the second step on signs nobody in', async () => {
    const { join, enter, signedIn, shownFor, finish, tools } = await accounts();
    const who = await signedIn(await join());
    const { key } = await startApp(who, tools);
    await confirmApp(who, shownFor(key), tools);

    await expect(finish(await halfOf(enter()), shownFor(key))).rejects.toMatchObject(WRONG);
  });

  it(`can be typed ${MOST_TRIES} times`, async () => {
    const { finish, app, missOften } = await withApp();
    const half = await missOften(MOST_TRIES);

    await expect(finish(half, app())).rejects.toMatchObject(GONE);
  });

  it('is told to the member when it was wrong that often, once in a day', async () => {
    const { notices, missOften, clock } = await withApp();
    await missOften(MOST_TRIES - 1);
    expect(await notices()).toEqual({ letters: [], messages: [] });
    await missOften(MOST_TRIES);
    expect((await notices()).letters).toEqual([{ to: EMAIL, subject: MISSED }]);
    clock.advance(DAY);
    await missOften(MOST_TRIES);
    await missOften(MOST_TRIES);

    expect((await notices()).letters).toHaveLength(1);
  });

  it('can be wrong ten times in a day, and then only a recovery code helps', async () => {
    const { enter, finish, app, recoveryCodes, missOften, clock } = await withApp();
    await missOften(MOST_TRIES);
    await missOften(MOST_TRIES);
    const half = await halfOf(enter());
    await expect(finish(half, app())).rejects.toMatchObject({ code: 'rate_limited' });
    expect((await finish(half, String(recoveryCodes[0]))).session).toHaveProperty('token');

    clock.advance(DAY);
    expect((await finish(await halfOf(enter()), app())).session).toHaveProperty('token');
  });

  it('gets no new tries by a new password', async () => {
    const { enter, finish, app, missOften, takeBack, clock } = await withApp();
    clock.advance(8 * DAY);
    await missOften(MOST_TRIES);
    await missOften(MOST_TRIES);
    await takeBack();
    const half = await halfOf(enter(BROWSER, OTHER_PASSWORD));

    await expect(finish(half, app())).rejects.toMatchObject({ code: 'rate_limited' });
  });
});

describe('a recovery code', () => {
  it('works once, however it is typed, and the member hears how many are left', async () => {
    const { enter, finish, recoveryCodes, notices, post } = await withApp();
    const [code = ''] = recoveryCodes;
    const typed = code.toLowerCase().replaceAll('-', ' ');
    expect((await finish(await halfOf(enter()), typed)).session).toHaveProperty('token');

    expect(await notices()).toEqual({
      letters: [{ to: EMAIL, subject: 'Влизане с резервен код' }],
      messages: [],
    });
    expect(post.letters.at(-1)?.text).toContain('Останали кодове: 9.');
    await expect(finish(await halfOf(enter()), code)).rejects.toMatchObject(WRONG);
  });

  it('works once in the same moment too', async () => {
    const { enter, finish, recoveryCodes, database } = await withApp();
    const halves = [await halfOf(enter()), await halfOf(enter())];
    const code = String(recoveryCodes[3]);
    const both = await Promise.allSettled(halves.map((half) => finish(half, code)));

    expect(both.map(({ status }) => status).toSorted()).toEqual(['fulfilled', 'rejected']);
    expect(await count(database, 'recovery_code')).toBe(9);
  });

  it('of somebody else is wrong', async () => {
    const { join, addApp, enter, finish } = await withApp();
    const theirs = await addApp(await join('iva@example.org'));
    const half = await halfOf(enter());

    await expect(finish(half, String(theirs.recoveryCodes[0]))).rejects.toMatchObject(WRONG);
    await expect(finish(half, theirs.app())).rejects.toMatchObject(WRONG);
  });
});
