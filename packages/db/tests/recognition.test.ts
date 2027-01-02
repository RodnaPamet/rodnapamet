import { randomUUID } from 'node:crypto';
import { expect, it } from 'vitest';
import { PLANTERS } from './planters.ts';
import { newMember, testDatabase } from './setup/database.ts';

/** Ana, and somebody whom she recognises in a photograph. */
async function world() {
  const db = await testDatabase();
  const ana = newMember();
  await PLANTERS['recognition']?.(db, ana);
  return {
    ...{ db, ana },
    change: (what: string) => db.admin.query(`UPDATE recognition SET ${what}`),
    system: (sql: string) => db.as('rodnapamet_system', undefined, sql),
  };
}

const DENIED = { code: '42501' };

it('somebody recognised has a name, a place in the picture, and years that can be right', async () => {
  const { change } = await world();
  for (const [wrong, rule] of [
    ["name = ''", 'recognition_name_fits'],
    ["name = repeat('а', 151)", 'recognition_name_fits'],
    ['died_in = born_in - 1', 'recognition_years_are_in_order'],
    ['born_in = NULL, died_in = 0', 'recognition_years_are_in_order'],
    ['x = 1001', 'recognition_is_in_the_picture'],
    ['y = -1', 'recognition_is_in_the_picture'],
    ["agreed_at = sent_at - interval '1 second'", 'recognition_is_agreed_to_later'],
  ] as const) {
    await expect(change(wrong), wrong).rejects.toMatchObject({ constraint: rule });
  }
  await change('born_in = NULL, died_in = NULL, agreed_at = sent_at');
});

it('nobody changes whom somebody recognised, and the site cannot even read it', async () => {
  const { db, ana, system } = await world();
  for (const role of [ana.id, undefined]) {
    await expect(
      db.as('rodnapamet_app', role, 'SELECT name FROM recognition'),
    ).rejects.toMatchObject(DENIED);
  }
  await expect(system("UPDATE recognition SET name = 'Друга'")).rejects.toMatchObject(DENIED);
  await system("UPDATE recognition SET agreed_at = now() + interval '1 second'");
});

it('it goes with the picture, and with whoever said it', async () => {
  const { db, ana } = await world();
  const boyan = newMember();
  await PLANTERS['member']?.(db, boyan);
  await db.admin.query(
    `INSERT INTO recognition (id, file_id, member_id, name, x, y, known_from, sent_at)
     SELECT $1, file_id, $2, name, x, y, known_from, sent_at FROM recognition`,
    [randomUUID(), boyan.id],
  );
  await db.admin.query('DELETE FROM member WHERE id = $1', [boyan.id]);
  const left = async () =>
    (await db.admin.query('SELECT member_id FROM recognition')).rows as unknown[];
  expect(await left()).toEqual([{ member_id: ana.id }]);
  await db.admin.query('DELETE FROM archive_file');
  expect(await left()).toEqual([]);
});

it('our record about it says who, and about which item', async () => {
  const { db, ana } = await world();
  const write = (member: string | null, item: string | null) =>
    db.admin.query(
      `INSERT INTO audit_log (id, member_id, action, subject_type, subject_id)
       VALUES ($1, $2, 'recognition_opened', 'item', $3)`,
      [randomUUID(), member, item],
    );
  const rule = { constraint: 'a_recognition_names_its_item' };
  await expect(write(null, randomUUID())).rejects.toMatchObject(rule);
  await expect(write(ana.id, null)).rejects.toMatchObject(rule);
  await write(ana.id, randomUUID());
});
