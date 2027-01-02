import { randomUUID } from 'node:crypto';
import type { Member } from '@rodnapamet/domain';
import { beforeEach, describe, expect, it } from 'vitest';
import { DATA_HANDLING, eraseMember, holdMember } from '../src/index.ts';
import { emailOf, nameOf, phoneOf, plantEverywhere, PLANTERS } from './planters.ts';
import { newMember, testDatabase, type TestDatabase } from './setup/database.ts';

let db: TestDatabase;
beforeEach(async () => {
  db = await testDatabase();
});

const TABLES = Object.keys(DATA_HANDLING);

const erase = ({ id }: Member) =>
  db.withSystem('Test', async (tx) => {
    const held = await holdMember(tx, { id });
    if (!held) throw new Error('There is no such member.');
    await eraseMember(tx, held, new Date());
  });

/** Every row of the database as text, so that no column can be forgotten. */
async function everything(): Promise<{ table: string; row: string }[]> {
  const found = await Promise.all(
    TABLES.map(async (table) => {
      const { rows } = await db.admin.query<{ row: string }>(
        `SELECT ${table}::text AS row FROM ${table}`,
      );
      return rows.map(({ row }) => ({ table, row }));
    }),
  );
  return found.flat();
}

describe('R18: erasing a member', () => {
  it('says also which accounts of the old site were theirs, so that an import leaves them out', async () => {
    const ana = newMember();
    await plantEverywhere(db, ana);
    // The oldest of her accounts there has given this one its id.
    await db.admin.query('INSERT INTO old_account (id, member_id) VALUES ($1, $1)', [ana.id]);
    const { rows: hers } = await db.admin.query<{ id: string }>(
      'SELECT id FROM old_account WHERE member_id = $1',
      [ana.id],
    );
    expect(hers.length).toBeGreaterThan(1);

    await erase(ana);

    const { rows } = await db.admin.query<{ id: string }>(
      "SELECT aggregate_id AS id FROM outbox WHERE name = 'member.erased' ORDER BY id",
    );
    expect(rows).toEqual(hers.toSorted((a, b) => (a.id < b.id ? -1 : 1)));
  });

  it('leaves nothing of them in any table, except ids that lead to nobody', async () => {
    const ana = newMember();
    await plantEverywhere(db, ana);
    const before = await everything();
    expect(new Set(before.map(({ table }) => table))).toEqual(new Set(TABLES));

    await erase(ana);

    const after = await everything();
    for (const trace of [emailOf(ana), nameOf(ana), phoneOf(ana)]) {
      expect(before.filter(({ row }) => row.includes(trace))).not.toEqual([]);
      expect(after.filter(({ row }) => row.includes(trace))).toEqual([]);
    }
    const stillNamed = after.filter(({ row }) => row.includes(ana.id)).map(({ table }) => table);
    // What is kept for the police is kept with everything that we know: see item_seal in personal-data.ts.
    const named = ['outbox', 'audit_log', 'consent', 'item_seal'];
    expect(new Set(stillNamed)).toEqual(new Set(named));
    const kept = Object.entries(DATA_HANDLING).filter(
      ([, handling]) => !handling.personal || handling.erased === 'keep',
    );
    const mayBeLeft = new Set(kept.map(([table]) => table));
    expect(after.filter(({ table }) => !mayBeLeft.has(table))).toEqual([]);
  });

  it('touches nothing of anybody else', async () => {
    const [ana, boris] = [newMember(), newMember()];
    await plantEverywhere(db, boris);
    const before = await everything();
    await plantEverywhere(db, ana);

    await erase(ana);

    expect(await everything()).toEqual(expect.arrayContaining(before));
  });

  it('ends what they have agreed to, also with their address on a slip, and says so', async () => {
    const ana = newMember();
    await PLANTERS['departure']?.(db, ana);
    await PLANTERS['news_reader']?.(db, ana);
    await PLANTERS['consent_slip']?.(db, newMember());
    const consentOnSlip = randomUUID();
    await db.admin.query(
      `INSERT INTO consent (id, slip_id, purpose, text_version, language, way, given_at)
       SELECT $1, id, 'news', 1, 'bg', 'tap', now() FROM consent_slip`,
      [consentOnSlip],
    );
    await db.admin.query('INSERT INTO news_reader (consent_id, email) VALUES ($1, $2)', [
      consentOnSlip,
      emailOf(ana),
    ]);

    await erase(ana);

    const consents = await db.admin.query<{ id: string }>('SELECT id FROM consent');
    const ids = consents.rows.map(({ id }) => id).toSorted();
    expect(ids).toHaveLength(2);
    const ended = await db.admin.query(
      'SELECT consent_id AS id, way FROM consent_withdrawal ORDER BY consent_id',
    );
    expect(ended.rows).toEqual(ids.map((id) => ({ id, way: 'leaving' })));
    const { rows } = await db.admin.query<{ name: string; about: string }>(
      'SELECT name, aggregate_id AS about FROM outbox ORDER BY position',
    );
    expect(rows.at(-1)).toEqual({ name: 'member.erased', about: ana.id });
    expect(rows.slice(0, -1).map(({ name }) => name)).toEqual(ids.map(() => 'consent.withdrawn'));
    expect(
      rows
        .slice(0, -1)
        .map(({ about }) => about)
        .toSorted(),
    ).toEqual(ids);
  });

  it('is impossible as long as they have a profile and have not asked for it', async () => {
    const ana = newMember();
    await PLANTERS['profile']?.(db, ana);
    await PLANTERS['news_reader']?.(db, ana);
    const before = await everything();

    await expect(erase(ana)).rejects.toThrow();

    const after = await everything();
    // Only the note that somebody has tried is new.
    expect(after.filter(({ table }) => table !== 'audit_log')).toEqual(before);
  });

  it('works for somebody without an address, and for somebody without a telephone', async () => {
    const [ana, boris] = [newMember(), newMember()];
    await PLANTERS['departure']?.(db, ana);
    await PLANTERS['departure']?.(db, boris);
    await db.admin.query('UPDATE member SET email = NULL WHERE id = $1', [ana.id]);
    await db.admin.query('UPDATE member SET phone = NULL WHERE id = $1', [boris.id]);
    await PLANTERS['phone_code']?.(db, ana);
    await PLANTERS['address_proof']?.(db, boris);

    await erase(ana);
    await erase(boris);

    const left = (await everything()).map(({ table }) => table);
    expect(new Set(left)).toEqual(new Set(['outbox', 'audit_log']));
  });
});
