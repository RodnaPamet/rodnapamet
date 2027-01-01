import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { lockTexts } from '../src/texts.ts';
import { PLANTERS } from './planters.ts';
import { newMember, testDatabase } from './setup/database.ts';

type Row = Readonly<Record<string, unknown>>;

/** A member with a photograph on which a program has read something, and corrections of that text. */
async function world() {
  const db = await testDatabase();
  const ana = newMember();
  await PLANTERS['archive_text']?.(db, ana);
  const { rows } = await db.admin.query<{ id: string }>('SELECT id FROM archive_file');
  const file = String(rows[0]?.id);
  const insert = (table: string, row: Row) => {
    const names = Object.keys(row);
    const places = names.map((_, index) => `$${String(index + 1)}`).join(', ');
    return db.admin.query(
      `INSERT INTO ${table} (${names.join(', ')}) VALUES (${places})`,
      Object.values(row),
    );
  };
  const version = (more: Row = {}) =>
    insert('text_version', {
      ...{ file_id: file, page: 1, number: 2, body: 'Протоколъ', is_checked: false },
      ...{ made_at: new Date(), ...more },
    });
  const correction = async (more: Row = {}) => {
    const id = randomUUID();
    await insert('text_correction', {
      ...{ id, member_id: ana.id, file_id: file, page: 1, version: 1, is_whole: false },
      changes: JSON.stringify([{ at: 0, before: ['а'], after: ['б'] }]),
      ...{ sent_at: new Date(), ...more },
    });
    return id;
  };
  const system = (sql: string) => db.as('rodnapamet_system', undefined, sql);
  return { db, ana, file, version, correction, system };
}

const DECIDED = { decided_at: new Date(), decided_by: randomUUID() };

describe('the versions of a text', () => {
  it('begin after what a program has read, and bring back only an older one', async () => {
    const { version } = await world();
    for (const [wrong, rule] of [
      [{ number: 1 }, 'text_version_follows_the_program'],
      [{ body: 'а'.repeat(100_001) }, 'text_version_fits'],
      [{ restored: 2 }, 'text_version_restores_an_older_one'],
      [{ restored: 0 }, 'text_version_restores_an_older_one'],
      [{ page: 2 }, 'text_version_file_id_page_fkey'],
    ] as const) {
      await expect(version(wrong), rule).rejects.toMatchObject({ constraint: rule });
    }
    await version({ restored: 1 });
  });

  it('are never changed, and go only with the text itself', async () => {
    const { db, version, correction, system } = await world();
    await version();
    await correction();
    for (const sql of ["UPDATE text_version SET body = 'друго'", 'DELETE FROM text_version']) {
      await expect(system(sql), sql).rejects.toMatchObject({ code: '42501' });
    }
    await system('DELETE FROM archive_text');
    const { rows } = await db.admin.query(
      `SELECT (SELECT count(*)::int FROM text_version) AS versions,
         (SELECT count(*)::int FROM text_correction) AS corrections`,
    );
    expect(rows).toEqual([{ versions: 0, corrections: 0 }]);
  });
});

describe('a correction of a text', () => {
  it('says something, and is decided by somebody, with a reason or in a version', async () => {
    const { correction } = await world();
    for (const [wrong, rule] of [
      [{ changes: '[]' }, 'text_correction_says_something'],
      [{ changes: '{}' }, 'text_correction_says_something'],
      [{ version: 0 }, 'text_correction_is_about_a_version'],
      [
        { version: 3, state: 'accepted', became: 2, ...DECIDED },
        'text_correction_is_about_a_version',
      ],
      [{ state: 'accepted', became: 2 }, 'text_correction_is_decided_by_somebody'],
      [{ decided_at: new Date() }, 'text_correction_is_decided_by_somebody'],
      [{ state: 'declined', ...DECIDED }, 'text_correction_is_declined_with_a_reason'],
      [{ state: 'accepted', ...DECIDED }, 'text_correction_is_accepted_into_a_version'],
    ] as const) {
      await expect(correction(wrong), JSON.stringify(wrong)).rejects.toMatchObject({
        constraint: rule,
      });
    }
    await correction({ changes: '[]', is_whole: true });
    await expect(correction()).rejects.toMatchObject({ constraint: 'text_correction_waits_once' });
  });

  it('is decided once, and only one that waits gives its place to another', async () => {
    const { db, correction, system } = await world();
    await correction();
    await expect(system("UPDATE text_correction SET changes = '[]'")).rejects.toMatchObject({
      code: '42501',
    });
    const decline = (reason: string) =>
      system(
        `UPDATE text_correction SET state = 'declined', decided_at = now(),
           decided_by = gen_random_uuid(), reason = '${reason}'`,
      );
    await decline('Не пише така.');
    await decline('Друго.');
    await correction();
    await system('DELETE FROM text_correction');
    const { rows } = await db.admin.query('SELECT state, reason FROM text_correction');
    expect(rows).toEqual([{ state: 'declined', reason: 'Не пише така.' }]);
  });

  it('is nothing that the site can read or write by itself', async () => {
    const { db, ana, correction, version } = await world();
    await correction();
    await version();
    for (const table of ['text_correction', 'text_version']) {
      await expect(
        db.as('rodnapamet_app', ana.id, `SELECT page FROM ${table}`),
        table,
      ).rejects.toMatchObject({ code: '42501' });
    }
  });
});

it('one after the other changes the texts of a file', async () => {
  const { db, file } = await world();
  const order: string[] = [];
  const { second } = await db.withSystem('test', async (tx) => {
    await lockTexts(tx, file);
    const next = db.withSystem('test', async (other) => {
      await lockTexts(other, file);
      order.push('second');
    });
    await new Promise((resolve) => setTimeout(resolve, 200));
    order.push('first');
    return { second: next };
  });
  await second;
  expect(order).toEqual(['first', 'second']);
});
