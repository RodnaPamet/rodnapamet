import { describe, expect, it } from 'vitest';
import { openSeal } from '../src/sealed.ts';
import { PLANTERS } from './planters.ts';
import { newMember, testDatabase } from './setup/database.ts';

const seal = async () => {
  const db = await testDatabase();
  const ana = newMember();
  await PLANTERS['item_seal']?.(db, ana);
  const change = (sets: string) => db.admin.query(`UPDATE item_seal SET ${sets}`);
  const { rows } = await db.admin.query<{ files: string[] }>('SELECT files FROM item_seal');
  return { db, ana, change, file: rows[0]?.files[0] };
};
const violates = (constraint: string) => ({ constraint });

describe('something sealed', () => {
  it('has a reason, an end, and was not sealed by whoever brought it', async () => {
    const { change } = await seal();
    for (const [sets, constraint] of [
      ['sealed_by = member_id', 'item_seal_is_not_by_the_contributor'],
      ["explanation = 'Too short.'", 'item_seal_is_explained'],
      ["explanation = repeat('a', 2001)", 'item_seal_is_explained'],
      ['keep_until = sealed_at', 'item_seal_ends_after_it_began'],
    ] as const) {
      await expect(change(sets), sets).rejects.toMatchObject(violates(constraint));
    }
  });

  it('can be read by nobody but the owner of the tables', async () => {
    const { db, ana } = await seal();
    const known =
      'SELECT item_id, member_id, sealed_at, sealed_by, files, keep_until FROM item_seal';
    expect((await db.as('rodnapamet_system', undefined, known)).rows).toHaveLength(1);
    for (const secret of ['explanation', 'kept', '*']) {
      const look = db.as('rodnapamet_system', undefined, `SELECT ${secret} FROM item_seal`);
      await expect(look, secret).rejects.toThrow('permission denied');
    }
    for (const sets of ["explanation = 'Something else, and nothing bad.'", 'keep_until = now()']) {
      const change = db.as('rodnapamet_system', undefined, `UPDATE item_seal SET ${sets}`);
      await expect(change, sets).rejects.toThrow('permission denied');
    }
    await expect(db.as('rodnapamet_app', ana.id, known)).rejects.toThrow('permission denied');
    const { rows } = await db.admin.query<{ id: string }>('SELECT item_id AS id FROM item_seal');
    expect(await openSeal(db.urls.owner, rows[0]?.id ?? '')).toMatchObject({
      explanation: 'Something that only the police should look at.',
      kept: { title: 'Something' },
    });
    expect(await openSeal(db.urls.owner, ana.id)).toBeUndefined();
  });

  it('is deleted when its time is over, and then its files go too', async () => {
    const { db, change, file } = await seal();
    const gone = async () =>
      (
        await db.admin.query<{ aggregate_id: string; member_id: string | null }>(
          "SELECT aggregate_id, member_id FROM outbox WHERE name = 'archive_file.gone'",
        )
      ).rows;
    await db.deliveries.tidy();
    expect(await gone()).toEqual([]);
    await change("sealed_at = now() - interval '367 days', keep_until = now() - interval '2 days'");
    await db.deliveries.tidy();
    expect((await db.admin.query('SELECT 1 FROM item_seal')).rows).toEqual([]);
    expect(await gone()).toEqual([{ aggregate_id: file, member_id: null }]);
  });

  it('stays when whoever brought it is deleted', async () => {
    const { db, ana } = await seal();
    await db.admin.query('DELETE FROM member WHERE id = $1', [ana.id]);
    const { rows } = await db.admin.query('SELECT member_id FROM item_seal');
    expect(rows).toEqual([{ member_id: ana.id }]);
  });
});
