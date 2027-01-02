import { describe, expect, it } from 'vitest';
import { countFigures } from '../src/index.ts';
import { testDatabase, type TestDatabase } from './setup/database.ts';

const all = async (db: TestDatabase) =>
  (await db.admin.query('SELECT year, name, count FROM yearly_figure ORDER BY year, name'))
    .rows as unknown[];
const count = (db: TestDatabase, year: number, ...names: Parameters<typeof countFigures>[2][]) =>
  Promise.all(
    names.map((some) => db.withSystem('Count in a test', (tx) => countFigures(tx, year, some))),
  );

describe('the figures of a year', () => {
  it('grow by one each time, also when several things happen at once', async () => {
    const db = await testDatabase();
    await count(db, 2027, ['removal', 'seal'], ['seal', 'removal'], ['removal'], []);
    await count(db, 2028, ['removal']);
    expect(await all(db)).toEqual([
      { year: 2027, name: 'removal', count: 3 },
      { year: 2027, name: 'seal', count: 2 },
      { year: 2028, name: 'removal', count: 1 },
    ]);
  });

  it('can be read by everybody once the year is over, and not before', async () => {
    const db = await testDatabase();
    const { rows } = await db.admin.query<{ now: number }>(
      "SELECT extract(year FROM now() AT TIME ZONE 'Europe/Sofia')::int AS now",
    );
    const now = rows[0]?.now ?? 0;
    await db.admin.query(
      "INSERT INTO yearly_figure (year, name, count) VALUES ($1, 'seal', 1), ($1::int + 1, 'seal', 2)",
      [now],
    );
    const seen = async () =>
      (await db.as('rodnapamet_app', undefined, 'SELECT count FROM yearly_figure'))
        .rows as unknown[];
    expect(await seen()).toEqual([]);
    // No year before the first one can be counted, so the test has to open the gate for a moment.
    await db.admin.query('ALTER TABLE yearly_figure DROP CONSTRAINT yearly_figure_is_of_our_time');
    await db.admin.query('UPDATE yearly_figure SET year = year - 1');
    expect(await seen()).toEqual([{ count: 1 }]);
    const change = db.as('rodnapamet_app', undefined, 'UPDATE yearly_figure SET count = 0');
    await expect(change).rejects.toThrow('permission denied');
  });

  it.each([
    ["(2026, 'seal', 1)", 'yearly_figure_is_of_our_time'],
    ["(2027, 'Somebody we know', 1)", 'yearly_figure_has_a_name'],
    ["(2027, 'seal', 0)", 'yearly_figure_counts_something'],
  ])('are never %s', async (row, constraint) => {
    const db = await testDatabase();
    const insert = db.admin.query(`INSERT INTO yearly_figure (year, name, count) VALUES ${row}`);
    await expect(insert).rejects.toMatchObject({ constraint });
  });
});
