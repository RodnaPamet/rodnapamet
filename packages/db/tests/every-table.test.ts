import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import path from 'node:path';
import pg from 'pg';
import { describe, expect, inject, it } from 'vitest';
import { DATA_HANDLING } from '../src/index.ts';
import { PLANTERS } from './planters.ts';
import { newMember, testDatabase, type Role, type TestDatabase } from './setup/database.ts';
import { urlFor } from './setup/server.ts';

/** Tables without policies, and why that is safe. Rights are checked for these as well. */
const EXEMPT = new Map([
  ['_prisma_migrations', 'Lists migrations. Only the owner changes it, and the backup reads it.'],
]);
const PERMISSION_DENIED = '42501';

async function tablesOf(db: TestDatabase): Promise<{ name: string; forced: boolean }[]> {
  const { rows } = await db.admin.query<{ name: string; forced: boolean }>(
    `SELECT relname AS name, relrowsecurity AND relforcerowsecurity AS forced
     FROM pg_class JOIN pg_namespace ON pg_namespace.oid = relnamespace
     WHERE relkind IN ('r', 'p', 'v', 'm', 'f')
       AND nspname NOT IN ('pg_catalog', 'information_schema', 'pg_toast')
     ORDER BY relname`,
  );
  return rows;
}

/** What everybody may read, signed in or not. Nobody changes it through the site. */
const OPEN_TO_ALL = new Set([
  'area',
  'settlement',
  'settlement_name',
  'settlement_search',
  'archive_entry',
]);

/** How many rows the statement reached. Being refused outright counts as none. */
async function reach(db: TestDatabase, role: Role, setting: string | undefined, sql: string) {
  try {
    return (await db.as(role, setting, sql)).rowCount;
  } catch (error) {
    if (error instanceof pg.DatabaseError && error.code === PERMISSION_DENIED) return 0;
    throw error;
  }
}

describe('R4: every table has row-level security', () => {
  it('forces it on all tables, or gives a reason and no rights at all', async () => {
    const db = await testDatabase();
    const tables = await tablesOf(db);
    expect(tables.length).toBeGreaterThan(EXEMPT.size);
    const open = tables.filter(({ forced }) => !forced).map(({ name }) => name);
    expect(open).toEqual([...EXEMPT.keys()]);
    for (const name of open) {
      const { rows } = await db.admin.query(
        `SELECT grantee FROM information_schema.role_table_grants
         WHERE table_name = $1 AND grantee <> 'rodnapamet_owner'
           AND NOT (grantee = 'rodnapamet_backup' AND privilege_type = 'SELECT')
           AND grantee NOT IN (SELECT rolname FROM pg_roles WHERE rolsuper)`,
        [name],
      );
      expect(rows, name).toEqual([]);
    }
  });

  it('gives every policy to a named role', async () => {
    const db = await testDatabase();
    const { rows } = await db.admin.query(
      `SELECT tablename, policyname FROM pg_policies WHERE roles @> '{public}'`,
    );
    expect(rows).toEqual([]);
  });

  it('uses roles that cannot step around it', async () => {
    const db = await testDatabase();
    const { rows } = await db.admin.query<{ rolname: string }>(
      `SELECT rolname FROM pg_roles
       WHERE rolname LIKE 'rodnapamet%'
         AND NOT (rolsuper OR rolbypassrls OR rolcreaterole OR rolcreatedb OR rolreplication)
       ORDER BY rolname`,
    );
    expect(rows.map(({ rolname }) => rolname)).toEqual([
      'rodnapamet_app',
      'rodnapamet_backup',
      'rodnapamet_owner',
      'rodnapamet_system',
    ]);
    const { rows: members } = await db.admin.query(
      `SELECT member::regrole::text FROM pg_auth_members WHERE member::regrole::text LIKE 'rodnapamet%'`,
    );
    expect(members).toEqual([]);
  });
});

describe('R5: nobody reaches another member’s rows', () => {
  it('has a planted row for every table', async () => {
    const db = await testDatabase();
    const names = (await tablesOf(db)).map(({ name }) => name).filter((name) => !EXEMPT.has(name));
    expect(Object.keys(PLANTERS).toSorted()).toEqual(names.toSorted());
  });

  it.each(Object.keys(PLANTERS))('%s', async (table) => {
    const db = await testDatabase();
    const owner = newMember();
    await PLANTERS[table]?.(db, owner);
    const { rows } = await db.admin.query(`SELECT * FROM ${table}`);
    expect(rows).toHaveLength(1);
    const column = Object.keys(rows[0] as object)[0] ?? '';

    const strangers = { stranger: newMember().id, visitor: '', forgotten: undefined };
    for (const [who, setting] of Object.entries(strangers)) {
      for (const sql of [
        `SELECT * FROM ${table}`,
        `UPDATE ${table} SET ${column} = ${column}`,
        `DELETE FROM ${table}`,
      ]) {
        const reached = OPEN_TO_ALL.has(table) && sql.startsWith('SELECT') ? 1 : 0;
        expect(await reach(db, 'rodnapamet_app', setting, sql), `${who}: ${sql}`).toBe(reached);
      }
    }
    expect((await db.admin.query(`SELECT * FROM ${table}`)).rowCount).toBe(1);

    // A table that the daily backup found empty would be missed only on the day the backup is needed.
    const backup = (sql: string) => reach(db, 'rodnapamet_backup', undefined, sql);
    expect(await backup(`SELECT * FROM ${table}`)).toBe(1);
    await expect(
      db.as('rodnapamet_backup', undefined, `UPDATE ${table} SET ${column} = ${column}`),
    ).rejects.toThrow('permission denied');
    await expect(db.as('rodnapamet_backup', undefined, `DELETE FROM ${table}`)).rejects.toThrow(
      'permission denied',
    );
  });

  it('opens a table to everybody only if it says nothing about people', () => {
    for (const table of OPEN_TO_ALL) expect(DATA_HANDLING[table]?.personal, table).toBe(false);
  });

  it('would notice a policy that lets everyone in', async () => {
    const db = await testDatabase();
    await PLANTERS['idempotency_key']?.(db, newMember());
    await db.admin.query(
      'CREATE POLICY hole ON idempotency_key FOR SELECT TO rodnapamet_app USING (true)',
    );
    const seen = await reach(db, 'rodnapamet_app', '', 'SELECT * FROM idempotency_key');
    expect(seen).toBe(1);
  });

  it('gives a setting no power: the owner’s and system’s names do not open anything', async () => {
    const db = await testDatabase();
    await PLANTERS['outbox']?.(db, newMember());
    for (const setting of ['rodnapamet_system', 'postgres']) {
      expect(await reach(db, 'rodnapamet_app', setting, 'SELECT * FROM outbox')).toBe(0);
    }
  });

  it('hides rows from the owner of the tables as well', async () => {
    const db = await testDatabase();
    await PLANTERS['audit_log']?.(db, newMember());
    expect(await reach(db, 'rodnapamet_owner', undefined, 'SELECT * FROM audit_log')).toBe(0);
  });
});

describe('the audit log', () => {
  const add = 'INSERT INTO audit_log (id, action, member_id, created_at) VALUES ($1, $2, $3, $4)';
  const daysAgo = (days: number) => new Date(Date.now() - days * 24 * 3_600_000);

  it.each(['UPDATE audit_log SET action = action', 'DELETE FROM audit_log', 'TRUNCATE audit_log'])(
    'refuses "%s" to everybody, also to whoever owns the database',
    async (sql) => {
      const db = await testDatabase();
      const member = newMember();
      await PLANTERS['audit_log']?.(db, member);
      expect(await reach(db, 'rodnapamet_app', member.id, sql)).toBe(0);
      expect(await reach(db, 'rodnapamet_system', undefined, sql)).toBe(0);
      await expect(db.admin.query(sql)).rejects.toThrow('audit_log only grows');
      const { rows } = await db.admin.query('SELECT action FROM audit_log');
      expect(rows).toEqual([{ action: 'test' }]);
    },
  );

  it('lets only old entries go: of people after five years, of the system after one', async () => {
    const db = await testDatabase();
    const { id } = newMember();
    await db.admin.query(add, [randomUUID(), 'done.new', id, daysAgo(4 * 365)]);
    await db.admin.query(add, [randomUUID(), 'done.old', id, daysAgo(5 * 366)]);
    await db.admin.query(add, [randomUUID(), 'noted.new', null, daysAgo(300)]);
    await db.admin.query(add, [randomUUID(), 'noted.old', null, daysAgo(367)]);
    await db.as('rodnapamet_system', undefined, 'DELETE FROM audit_log');
    const { rows } = await db.admin.query('SELECT action FROM audit_log ORDER BY action');
    expect(rows).toEqual([{ action: 'done.new' }, { action: 'noted.new' }]);
  });

  it('lets nobody say when something happened', async () => {
    const db = await testDatabase();
    const { id } = newMember();
    const sql = `INSERT INTO audit_log (id, action, member_id, created_at)
      VALUES (gen_random_uuid(), 'test', viewer_id(), now())`;
    await expect(db.as('rodnapamet_app', id, sql)).rejects.toThrow('permission denied');
    await expect(db.as('rodnapamet_system', undefined, sql)).rejects.toThrow('permission denied');
  });

  it.each([
    ['nobody who did it', { by: null }],
    ['nobody whose account it was', { to: null }],
    ['no purpose', { purpose: null }],
    ['no reason', { reason: null }],
    ['a reason that says nothing', { reason: 'help      ' }],
  ])('refuses an opened account with %s', async (_, missing) => {
    const db = await testDatabase();
    const opening = {
      by: randomUUID(),
      to: randomUUID(),
      purpose: 'help',
      reason: 'Asked for help',
    };
    const open = ({ by, to, purpose, reason }: Record<keyof typeof opening, string | null>) =>
      db.admin.query(
        `INSERT INTO audit_log (id, action, member_id, subject_type, subject_id, purpose, reason)
         VALUES (gen_random_uuid(), 'member_opened', $1, 'member', $2, $3, $4)`,
        [by, to, purpose, reason],
      );
    await open(opening);
    await expect(open({ ...opening, ...missing })).rejects.toThrow('an_opening_has_a_reason');
  });

  it.each([
    ['consents_opened', 'nobody who did it', { by: null }],
    ['consents_opened', 'no purpose', { purpose: null }],
    ['consents_opened', 'a reason that says nothing', { reason: 'called    ' }],
    ['age_corrected', 'nobody whose age it was', { to: null }],
    ['age_corrected', 'no reason', { reason: null }],
    ['space_given', 'nobody who did it', { by: null }],
    ['space_given', 'nobody who got it', { to: null }],
    ['space_given', 'no purpose', { purpose: null }],
    ['space_given', 'a reason that says nothing', { reason: 'a library ' }],
  ])('refuses "%s" with %s', async (action, _name, missing) => {
    const db = await testDatabase();
    const act = {
      by: randomUUID(),
      to: action === 'consents_opened' ? null : randomUUID(),
      purpose: 'request',
      reason: 'Called this morning',
    };
    const write = ({ by, to, purpose, reason }: Record<keyof typeof act, string | null>) =>
      db.admin.query(
        `INSERT INTO audit_log (id, action, member_id, subject_type, subject_id, purpose, reason)
         VALUES (gen_random_uuid(), $1, $2, 'member', $3, $4, $5)`,
        [action, by, to, purpose, reason],
      );
    await write(act);
    await expect(write({ ...act, ...missing })).rejects.toThrow(
      action === 'space_given' ? 'space_is_given_for_a_reason' : 'acts_for_callers_have_a_reason',
    );
  });

  it('refuses an opened request that is not named', async () => {
    const db = await testDatabase();
    const open = (by: string | null, request: string | null) =>
      db.admin.query(
        `INSERT INTO audit_log (id, action, member_id, request_id)
         VALUES (gen_random_uuid(), 'request_opened', $1, $2)`,
        [by, request],
      );
    await open(randomUUID(), randomUUID());
    await expect(open(randomUUID(), null)).rejects.toThrow('an_opened_request_is_named');
    await expect(open(null, randomUUID())).rejects.toThrow('an_opened_request_is_named');
  });
});

describe('expired idempotency keys', () => {
  it('are all the system can see or remove', async () => {
    const db = await testDatabase();
    const member = newMember();
    await PLANTERS['idempotency_key']?.(db, member);
    await db.admin.query(
      `INSERT INTO idempotency_key (member_id, key, request_hash, expires_at)
       VALUES ($1, 'old', 'x', now() - interval '1 day')`,
      [member.id],
    );
    const removed = await db.as('rodnapamet_system', undefined, 'DELETE FROM idempotency_key');
    expect(removed.rowCount).toBe(1);
    expect((await db.admin.query('SELECT key FROM idempotency_key')).rows).toEqual([{ key: 'k' }]);
  });
});

describe('R18: every table says what happens to personal data', () => {
  it('names a column that exists', async () => {
    const db = await testDatabase();
    for (const [table, handling] of Object.entries(DATA_HANDLING)) {
      if (!handling.personal) continue;
      const { rows } = await db.admin.query(
        'SELECT 1 FROM information_schema.columns WHERE table_name = $1 AND column_name = $2',
        [table, handling.member],
      );
      expect(rows, `${table}.${handling.member}`).toHaveLength(1);
    }
  });

  it('covers every table of the database', async () => {
    const db = await testDatabase();
    const names = (await tablesOf(db)).map(({ name }) => name).filter((name) => !EXEMPT.has(name));
    expect(Object.keys(DATA_HANDLING).toSorted()).toEqual(names.toSorted());
  });
});

describe('the migrations', () => {
  it('leave every table empty, so no account comes with the site', async () => {
    const db = await testDatabase();
    const tables = (await tablesOf(db)).map(({ name }) => name).filter((name) => !EXEMPT.has(name));
    const filled = await Promise.all(
      tables.map(async (name) => ({
        name,
        rows: (await db.admin.query(`SELECT 1 FROM ${name} LIMIT 1`)).rowCount,
      })),
    );
    expect(filled.filter(({ rows }) => rows !== 0)).toEqual([]);
    expect(tables).toEqual(expect.arrayContaining(['member', 'password', 'role_grant']));
  });

  // They are written by hand, so this proves that the typed client describes them.
  // Starts Prisma's own program, which takes seconds on a busy computer.
  it('produce the tables that the schema describes', () => {
    const url = urlFor(inject('adminUrl'), inject('template'), 'rodnapamet_owner');
    const output = execFileSync(
      'pnpm',
      [
        ...['exec', 'prisma', 'migrate', 'diff', '--from-config-datasource'],
        ...['--to-schema', 'prisma/schema.prisma', '--exit-code'],
      ],
      {
        cwd: path.join(import.meta.dirname, '..'),
        encoding: 'utf8',
        env: { ...process.env, OWNER_DATABASE_URL: url },
        stdio: 'pipe',
      },
    );
    expect(output).toContain('No difference detected');
  }, 60_000);
});
