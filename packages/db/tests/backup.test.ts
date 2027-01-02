import { text } from 'node:stream/consumers';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { holdingsAt, ifAlone, takeOut } from '../src/backup.ts';
import { plantEverywhere, plantSettlements } from './planters.ts';
import { newMember, testDatabase } from './setup/database.ts';
import { pretend } from './setup/programs.ts';

/*
 * The real pg_dump has to be as new as the server, which not every computer has. So these tests pretend it, and
 * deploy/try.sh takes a whole database out and brings it back.
 */

afterEach(() => {
  vi.unstubAllEnvs();
});

const textOf = (dump: AsyncIterable<Uint8Array>) => text(dump);

describe('takeOut', () => {
  it('hands over what pg_dump writes, and says what was in the database at that moment', async () => {
    const db = await testDatabase();
    await plantSettlements(db, '1', '2');
    const program = pretend('pg_dump', 'echo the whole database', 'PG');

    let dump = '';
    const holdings = await takeOut(db.urls.backup, async (pieces) => {
      dump = await textOf(pieces);
      // Comes too late for this one.
      await plantSettlements(db, '3');
    });

    expect(dump).toBe('the whole database\n');
    expect(holdings['settlement']?.rows).toBe(2);
    expect((await holdingsAt(db.urls.backup))['settlement']?.rows).toBe(3);
    expect(program.started()).toHaveLength(1);
    expect(program.started()[0]).toMatch(
      /^--format=custom --snapshot=[\dA-F-]+ --enable-row-security$/u,
    );
    const { hostname, port, pathname } = new URL(db.urls.backup);
    expect(program.around()).toEqual({
      PGDATABASE: pathname.slice(1),
      PGHOST: hostname,
      PGPASSWORD: '',
      PGPORT: port,
      PGUSER: 'rodnapamet_backup',
    });
  });

  it('fails where pg_dump fails, also after it has written something', async () => {
    const db = await testDatabase();
    pretend('pg_dump', 'echo half of it; exit 1');
    await expect(
      takeOut(db.urls.backup, async (pieces) => {
        await textOf(pieces);
      }),
    ).rejects.toThrow('pg_dump ended with 1.');
  });

  it('fails where there is no pg_dump', async () => {
    const db = await testDatabase();
    vi.stubEnv('PATH', '/nowhere');
    await expect(
      takeOut(db.urls.backup, async (pieces) => {
        await textOf(pieces);
      }),
    ).rejects.toThrow('ENOENT');
  });
});

describe('holdingsAt', () => {
  it('sees all tables, whoever the rows belong to', async () => {
    const db = await testDatabase();
    await plantEverywhere(db, newMember());

    const holdings = await holdingsAt(db.urls.backup);

    const { rows } = await db.admin.query<{ name: string }>(
      `SELECT tablename AS name FROM pg_tables WHERE schemaname = 'public'`,
    );
    expect(Object.keys(holdings).toSorted()).toEqual(rows.map(({ name }) => name).toSorted());
    expect(Object.entries(holdings).filter(([, { rows: count }]) => count === 0)).toEqual([]);
  });

  it('gives the same sum for the same rows in any order, and another one for any other value', async () => {
    const [first, second] = [await testDatabase(), await testDatabase()];
    await plantSettlements(first, '1', '2');
    await plantSettlements(second, '2');
    await plantSettlements(second, '1');

    const before = await holdingsAt(first.urls.backup);
    expect((await holdingsAt(second.urls.backup))['settlement']).toEqual(before['settlement']);

    await second.admin.query(`UPDATE settlement SET name = name || ' ' WHERE id = '2'`);
    const { rows = 0, sum = '' } = (await holdingsAt(second.urls.backup))['settlement'] ?? {};
    expect(rows).toBe(2);
    expect(sum).not.toBe(before['settlement']?.sum);
  });
});

describe('ifAlone', () => {
  it('lets nobody begin while another one is at it', async () => {
    const { urls } = await testDatabase();
    const done: string[] = [];
    const isFirstDone = await ifAlone(urls.backup, async () => {
      const isSecondDone = await ifAlone(urls.backup, () =>
        Promise.resolve(void done.push('second')),
      );
      done.push(`second: ${String(isSecondDone)}`);
    });
    expect(isFirstDone).toBe(true);
    expect(done).toEqual(['second: false']);
    expect(await ifAlone(urls.backup, () => Promise.resolve())).toBe(true);
  });
});
