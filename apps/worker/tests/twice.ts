import type { FileStore } from '@rodnapamet/core/files';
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
  const { files } = context;
  await files.put(`copies/${event.about}/small`, { bytes: Buffer.of(1), type: 'image/webp' });
  const said = { bytes: Buffer.from('0 Добър ден.'), type: 'audio/mp4' };
  await files.put(`copies/${event.about}/sound`, said);
  await files.put(`originals/${event.about}`, { bytes: Buffer.of(2), type: 'image/jpeg' });
  const everything = async () => [
    ...[await contents(database), await filesIn('gone', files), await filesIn('copies', files)],
  ];
  const before = await everything();
  await handle(event, context);
  const once = await everything();
  expect(once, 'The example must make the consumer do something.').not.toEqual(before);
  await handle(event, context);
  expect(await everything()).toEqual(once);
}

/** The lists beside our files are in "gone", and what the pages show is in "copies". */
async function filesIn(folder: string, files: FileStore) {
  const found = new Map<string, unknown>();
  for await (const key of files.list(folder)) found.set(key, await files.read(key));
  return found;
}
