import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { itemsInArchive, lockItem } from '../src/reviews.ts';
import { PLANTERS } from './planters.ts';
import { newMember, testDatabase } from './setup/database.ts';

type Row = Readonly<Record<string, unknown>>;

/** A member with something in the archive that one of us looks after. */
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
  const of = { item_id: item, member_id: ana.id };
  const now = new Date();
  const review = (more: Row = {}) =>
    insert('item_review', {
      ...of,
      ...{ reviewer: randomUUID(), taken_at: now, until: new Date(now.getTime() + 1000), ...more },
    });
  const decision = (more: Row = {}) =>
    insert('item_decision', {
      ...{ id: randomUUID(), ...of, decided_at: now, decided_by: randomUUID() },
      ...{ outcome: 'sent_back', checks: '{}', reasons: '{facts_unclear}', words: null, ...more },
    });
  return { db, ana, item, now, insert, review, decision };
}

const violates = (constraint: string) => ({ constraint });

describe('the review of an item', () => {
  it('belongs to one of us who has not brought it, and ends', async () => {
    const { ana, now, review } = await world();
    for (const [wrong, rule] of [
      [{ reviewer: ana.id }, 'item_review_is_not_by_the_contributor'],
      [{ until: now }, 'item_review_ends'],
      [{ member_id: randomUUID() }, 'item_review_item_id_member_id_fkey'],
    ] as const) {
      await expect(review(wrong), rule).rejects.toMatchObject(violates(rule));
    }
    await review();
    await expect(review()).rejects.toMatchObject(violates('item_review_pkey'));
  });

  it('is not seen by any visitor or member', async () => {
    const { db, ana, review } = await world();
    await review();
    for (const viewer of [undefined, ana.id]) {
      await expect(db.as('rodnapamet_app', viewer, 'SELECT * FROM item_review')).rejects.toThrow(
        'permission denied',
      );
    }
  });
});

describe('a decision about an item', () => {
  it('says what was looked at or why the item goes back', async () => {
    const { ana, decision } = await world();
    const published = { outcome: 'published', checks: '{words,pictures}', reasons: '{}' };
    for (const [wrong, rule] of [
      [{ decided_by: ana.id }, 'item_decision_is_not_by_the_contributor'],
      [{ ...published, checks: '{}' }, 'item_decision_is_published_after_a_look'],
      [{ checks: '{words}' }, 'item_decision_is_published_after_a_look'],
      [{ reasons: '{}' }, 'item_decision_is_sent_back_for_a_reason'],
      [{ ...published, reasons: '{double}' }, 'item_decision_is_sent_back_for_a_reason'],
      [{ reasons: '{double,other}' }, 'item_decision_is_explained'],
      [{ words: '' }, 'item_decision_has_short_words'],
      [{ words: 'а'.repeat(1001) }, 'item_decision_has_short_words'],
      [{ member_id: randomUUID() }, 'item_decision_item_id_member_id_fkey'],
    ] as const) {
      await expect(decision(wrong), rule).rejects.toMatchObject(violates(rule));
    }
    await decision(published);
    await decision({ reasons: '{other}', words: 'а' });
  });

  it('is seen by its contributor, but not who decided and what was looked at', async () => {
    const { db, ana, decision } = await world();
    await decision({ words: 'Напиши коя година е.' });
    const seen = (viewer: string | undefined, columns: string) =>
      db.as('rodnapamet_app', viewer, `SELECT ${columns} FROM item_decision`);
    expect((await seen(ana.id, 'words')).rows).toEqual([{ words: 'Напиши коя година е.' }]);
    for (const other of [undefined, newMember().id]) {
      expect((await seen(other, 'words')).rows).toEqual([]);
    }
    for (const column of ['decided_by', 'checks']) {
      await expect(seen(ana.id, column), column).rejects.toThrow('permission denied');
    }
  });

  it('is never changed, and goes only with the item', async () => {
    const { db, decision } = await world();
    await decision();
    for (const sql of [`UPDATE item_decision SET words = 'а'`, 'DELETE FROM item_decision']) {
      await expect(db.as('rodnapamet_system', undefined, sql), sql).rejects.toThrow(
        'permission denied',
      );
    }
    await db.admin.query('DELETE FROM archive_item');
    expect((await db.admin.query('SELECT FROM item_decision')).rowCount).toBe(0);
  });
});

describe('the record of what we do', () => {
  it.each([
    ['item_published', 'a_reviewed_item_is_named'],
    ['item_covered', 'a_covered_item_is_named'],
  ])('says which item it is about (%s)', async (action, rule) => {
    const { ana, item, insert } = await world();
    const act = (more: Row = {}) =>
      insert('audit_log', {
        ...{ id: randomUUID(), member_id: ana.id, action },
        ...{ subject_type: 'item', subject_id: item },
        ...more,
      });
    for (const wrong of [{ member_id: null }, { subject_type: null, subject_id: null }]) {
      await expect(act(wrong)).rejects.toMatchObject(violates(rule));
    }
    await act();
  });
});

describe('looking after an item', () => {
  it('makes everybody else wait until it is decided', async () => {
    const { db, item } = await world();
    const steps: string[] = [];
    const held = Promise.withResolvers<undefined>();
    const first = db.withSystem('test', async (tx) => {
      await lockItem(tx, item);
      held.resolve(undefined);
      await new Promise((resolve) => setTimeout(resolve, 200));
      steps.push('first');
    });
    await held.promise;
    await db.withSystem('test', async (tx) => {
      await lockItem(tx, item);
      steps.push('second');
    });
    await first;
    expect(steps).toEqual(['first', 'second']);
  });

  it('finds out that everybody already sees the same file in another item', async () => {
    const { db, ana, item } = await world();
    const found = () => db.withSystem('test', (tx) => itemsInArchive(tx, [item, randomUUID()]));
    expect([...(await found())]).toEqual([]);

    const other = randomUUID();
    await db.admin.query(
      `INSERT INTO archive_item (id, member_id, kind, state, title, holder, rights, shows_living, sent_at, published_at, begun_at, changed_at)
       VALUES ($1, $2, 'photo', 'published', 'Жътва', 'contributor', 'own_work', false, now(), now(), now(), now())`,
      [other, ana.id],
    );
    await db.admin.query(
      `INSERT INTO archive_file (id, item_id, member_id, position, type, size, fingerprint, state, begun_at, touched_at, arrived_at, checked_at, width, height)
       SELECT $1, $2, member_id, 1, type, size, fingerprint, 'ready', now(), now(), now(), now(), 800, 600 FROM archive_file`,
      [randomUUID(), other],
    );
    expect([...(await found())]).toEqual([item]);
  });
});
