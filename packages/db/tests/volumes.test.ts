import { describe, expect, it } from 'vitest';
import { DATA_HANDLING, emit } from '../src/index.ts';
import { newMember, testDatabase } from './setup/database.ts';
import { fill, VOLUMES } from './volumes.ts';

const SHARE = 0.001;

describe('a database at its planned size', () => {
  it('has a volume for every table', () => {
    // Other tests compare DATA_HANDLING with the tables that really exist.
    expect(Object.keys(VOLUMES).toSorted()).toEqual(Object.keys(DATA_HANDLING).toSorted());
  });

  it('gets the promised number of rows, and all rules stay in force', async () => {
    const db = await testDatabase();
    await fill(db.admin, SHARE);
    for (const [table, { rows }] of Object.entries(VOLUMES)) {
      const result = await db.admin.query<{ count: string }>(`SELECT count(*) FROM ${table}`);
      expect(Number(result.rows[0]?.count), table).toBe(rows * SHARE);
    }
    const { rows: sleeping } = await db.admin.query(
      `SELECT tgname FROM pg_trigger WHERE tgenabled = 'D'`,
    );
    expect(sleeping).toEqual([]);
  });

  it('works like one that grew by itself', async () => {
    const db = await testDatabase();
    await fill(db.admin, SHARE);
    await db.withViewer(newMember(), (tx) =>
      emit(tx, { name: 'item.added', about: newMember().id }),
    );
    expect(await db.deliveries.spread([{ consumer: 'letters', event: 'item.added' }])).toBe(1);
    expect(await db.deliveries.take(['letters'], 60)).toMatchObject({
      event: { name: 'item.added' },
    });
  });
});
