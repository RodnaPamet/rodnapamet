import type { Member } from '@rodnapamet/domain';
import { beforeEach, describe, expect, it } from 'vitest';
import { copyOf, DATA_HANDLING, holdMember, type CopiedTable } from '../src/index.ts';
import { emailOf, nameOf, phoneOf, PLANTERS, plantEverywhere } from './planters.ts';
import { newMember, testDatabase, type TestDatabase } from './setup/database.ts';

let db: TestDatabase;
beforeEach(async () => {
  db = await testDatabase();
});

const copy = ({ id }: Member, reader: 'member' | 'heirs' = 'member') =>
  db.withSystem('Test', async (tx) => {
    const held = await holdMember(tx, { id });
    if (!held) throw new Error('There is no such member.');
    return copyOf(tx, held, reader);
  });
const part = (parts: readonly CopiedTable[], table: string) =>
  parts.find((one) => one.table === table);

const EXPORTED = Object.entries(DATA_HANDLING).flatMap(([table, handling]) =>
  handling.personal && handling.exported !== false ? [{ table, ...handling.exported }] : [],
);

describe('the copy of what we keep about a member', () => {
  it('has something from every table that belongs in it', async () => {
    const ana = newMember();
    await plantEverywhere(db, ana);

    const parts = await copy(ana);

    const found = parts.flatMap(({ rows }) => rows.flat().map(({ table }) => table));
    expect(new Set(found)).toEqual(new Set(EXPORTED.map(({ table }) => table)));
    expect(part(parts, 'member')?.rows).toEqual([
      expect.arrayContaining([
        { table: 'member', column: 'email', as: 'text', value: emailOf(ana) },
        { table: 'member', column: 'phone', as: 'text', value: phoneOf(ana) },
      ]),
    ]);
    expect(part(parts, 'profile')?.rows.flat()).toContainEqual({
      table: 'profile',
      column: 'name',
      as: 'text',
      value: nameOf(ana),
    });
  });

  it('is smaller for the heirs, who get what DATA_HANDLING does not withhold from them', async () => {
    const ana = newMember();
    await plantEverywhere(db, ana);

    const parts = await copy(ana, 'heirs');

    const found = parts.flatMap(({ rows }) => rows.flat().map(({ table }) => table));
    expect([...new Set(found)].toSorted()).toEqual([
      'archive_file',
      'archive_item',
      'archive_item_settlement',
      'consent',
      'consent_withdrawal',
      'correction',
      'extra_allowance',
      'item_decision',
      'item_views',
      'member',
      'missing_place',
      'news_reader',
      'notification',
      'notification_wish',
      'old_account',
      'person_mention',
      'profile',
      'quiet_hours',
      'recognition',
      'recording_chapter',
      'role_grant',
      'speaker',
      'steward_application',
      'text_correction',
    ]);
    const given = EXPORTED.filter(({ withheldFromHeirs }) => withheldFromHeirs === false);
    expect(new Set(found)).toEqual(new Set(given.map(({ table }) => table)));
  });

  it('has nothing of anybody else', async () => {
    const [ana, boris] = [newMember(), newMember()];
    await plantEverywhere(db, boris);
    await PLANTERS['member']?.(db, ana);

    const parts = await copy(ana);

    expect(parts.filter(({ rows }) => rows.length > 0).map(({ table }) => table)).toEqual([
      'member',
    ]);
    const text = JSON.stringify(parts);
    for (const trace of [boris.id, emailOf(boris), nameOf(boris), phoneOf(boris)]) {
      expect(text).not.toContain(trace);
    }
  });

  it('says of every column that it leaves out why it does', async () => {
    const { rows } = await db.admin.query<{ table: string; column: string }>(
      `SELECT table_name AS "table", column_name AS "column" FROM information_schema.columns
       WHERE table_schema = 'public' AND table_name = ANY($1)
         AND data_type NOT IN ('uuid', 'bytea')`,
      [EXPORTED.map(({ table }) => table)],
    );
    const real = rows.map(({ table, column }) => `${table}.${column}`);
    const known = EXPORTED.flatMap(({ table, columns, leftOut = {} }) =>
      [...Object.keys(columns), ...Object.keys(leftOut)].map((column) => `${table}.${column}`),
    );
    expect(known.toSorted()).toEqual(real.toSorted());
  });

  it('writes a day as a day, and leaves out what is unknown', async () => {
    const ana = newMember();
    await PLANTERS['member']?.(db, ana);
    await db.admin.query(
      `INSERT INTO profile (member_id, name, grown_up_on) VALUES ($1, 'Ана', '2031-05-06')`,
      [ana.id],
    );
    await db.admin.query('UPDATE member SET email = NULL WHERE id = $1', [ana.id]);

    const parts = await copy(ana);

    expect(
      part(parts, 'profile')
        ?.rows.flat()
        .map(({ value }) => value),
    ).toEqual(['Ана', '2031-05-06']);
    expect(
      part(parts, 'member')
        ?.rows.flat()
        .map(({ column }) => column),
    ).not.toContain('email');
  });

  it('has several words together, and leaves them out when there are none', async () => {
    const ana = newMember();
    await PLANTERS['item_decision']?.(db, ana);
    await db.admin.query(
      `INSERT INTO item_decision (id, item_id, member_id, decided_at, decided_by, outcome, checks)
       SELECT gen_random_uuid(), item_id, member_id, now() + interval '1 day', decided_by, 'published', '{words}'
       FROM item_decision`,
    );

    const decisions = part(await copy(ana), 'item_decision')?.rows;

    expect(decisions?.map((row) => row.map(({ column, value }) => [column, value]))).toEqual([
      [
        ['decided_at', expect.any(String)],
        ['outcome', 'published'],
      ],
      [
        ['decided_at', expect.any(String)],
        ['outcome', 'sent_back'],
        ['reasons', '["facts_unclear","other"]'],
        ['words', 'Напиши кой е снимал.'],
      ],
    ]);
  });

  it('has the latest first, and says when there is more than it can hold', async () => {
    const ana = newMember();
    await PLANTERS['member']?.(db, ana);
    await db.admin.query(
      `INSERT INTO audit_log (id, action, member_id, created_at)
       SELECT gen_random_uuid(), 'test.' || number, $1, '2026-01-01'::timestamptz + number * interval '1 minute'
       FROM generate_series(1, 1001) AS number`,
      [ana.id],
    );

    const log = part(await copy(ana), 'audit_log');

    expect(log?.more).toBe(true);
    expect(log?.rows).toHaveLength(1000);
    expect(log?.rows[0]?.map(({ value }) => value)).toEqual([
      '2026-01-01T16:41:00+00:00',
      'test.1001',
    ]);
  });

  it('has what our team did with the account, but not who it was or what they wrote', async () => {
    const [ana, admin] = [newMember(), newMember()];
    await PLANTERS['member']?.(db, ana);
    await db.admin.query(
      `INSERT INTO audit_log (id, action, member_id, subject_type, subject_id, purpose, reason)
       VALUES (gen_random_uuid(), 'member_opened', $1, 'member', $2, 'help', 'Boris wrote for her'),
         (gen_random_uuid(), 'member_opened', $1, 'member', $1, 'help', 'Somebody else'),
         (gen_random_uuid(), 'item_hidden', $1, 'item', $2, NULL, NULL)`,
      [admin.id, ana.id],
    );

    const log = part(await copy(ana), 'audit_log');

    expect(log?.rows.map((row) => row.map(({ column, value }) => [column, value]))).toEqual([
      [
        ['created_at', expect.any(String)],
        ['action', 'member_opened'],
        ['purpose', 'help'],
      ],
    ]);
  });

  it('has the consents that came with the address before there was an account', async () => {
    const ana = newMember();
    await PLANTERS['member']?.(db, ana);
    await PLANTERS['news_reader']?.(db, ana);
    await PLANTERS['consent_slip']?.(db, ana);
    await db.admin.query(
      'UPDATE consent SET member_id = NULL, slip_id = (SELECT id FROM consent_slip)',
    );

    const consents = part(await copy(ana), 'consent')?.rows;

    expect(consents).toHaveLength(1);
    expect(consents?.flat()).toContainEqual({
      table: 'news_reader',
      column: 'email',
      as: 'text',
      value: emailOf(ana),
    });
  });
});
