import { describe, expect, it } from 'vitest';
import { eraseDue, fillInProfile, leave } from '../src/accounts/index.ts';
import { noteErased } from '../src/gone.ts';
import {
  bringOldAccounts,
  NotTheExport,
  oldAccountId,
  OUTCOMES,
  type OldAccountsReport,
} from '../src/old-accounts/index.ts';
import {
  memoryFiles,
  oldHash,
  oldSiteExport,
  syntheticOldUsers,
  type OldUser,
} from '../src/testing/index.ts';
import { accounts, BROWSER, count, DAY, EMAIL, OTHER_PASSWORD } from './accounts/tools.ts';

/** Shorter than what this site asks for, because the old one took it. */
const OLD_PASSWORD = 'мома';

/** This site before the old accounts come, and the export of the old one. */
async function oldSite() {
  const all = await accounts();
  const tools = { ...all.tools, files: memoryFiles() };
  const { database, clock } = all;
  const rows = async <Row = unknown>(sql: string) =>
    (await database.admin.query(sql)).rows as Row[];
  return {
    ...all,
    tools,
    bring: async (users: readonly Partial<OldUser>[], isToWrite = true) =>
      bringOldAccounts(oldSiteExport(users), { isToWrite }, tools),
    /** Everything that an import can write. */
    everything: async () => ({
      members: await rows('SELECT * FROM member ORDER BY id'),
      passwords: await rows('SELECT * FROM password ORDER BY member_id'),
      accounts: await rows('SELECT * FROM old_account ORDER BY id'),
    }),
    owners: async () =>
      rows<{ id: string; memberId: string; name: string | null }>(
        'SELECT id, member_id AS "memberId", name FROM old_account ORDER BY name, id',
      ),
    /** Somebody leaves, and two weeks later everything of theirs is gone. */
    goes: async (password: string) => {
      await leave(
        await all.signedIn(await all.enter(BROWSER, password)),
        { itemsStay: false },
        tools,
      );
      clock.advance(14 * DAY);
      await eraseDue(tools);
    },
  };
}

const NOTHING = Object.fromEntries([...OUTCOMES, 'noPassword', 'noName'].map((key) => [key, []]));
/** A report that names only what is not empty. */
const report = (some: Partial<OldAccountsReport>) => ({ ...NOTHING, ...some });

describe('an account from the old site', () => {
  it('opens with its old password, and gets a hash of ours by that', async () => {
    const { bring, enter, database, post } = await oldSite();
    const Password = await oldHash(OLD_PASSWORD);
    expect(await bring([{ EMail: EMAIL, Password }])).toEqual(report({ brought: [1] }));
    const kept = async () => {
      const { rows } = await database.admin.query('SELECT hash, changed_at AS day FROM password');
      return rows as [{ hash: string; day: Date }];
    };
    const registered = new Date('2021-05-04T10:11:12Z');
    expect(await kept()).toEqual([{ hash: Password, day: registered }]);

    await expect(enter(BROWSER, OTHER_PASSWORD)).rejects.toMatchObject({ code: 'unauthenticated' });
    expect(await kept()).toEqual([{ hash: Password, day: registered }]);

    expect(await enter(BROWSER, OLD_PASSWORD)).toHaveProperty('token');
    const [{ hash, day }] = await kept();
    expect(hash).toMatch(/^\$argon2id\$/u);
    // It is still the password that they chose then.
    expect(day).toEqual(registered);
    expect(await enter(BROWSER, OLD_PASSWORD)).toHaveProperty('token');
    expect(post.letters).toEqual([]);
  });

  it('opens on two devices at the same moment', async () => {
    const { bring, enter, database } = await oldSite();
    await bring([{ EMail: EMAIL, Password: await oldHash(OLD_PASSWORD) }]);
    const devices = Array.from({ length: 4 }, async () => enter(BROWSER, OLD_PASSWORD));
    expect(await Promise.all(devices)).toHaveLength(4);
    expect(await count(database, 'session')).toBe(4);
  });

  it('comes without a password that we cannot check, and takes a new one by letter', async () => {
    const { bring, takeBack, database } = await oldSite();
    const newer = (await oldHash(OLD_PASSWORD)).replace('$10$', '$12$');
    const passwords = [null, '', newer].map((Password) => ({ Password }));
    const found = await bring([{ EMail: EMAIL }, ...passwords]);
    expect(found).toEqual(report({ brought: [1, 2, 3, 4], noPassword: [1, 2, 3, 4] }));
    expect(await count(database, 'password')).toBe(0);
    await takeBack();
    expect(await count(database, 'password')).toBe(1);
  });

  it('comes without a name that we could not show', async () => {
    const { bring, owners } = await oldSite();
    const names = ['Ана\nот Ново село', 'Ана 7523169263', ' ', 'а'.repeat(101), null, ' Ана '];
    const found = await bring(names.map((Name) => ({ Name, Password: null })));
    expect(found.noName).toEqual([1, 2, 3, 4, 5]);
    const [ana, ...others] = await owners();
    expect(ana).toMatchObject({ id: oldAccountId(6), name: 'Ана' });
    expect(others.map(({ name }) => name)).toEqual([null, null, null, null, null]);
  });

  it('stays behind if nobody has shown that the address is theirs', async () => {
    const { bring, everything } = await oldSite();
    const found = await bring([
      { EMailVerified: '0' },
      { EMailVerified: null },
      { EMail: 'none' },
      { EMail: null },
      // Not even an address that somebody else has confirmed makes this one theirs.
      { EMail: 'none', EMailVerified: '0' },
    ]);
    expect(found).toEqual(report({ unconfirmed: [1, 2, 5], noAddress: [3, 4] }));
    expect(await everything()).toEqual({ members: [], passwords: [], accounts: [] });
  });

  it('gets the day of the import if the old site did not know when it was made', async () => {
    const { bring, database, clock } = await oldSite();
    await bring([{ Registered: '0000-00-00 00:00:00' }, { Registered: null }]);
    const { rows } = await database.admin.query('SELECT DISTINCT created_at AS day FROM member');
    expect(rows).toEqual([{ day: clock.now() }]);
  });
});

describe('several accounts of one person', () => {
  it('become one, with what the oldest has', async () => {
    const { bring, enter, owners } = await oldSite();
    const Password = await oldHash(OLD_PASSWORD);
    const found = await bring([
      { EMail: EMAIL, EMailVerified: '0', Name: 'Не е потвърдена' },
      { EMail: EMAIL, Password, Name: 'Ана' },
      { EMail: ` ${EMAIL.toUpperCase()}`, Password: await oldHash(OTHER_PASSWORD), Name: 'Ани' },
    ]);
    expect(found).toEqual(report({ brought: [2], sameAddress: [3], unconfirmed: [1] }));
    const memberId = oldAccountId(2);
    expect(await owners()).toEqual([
      { id: memberId, memberId, name: 'Ана' },
      { id: oldAccountId(3), memberId, name: 'Ани' },
    ]);
    expect(await enter(BROWSER, OLD_PASSWORD)).toHaveProperty('token');
  });

  it('become one also if the later one comes with a later import', async () => {
    const { bring, owners } = await oldSite();
    const first = { EMail: EMAIL, Name: 'Ана' };
    await bring([first]);
    const found = await bring([first, { EMail: EMAIL, Name: 'Ани' }]);
    expect(found).toEqual(report({ already: [1], sameAddress: [2] }));
    expect(await owners()).toMatchObject([{}, { memberId: oldAccountId(1), name: 'Ани' }]);
  });
});

describe('somebody who has joined this site already', () => {
  it('keeps the account and the password of this one', async () => {
    const { bring, join, signedIn, enter, everything, owners } = await oldSite();
    const { member } = await signedIn(await join());
    const before = await everything();
    const old = [{ EMail: EMAIL, Name: 'Ана', Password: await oldHash(OLD_PASSWORD) }];
    expect(await bring(old)).toEqual(report({ joined: [1] }));
    expect(await everything()).toMatchObject({ ...before, accounts: [{}] });
    expect(await owners()).toEqual([{ id: oldAccountId(1), memberId: member.id, name: 'Ана' }]);
    await expect(enter(BROWSER, OLD_PASSWORD)).rejects.toMatchObject({ code: 'unauthenticated' });
    expect(await bring(old)).toEqual(report({ already: [1] }));
  });

  it('is not asked about an old name when there is a newer one', async () => {
    const { bring, join, signedIn, owners, tools } = await oldSite();
    const { member } = await signedIn(await join());
    await fillInProfile(member, { name: 'Ана', bornOn: '1960-05-24' }, tools);
    await bring([{ EMail: EMAIL, Name: 'Ани' }]);
    expect(await owners()).toMatchObject([{ memberId: member.id, name: null }]);
  });

  it('gets the old account later if the address can still go back to somebody else', async () => {
    const { bring, join, change, clock, everything } = await oldSite();
    await change(await join(), { email: 'new@example.org' });
    const before = await everything();
    const old = [{ EMail: EMAIL }];
    expect(await bring(old)).toEqual(report({ reserved: [1] }));
    expect(await everything()).toEqual(before);
    clock.advance(8 * DAY);
    expect(await bring(old)).toEqual(report({ brought: [1], noPassword: [1] }));
  });
});

describe('whoever has left this site', () => {
  it.each(['a moment ago', 'long ago'])(
    '%s does not come back with the next import',
    async (when) => {
      const { bring, goes, everything, tools, database } = await oldSite();
      const old = [
        { EMail: EMAIL, Password: await oldHash(OLD_PASSWORD) },
        { EMail: EMAIL.toUpperCase() },
      ];
      await bring(old);
      await goes(OLD_PASSWORD);
      const { rows } = await database.admin.query<{ about: string }>(
        "SELECT aggregate_id AS about FROM outbox WHERE name = 'member.erased'",
      );
      const about = rows.map((row) => row.about);
      expect(about.toSorted()).toEqual([oldAccountId(1), oldAccountId(2)].toSorted());
      if (when === 'long ago') {
        await Promise.all(about.map(async (id) => noteErased(id, {}, tools)));
        await database.admin.query('DELETE FROM outbox');
      }

      expect(await bring(old)).toEqual(report({ left: [1, 2] }));
      expect(await everything()).toEqual({ members: [], passwords: [], accounts: [] });
    },
  );
});

describe('a rehearsal with everything that can be wrong', () => {
  const SEED = 1903;

  it('says what an import would do, and does nothing', async () => {
    const { bring, everything, database } = await oldSite();
    const users = await syntheticOldUsers(SEED, OLD_PASSWORD);
    const said = await bring(users, false);
    expect(await everything()).toEqual({ members: [], passwords: [], accounts: [] });

    // More than fits into one transaction, and something of everything.
    expect(said.brought.length).toBeGreaterThan(100);
    for (const outcome of [
      'sameAddress',
      'unconfirmed',
      'noAddress',
      'noPassword',
      'noName',
    ] as const)
      expect(said[outcome], outcome).not.toEqual([]);
    const told = OUTCOMES.flatMap((outcome) => said[outcome]);
    expect(told.toSorted((a, b) => a - b)).toEqual(users.map(({ Id }) => Number(Id)));

    expect(await bring(users)).toEqual(said);
    expect(await count(database, 'member')).toBe(said.brought.length);
    expect(await count(database, 'outbox')).toBe(0);
  });

  it('gives the same twice, in one database and in two', async () => {
    const [here, there] = await Promise.all([oldSite(), oldSite()]);
    const users = await syntheticOldUsers(SEED, OLD_PASSWORD);
    const first = await here.bring(users);
    const once = await here.everything();

    const { unconfirmed, noAddress, brought, sameAddress } = first;
    const already = [...brought, ...sameAddress].toSorted((a, b) => a - b);
    const again = await here.bring(users);
    expect({ ...again, already: again.already.toSorted((a, b) => a - b) }).toEqual(
      report({ already, unconfirmed, noAddress }),
    );
    expect(await here.everything()).toEqual(once);

    expect(await there.bring(users)).toEqual(first);
    expect(await there.everything()).toEqual(once);
  });
});

describe('a file that is not the export', () => {
  const table = (...data: unknown[]) => JSON.stringify([{ type: 'table', name: 'users', data }]);
  const [{ data }] = JSON.parse(table({ ...user() })) as [{ data: [Record<string, unknown>] }];
  const [good] = data;

  it.each([
    ['no JSON', '-- phpMyAdmin SQL Dump anna@example.org', 'This is not JSON.'],
    ['something else', '{"anna@example.org": 1}', 'Look at: users'],
    ['no accounts', '[{"type": "table", "name": "videos", "data": []}]', 'Look at: users'],
    [
      'an account without a number',
      table({ ...good, Id: 'anna@example.org' }),
      'Look at: 0.data.0.Id',
    ],
    [
      'an account that lacks something',
      table({ Id: '1' }),
      'Look at: 0.data.0.EMail, 0.data.0.EMailVerified',
    ],
    ['the same number twice', table(good, good), 'Look at: 0.data'],
  ])('is refused, and what stands in it is not told: %s', async (_, text, message) => {
    const { tools, everything } = await oldSite();
    const answer = bringOldAccounts(text, { isToWrite: true }, tools);
    await expect(answer).rejects.toThrow(NotTheExport);
    await expect(answer).rejects.toThrow(message);
    await expect(answer).rejects.not.toThrow('anna');
    expect(await everything()).toMatchObject({ members: [] });
  });

  it('may have numbers that are not text', async () => {
    const { tools } = await oldSite();
    const text = table({ ...good, Id: 7, EMailVerified: 1 }, { ...good, Id: 8, EMailVerified: 0 });
    const found = await bringOldAccounts(text, { isToWrite: true }, tools);
    expect(found).toEqual(report({ brought: [7], unconfirmed: [8], noPassword: [7] }));
  });

  function user(): Record<string, unknown> {
    const tables = JSON.parse(oldSiteExport([{}])) as {
      name: string;
      data: [Record<string, unknown>];
    }[];
    return tables.find(({ name }) => name === 'users')?.data[0] ?? {};
  }
});
