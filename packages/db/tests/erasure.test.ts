import { randomUUID } from 'node:crypto';
import type { Member } from '@rodnapamet/domain';
import { beforeEach, describe, expect, it } from 'vitest';
import { DATA_HANDLING, eraseMember, holdMember, itemsThatMayStay, NOBODY } from '../src/index.ts';
import { emailOf, nameOf, phoneOf, plantEverywhere, PLANTERS } from './planters.ts';
import { newMember, testDatabase, type TestDatabase } from './setup/database.ts';

let db: TestDatabase;
beforeEach(async () => {
  db = await testDatabase();
});

const TABLES = Object.keys(DATA_HANDLING);

/** Every member here is about to leave: see the planters. What everybody sees of theirs goes, unless they let it stay. */
const erase = ({ id }: Member, itemsStay = false) =>
  db.withSystem('Test', async (tx) => {
    const held = await holdMember(tx, { id });
    if (!held) throw new Error('There is no such member.');
    await tx.departure.updateMany({ where: { memberId: id }, data: { itemsStay } });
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

describe('what stays when a member leaves', () => {
  /** What the planters have planted of somebody, as if our team had let it through. */
  async function published(): Promise<Member> {
    const ana = newMember();
    await plantEverywhere(db, ana);
    await db.admin.query(`
      SET session_replication_role = replica;
      UPDATE archive_item SET state = 'published', published_at = now() WHERE member_id = '${ana.id}';
      SET session_replication_role = origin;`);
    return ana;
  }

  const items = async () =>
    (await db.admin.query('SELECT member_id, calendar_by, state FROM archive_item ORDER BY state'))
      .rows as unknown[];

  const howMany = ({ id }: Member) => db.withSystem('Test', async (tx) => itemsThatMayStay(tx, id));

  it('goes with them if they have not said so', async () => {
    const ana = await published();
    await erase(ana);
    expect(await items()).toEqual([]);
    expect((await db.admin.query('SELECT FROM member')).rowCount).toBe(0);
  });

  it('belongs to nobody, and nothing in it leads to them', async () => {
    const ana = await published();
    expect(await howMany(ana)).toBe(1);

    await erase(ana, true);

    expect(await items()).toEqual([{ member_id: NOBODY, calendar_by: NOBODY, state: 'published' }]);
    const after = await everything();
    for (const trace of [emailOf(ana), nameOf(ana), phoneOf(ana)]) {
      expect(after.filter(({ row }) => row.includes(trace))).toEqual([]);
    }
    const named = after.filter(({ row }) => row.includes(ana.id)).map(({ table }) => table);
    expect(new Set(named)).toEqual(new Set(['outbox', 'audit_log', 'consent', 'item_seal']));
    // The files, places, people and chapters of the item have stayed with it.
    const stayed = new Set(
      after.filter(({ row }) => row.includes(NOBODY)).map(({ table }) => table),
    );
    for (const table of [
      'archive_file',
      'archive_item_settlement',
      'recording_chapter',
      'person_mention',
    ]) {
      expect(stayed).toContain(table);
    }
    for (const table of ['item_link', 'notification', 'profile']) {
      expect(stayed).not.toContain(table);
    }
    const { rows: told } = await db.admin.query<{ words: string | null }>(
      'SELECT words FROM item_decision',
    );
    expect(told).toEqual([{ words: null }]);
  });

  it('says to the list of those who are gone that it has stayed', async () => {
    const ana = await published();
    await erase(ana, true);
    const { rows } = await db.admin.query<{ data: unknown }>(
      "SELECT data FROM outbox WHERE name = 'member.erased' AND aggregate_id = $1",
      [ana.id],
    );
    expect(rows).toEqual([{ data: { itemsTo: NOBODY } }]);
  });

  it.each(['in_review', 'hidden'])('is nothing that is %s', async (state) => {
    const ana = await published();
    await db.admin.query(`
      SET session_replication_role = replica;
      UPDATE archive_item SET state = '${state}' WHERE member_id = '${ana.id}';
      SET session_replication_role = origin;`);
    expect(await howMany(ana)).toBe(0);
    const { rows: hers } = await db.admin.query<{ id: string }>('SELECT id FROM archive_item');
    await erase(ana, true);
    expect(await items()).toEqual([]);

    // In an older copy of the database it may still be public, so the list of what is gone names it.
    const { rows: gone } = await db.admin.query<{ id: string }>(
      "SELECT aggregate_id AS id FROM outbox WHERE name = 'archive_item.removed'",
    );
    expect(gone).toEqual(hers);
  });

  it('is nothing to which they have agreed as somebody in it', async () => {
    const ana = await published();
    await db.admin.query(
      `INSERT INTO consent (id, member_id, purpose, text_version, language, way, given_at, thing_id)
       SELECT $1, member_id, 'photo', 1, 'bg', 'tap', now(), id FROM archive_item`,
      [randomUUID()],
    );
    expect(await howMany(ana)).toBe(0);
    await erase(ana, true);
    expect(await items()).toEqual([]);
  });

  it('stays also when a second member leaves', async () => {
    await erase(await published(), true);
    await erase(await published(), true);
    expect(await items()).toHaveLength(2);
  });

  it('never goes to somebody else, and nobody is never erased', async () => {
    const [ana, boris] = [await published(), newMember()];
    await plantEverywhere(db, boris);
    const give = (to: string, whose: Member) =>
      db.as(
        'rodnapamet_system',
        undefined,
        `UPDATE archive_item SET member_id = '${to}' WHERE member_id = '${whose.id}'`,
      );
    await expect(give(boris.id, ana)).rejects.toThrow('stays with its contributor');
    await erase(ana, true);
    await expect(give(NOBODY, boris)).rejects.toThrow('stays with its contributor');
    await expect(give(boris.id, { ...ana, id: NOBODY })).rejects.toThrow(
      'stays with its contributor',
    );

    await db.as('rodnapamet_system', undefined, `DELETE FROM member WHERE id = '${NOBODY}'`);
    expect((await db.admin.query('SELECT FROM member WHERE id = $1', [NOBODY])).rowCount).toBe(1);
  });

  it('is never open for a change again', async () => {
    await erase(await published(), true);
    await expect(
      db.admin.query(`
        SET session_replication_role = replica;
        UPDATE archive_item SET state = 'draft';`),
    ).rejects.toThrow('archive_item_of_nobody_is_not_changed');
  });
});
