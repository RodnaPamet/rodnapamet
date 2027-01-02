import { plantNames } from '@rodnapamet/db/testing/planters';
import { describe, expect, it } from 'vitest';
import type { ItemDraft } from '../../src/archive/index.ts';
import { archiveOfPlace } from '../../src/archive/timeline.ts';
import { indexItem } from '../../src/search.ts';
import { archive, BELITSA, TRYAVNA } from './tools.ts';

const NOTHING = { count: 0, decades: [] };

/** The archive, a worker that does at once what it is asked for, and a visitor at the page of a settlement. */
async function world() {
  const all = await archive();
  const { database, clock } = all;
  await plantNames(database);
  const publish = async (edtf: string | null, changes: Partial<ItemDraft> = {}) => {
    const date = edtf === null ? null : { edtf, calendar: null };
    const id = await all.published({ dated: edtf, date, rights: 'own_work', ...changes });
    await database.admin.query(
      `UPDATE archive_file SET state = 'ready', checked_at = now(), width = 900, height = 600 WHERE item_id = $1`,
      [id],
    );
    await indexItem(id, { database, clock });
    clock.advance(1000);
    return id;
  };
  const at = (settlement: string) => archiveOfPlace(settlement, { database });
  /** The items of each decade by their titles, and a "+" if there are others. */
  const lines = async (settlement: string) => {
    const { decades } = await at(settlement);
    return decades.map(({ decade, items, isMore }) =>
      [decade, ...items.map(({ title }) => title), ...(isMore ? ['+'] : [])].join(' '),
    );
  };
  return { ...all, publish, at, lines };
}

describe('the archive on the page of a settlement', () => {
  it('is empty at first', async () => {
    const { at } = await world();
    expect(await at(BELITSA)).toEqual(NOTHING);
  });

  it('stands in the order of time, and what nobody can date comes last', async () => {
    const { publish, at, lines } = await world();
    await publish(null, { title: 'unknown' });
    await publish('19XX', { title: 'century' });
    await publish('1938', { title: 'later' });
    const earlier = await publish('1931', { title: 'earlier' });
    await publish('1887', { title: 'oldest' });
    expect(await lines(BELITSA)).toEqual(['1880 oldest', '1930 earlier later', expect.any(String)]);
    const { count, decades } = await at(BELITSA);
    expect(count).toBe(5);
    expect(decades[1]?.items[0]).toEqual({
      ...{ id: earlier, kind: 'photo', title: 'earlier', dated: '1931' },
      ...{ date: { edtf: '1931', calendar: null }, settlements: [BELITSA] },
      ...{ width: 900, height: 600, seconds: null },
    });
    expect(decades[2]?.decade).toBeNull();
    expect(new Set(decades[2]?.items.map(({ title }) => title))).toEqual(
      new Set(['unknown', 'century']),
    );
    expect(await at(TRYAVNA)).toEqual(NOTHING);
  });

  it('shows all of it while it is small, and afterwards four of each decade', async () => {
    const { publish, at, lines } = await world();
    for (const year of [0, 1, 2, 3, 4, 5]) await publish(`193${year}`, { title: `no. ${year}` });
    await publish('1921', { title: 'one' });
    await publish('1922', { title: 'two' });
    expect(await lines(BELITSA)).toEqual([
      '1920 one two',
      '1930 no. 0 no. 1 no. 2 no. 3 no. 4 no. 5',
    ]);

    await publish('1936', { title: 'no. 6' });
    expect(await lines(BELITSA)).toEqual(['1920 one two', '1930 no. 3 no. 4 no. 5 no. 6 +']);
    expect(await at(BELITSA)).toMatchObject({ count: 9 });
  });

  it('neither shows nor counts what was taken down', async () => {
    const { publish, move, at } = await world();
    await move(await publish('1931'), 'team', 'hidden');
    expect(await at(BELITSA)).toEqual(NOTHING);
  });

  it('does not count what disappears while the page is made', async () => {
    const { publish, database, at, lines } = await world();
    const gone = await publish('1931', { title: 'gone' });
    // The search still knows it, as in the moment between its answer and the look at the items.
    const entry = `SELECT * FROM archive_entry WHERE item_id = '${gone}'`;
    await database.admin.query(`CREATE TABLE before AS ${entry}`);
    await database.admin.query(`UPDATE archive_item SET state = 'hidden' WHERE id = $1`, [gone]);
    await database.admin.query('INSERT INTO archive_entry SELECT * FROM before');
    expect(await at(BELITSA)).toEqual(NOTHING);
    await publish('1932', { title: 'here' });
    expect(await lines(BELITSA)).toEqual(['1930 here']);
    expect((await at(BELITSA)).count).toBe(1);
  });
});
