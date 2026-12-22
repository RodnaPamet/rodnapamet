import type { DeliveredEvent } from '@rodnapamet/db';
import type { TestDatabase } from '@rodnapamet/db/testing';
import { expect } from 'vitest';
import type { Consumer } from '../src/consumer.ts';
import { testTools } from './tools.ts';

/** Every row of every table, except the log of who did what: there, twice is right. */
async function contents({ admin }: TestDatabase): Promise<Record<string, unknown>> {
  const { rows } = await admin.query<{ name: string }>(
    `SELECT tablename AS name FROM pg_tables
     WHERE schemaname = 'public' AND tablename NOT IN ('_prisma_migrations', 'audit_log')
     ORDER BY tablename`,
  );
  const tables: Record<string, unknown> = {};
  for (const { name } of rows) {
    const table = await admin.query<{ row: unknown }>(
      `SELECT to_jsonb(t) AS row FROM "${name}" AS t ORDER BY to_jsonb(t)::text`,
    );
    tables[name] = table.rows.map(({ row }) => row);
  }
  return tables;
}

/** Events may arrive more than once. This proves that the second time changes nothing. */
export async function expectTwiceIsOnce(
  database: TestDatabase,
  { handle }: Consumer,
  event: DeliveredEvent,
): Promise<void> {
  const context = { ...testTools(), database, signal: new AbortController().signal };
  const before = await contents(database);
  await handle(event, context);
  const once = await contents(database);
  expect(once, 'The example must make the consumer do something.').not.toEqual(before);
  await handle(event, context);
  expect(await contents(database)).toEqual(once);
}
