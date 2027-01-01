import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { PLANTERS } from './planters.ts';
import { newMember, testDatabase } from './setup/database.ts';

type Row = Readonly<Record<string, unknown>>;

const DAY = 24 * 60 * 60 * 1000;
const TEAM = randomUUID();

/** A member with something in the archive, and one of us who takes it down. */
async function world() {
  const db = await testDatabase();
  const ana = newMember();
  await PLANTERS['archive_file']?.(db, ana);
  const { rows } = await db.admin.query<{ id: string }>('SELECT id FROM archive_item');
  const item = String(rows[0]?.id);
  const insert = async (table: string, row: Row) => {
    const names = Object.keys(row);
    const places = names.map((_, index) => `$${String(index + 1)}`).join(', ');
    await db.admin.query(
      `INSERT INTO ${table} (${names.join(', ')}) VALUES (${places})`,
      Object.values(row),
    );
  };
  const now = new Date();
  const takeDown = (more: Row = {}) =>
    insert('item_takedown', {
      ...{ id: randomUUID(), item_id: item, member_id: ana.id, ground: 'law', cause: 'team' },
      ...{ explanation: 'На снимката се вижда личен документ.', taken_down_at: now },
      ...{ taken_down_by: TEAM, ended_at: null, removed_by: null, ...more },
    });
  /** Moves the item in the way of our servers, or of the contributor. */
  const move = (to: string, by: 'rodnapamet_system' | 'rodnapamet_app') =>
    db.as(by, by === 'rodnapamet_app' ? ana.id : undefined, `UPDATE archive_item SET ${to}`);
  return { db, ana, item, now, insert, takeDown, move };
}

const violates = (constraint: string) => ({ constraint });

describe('taking an item down', () => {
  it('needs reasons, and somebody other than the contributor', async () => {
    const { ana, takeDown } = await world();
    for (const [wrong, rule] of [
      [{ taken_down_by: ana.id }, 'item_takedown_is_not_by_the_contributor'],
      [{ explanation: 'Махаме го.' }, 'item_takedown_is_explained'],
      [{ explanation: 'а'.repeat(2001) }, 'item_takedown_is_explained'],
      [{ member_id: randomUUID() }, 'item_takedown_item_id_member_id_fkey'],
    ] as const) {
      await expect(takeDown(wrong), rule).rejects.toMatchObject(violates(rule));
    }
    await takeDown();
  });

  it('lasts until it is decided, and then there can be another one', async () => {
    const { now, takeDown } = await world();
    const before = new Date(now.getTime() - DAY);
    await takeDown({ taken_down_at: before, ended_at: now });
    await takeDown();
    await expect(takeDown()).rejects.toMatchObject(violates('item_takedown_is_one_at_a_time'));
    await expect(takeDown({ ended_at: before })).rejects.toMatchObject(
      violates('item_takedown_ends_after_it_began'),
    );
  });

  it('is followed by a removal only if somebody else removes the item', async () => {
    const { ana, now, takeDown } = await world();
    const removedBy = (who: string) => takeDown({ ended_at: now, removed_by: who });
    for (const who of [TEAM, ana.id]) {
      await expect(removedBy(who)).rejects.toMatchObject(
        violates('item_takedown_needs_two_to_remove'),
      );
    }
    await expect(takeDown({ removed_by: randomUUID() })).rejects.toMatchObject(
      violates('item_takedown_ends_with_the_removal'),
    );
    await removedBy(randomUUID());
  });

  it('is told only to the contributor, without who did it', async () => {
    const { db, ana, takeDown } = await world();
    await takeDown();
    const seen = (viewer: string | undefined, columns: string) =>
      db.as('rodnapamet_app', viewer, `SELECT ${columns} FROM item_takedown`);
    expect((await seen(ana.id, 'ground, cause')).rows).toEqual([{ ground: 'law', cause: 'team' }]);
    for (const other of [undefined, newMember().id]) {
      expect((await seen(other, 'ground')).rows).toEqual([]);
    }
    for (const column of ['taken_down_by', 'removed_by']) {
      await expect(seen(ana.id, column), column).rejects.toThrow('permission denied');
    }
  });

  it('keeps the reasons as they were written', async () => {
    const { db, takeDown } = await world();
    await takeDown();
    for (const change of [`explanation = 'а'`, `ground = 'rules'`, 'taken_down_by = item_id']) {
      await expect(
        db.as('rodnapamet_system', undefined, `UPDATE item_takedown SET ${change}`),
        change,
      ).rejects.toThrow('permission denied');
    }
  });

  it('is forgotten a year after it was decided, or after the contributor removed the item', async () => {
    const { db, now, takeDown } = await world();
    const ago = (days: number) => new Date(now.getTime() - days * DAY);
    const left = async () => {
      await db.deliveries.tidy();
      return (await db.admin.query('SELECT FROM item_takedown')).rowCount;
    };
    await takeDown({ taken_down_at: ago(400), ended_at: ago(366) });
    await takeDown({ taken_down_at: ago(400), ended_at: ago(364) });
    await takeDown({ taken_down_at: ago(400) });
    expect(await left()).toBe(2);

    await db.admin.query(`UPDATE archive_item SET state = 'removed', changed_at = $1`, [ago(364)]);
    expect(await left()).toBe(2);
    await db.admin.query(`UPDATE archive_item SET changed_at = $1`, [ago(366)]);
    expect(await left()).toBe(1);
  });
});

describe('an item that we have taken down', () => {
  it('can be hidden before anybody has published it, but only by us', async () => {
    const { move } = await world();
    await expect(move(`state = 'hidden'`, 'rodnapamet_app')).rejects.toMatchObject({
      code: '23001',
    });
    expect((await move(`state = 'hidden'`, 'rodnapamet_system')).rowCount).toBe(1);
  });

  it('goes back to the contributor only from us, and marked', async () => {
    const { move } = await world();
    await move(`state = 'hidden', watched = false`, 'rodnapamet_system');
    for (const by of ['rodnapamet_app', 'rodnapamet_system'] as const) {
      await expect(move(`state = 'draft'`, by), by).rejects.toMatchObject({ code: '23001' });
    }
    await expect(
      move(`state = 'draft', watched = true`, 'rodnapamet_app'),
      'marked by the contributor',
    ).rejects.toThrow();
    const back = await move(`state = 'draft', watched = true`, 'rodnapamet_system');
    expect(back.rowCount).toBe(1);
  });
});

describe('the record of what we do', () => {
  it('says which item one of us has taken down or removed', async () => {
    const { item, insert } = await world();
    for (const action of ['item_taken_down', 'item_removed']) {
      const act = (more: Row = {}) =>
        insert('audit_log', {
          ...{ id: randomUUID(), member_id: TEAM, action },
          ...{ subject_type: 'item', subject_id: item, ...more },
        });
      for (const wrong of [{ member_id: null }, { subject_type: null, subject_id: null }]) {
        await expect(act(wrong)).rejects.toMatchObject(violates('an_item_that_goes_is_named'));
      }
      await act();
    }
  });
});
