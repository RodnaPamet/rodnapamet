import { RECOVERY_CODES } from '@rodnapamet/domain';
import { describe, expect, it } from 'vitest';
import {
  accountOf,
  changePassword,
  confirmApp,
  removeApp,
  renewRecoveryCodes,
  startApp,
} from '../../src/accounts/index.ts';
import { openSecret } from '../../src/accounts/app-code.ts';
import {
  accounts,
  BROWSER,
  count,
  DAY,
  EMAIL,
  halfOf,
  HOUR,
  NUMBER,
  OTHER_PASSWORD,
  PHONE,
} from './tools.ts';

const GONE = { code: 'not_found' };
const WRONG = { code: 'bad_request', details: { fields: ['body.code'] } };
const STALE = { code: 'sign_in_again' };

describe('turning the second step on', () => {
  it('begins with a key for the app, as text, as a link and as a picture', async () => {
    const { join, signedIn, tools, database } = await accounts();
    const { key, address, picture } = await startApp(await signedIn(await join()), tools);

    expect(key).toMatch(/^[A-Z2-7]{32}$/u);
    expect(address).toContain(`secret=${key}&`);
    expect(address).toContain(encodeURIComponent(EMAIL));
    // Each picture of this kind begins with the corner that a camera looks for: 7 dark points.
    expect(picture.path.startsWith('M0 0h1v1h-1zM1 0h1v1h-1z')).toBe(true);
    expect(picture.size % 4).toBe(1);

    const { rows } = await database.admin.query<{ member_id: string; secret: Buffer }>(
      'SELECT member_id, secret FROM authenticator',
    );
    const [app] = rows;
    if (!app) throw new Error('There is no app.');
    expect(app.secret.toString('latin1')).not.toContain(key);
    expect(openSecret(app.secret, app.member_id, tools.secondStepKeys)).toHaveLength(20);
  });

  it('names the telephone where there is no address', async () => {
    const { enterByPhone, signedIn, tools } = await accounts();
    const { address } = await startApp(await signedIn(await enterByPhone()), tools);

    expect(address).toContain(encodeURIComponent(NUMBER));
  });

  it('changes nothing until the first code from the app is right', async () => {
    const { join, enter, signedIn, tools } = await accounts();
    const who = await signedIn(await join());
    await expect(confirmApp(who, '123456', tools)).rejects.toMatchObject(GONE);
    await startApp(who, tools);
    await expect(confirmApp(who, 'abcdef', tools)).rejects.toMatchObject(WRONG);

    expect(await accountOf(who, tools)).toMatchObject({ secondStep: null });
    expect(await enter()).toHaveProperty('token');
  });

  it('takes the last key when somebody has begun twice', async () => {
    const { join, signedIn, shownFor, tools } = await accounts();
    const who = await signedIn(await join());
    const first = await startApp(who, tools);
    const last = await startApp(who, tools);

    await expect(confirmApp(who, shownFor(first.key), tools)).rejects.toMatchObject(WRONG);
    const { recoveryCodes } = await confirmApp(who, shownFor(last.key), tools);
    expect(recoveryCodes).toHaveLength(RECOVERY_CODES);
  });

  it('gives ten codes for paper, and shows from when on and how many are left', async () => {
    const { join, signedIn, addApp, tools, clock, database } = await accounts();
    const session = await join();
    const since = clock.now().toISOString();
    const { recoveryCodes } = await addApp(session);

    expect(new Set(recoveryCodes).size).toBe(RECOVERY_CODES);
    expect(await accountOf(await signedIn(session), tools)).toMatchObject({
      secondStep: { since, recoveryCodesLeft: RECOVERY_CODES },
    });
    const { rows } = await database.admin.query('SELECT hash FROM recovery_code');
    expect(JSON.stringify(rows)).not.toContain(recoveryCodes[0]);
  });

  it('signs out the other devices, and is told to the member', async () => {
    const { join, enter, addApp, whoHas, notices } = await accounts();
    const session = await join();
    const other = await enter(PHONE);
    await addApp(session);

    expect(await whoHas(session)).toBeDefined();
    expect(await whoHas(other)).toBeUndefined();
    expect(await notices()).toMatchObject({
      letters: [{ to: EMAIL, subject: 'За влизане вече трябва и код' }],
      messages: [],
    });
  });

  it('needs a new session', async () => {
    const { join, signedIn, tools, clock } = await accounts();
    const session = await join();
    clock.advance(HOUR);

    await expect(startApp(await signedIn(session), tools)).rejects.toMatchObject(STALE);
  });

  it('works for one app', async () => {
    const { join, signedIn, addApp, tools } = await accounts();
    const session = await join();
    await addApp(session);

    await expect(startApp(await signedIn(session), tools)).rejects.toMatchObject({
      code: 'conflict',
    });
  });

  it('happens once, also when the code comes twice in the same moment', async () => {
    const { join, signedIn, shownFor, tools, database } = await accounts();
    const who = await signedIn(await join());
    const code = shownFor((await startApp(who, tools)).key);
    const both = await Promise.allSettled([
      confirmApp(who, code, tools),
      confirmApp(who, code, tools),
    ]);

    expect(both.map(({ status }) => status).toSorted()).toEqual(['fulfilled', 'rejected']);
    expect(await count(database, 'recovery_code')).toBe(RECOVERY_CODES);
    expect(await count(database, 'account_notice')).toBe(1);
  });
});

describe('turning it off', () => {
  it('needs the app no more, and takes the recovery codes with it', async () => {
    const { join, enter, signedIn, addApp, finish, notices, tools, database } = await accounts();
    const session = await join();
    const { app } = await addApp(session);
    const half = await halfOf(enter());
    await notices();
    await removeApp(await signedIn(session), tools);

    await expect(finish(half, app())).rejects.toMatchObject(GONE);
    expect(await enter()).toHaveProperty('token');
    expect(await count(database, 'recovery_code')).toBe(0);
    expect(await accountOf(await signedIn(session), tools)).toMatchObject({ secondStep: null });
    expect((await notices()).letters).toEqual([
      { to: EMAIL, subject: 'Втората стъпка е изключена' },
    ]);
  });

  it('needs a new session', async () => {
    const { join, signedIn, addApp, tools, clock } = await accounts();
    const session = await join();
    await addApp(session);
    clock.advance(HOUR);

    await expect(removeApp(await signedIn(session), tools)).rejects.toMatchObject(STALE);
  });

  it('is refused where it is not on, also after a beginning', async () => {
    const { join, signedIn, tools, database } = await accounts();
    const who = await signedIn(await join());
    await startApp(who, tools);

    await expect(removeApp(who, tools)).rejects.toMatchObject(GONE);
    expect(await count(database, 'account_notice')).toBe(0);
  });
});

describe('new recovery codes', () => {
  it('take the place of the old ones', async () => {
    const { join, enter, signedIn, addApp, finish, notices, tools } = await accounts();
    const session = await join();
    const { recoveryCodes: old } = await addApp(session);
    await notices();
    const { recoveryCodes } = await renewRecoveryCodes(await signedIn(session), tools);
    const half = await halfOf(enter());

    expect(recoveryCodes).toHaveLength(RECOVERY_CODES);
    await expect(finish(half, String(old[0]))).rejects.toMatchObject(WRONG);
    expect((await finish(half, String(recoveryCodes[0]))).session).toHaveProperty('token');
    expect((await notices()).letters[0]).toEqual({
      to: EMAIL,
      subject: 'Имаш нови резервни кодове',
    });
  });

  it('need a new session and an app', async () => {
    const { join, signedIn, addApp, tools, clock } = await accounts();
    const session = await join();
    await expect(renewRecoveryCodes(await signedIn(session), tools)).rejects.toMatchObject(GONE);
    await addApp(session);
    clock.advance(HOUR);

    await expect(renewRecoveryCodes(await signedIn(session), tools)).rejects.toMatchObject(STALE);
  });
});

describe('a new password', () => {
  it('by letter takes away an app that somebody else may have added', async () => {
    const { join, enter, addApp, takeBack, clock } = await accounts();
    await addApp(await join());
    clock.advance(6 * DAY);
    await takeBack();

    expect(await enter(BROWSER, OTHER_PASSWORD)).toHaveProperty('token');
  });

  it('by letter leaves an app that was there for a week', async () => {
    const { join, enter, addApp, finish, takeBack, clock } = await accounts();
    const { app } = await addApp(await join());
    clock.advance(8 * DAY);
    await takeBack();

    const half = await halfOf(enter(BROWSER, OTHER_PASSWORD));
    expect((await finish(half, app())).session).toHaveProperty('token');
  });

  it('by letter forgets a key that nobody has used yet', async () => {
    const { join, signedIn, takeBack, tools, clock, database } = await accounts();
    await startApp(await signedIn(await join()), tools);
    clock.advance(8 * DAY);
    await takeBack();

    expect(await count(database, 'authenticator')).toBe(0);
  });

  it('from the own page changes nothing about the app', async () => {
    const { join, enter, signedIn, addApp, tools } = await accounts();
    const session = await join();
    await addApp(session);
    await changePassword(await signedIn(session), OTHER_PASSWORD, tools);

    expect(await halfOf(enter(BROWSER, OTHER_PASSWORD))).toMatch(/^[\da-f-]{36}$/u);
  });
});
