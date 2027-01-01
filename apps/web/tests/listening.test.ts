import { testDatabase, type TestDatabase } from '@rodnapamet/db/testing';
import { EXAMPLES, plantExamples } from '@rodnapamet/db/testing/examples';
import { plantAreas } from '@rodnapamet/db/testing/planters';
import { beforeEach, expect, it, vi } from 'vitest';
import { bring, useDatabase } from './connect.ts';

const { photo, talk } = EXAMPLES;
let database: TestDatabase;

beforeEach(async () => {
  vi.resetModules();
  database = await testDatabase();
  await plantAreas(database);
  await plantExamples(database.admin, '12');
  useDatabase(database);
});

const hear = (id: string, number: number) =>
  bring(
    new Request(`https://example.test/api/v1/archive/items/${id}/parts/${String(number)}/sound`),
  );

it('leads to the part of a recording that everybody may hear, for less time than the address works', async () => {
  const { status, headers } = await hear(talk, 2);
  expect(status).toBe(307);
  expect(headers.get('location')).toMatch(/5a92.*\/sound/);
  expect(headers.get('cache-control')).toBe('private, max-age=240');
});

it('leads nowhere when there is no such part, when it is a photograph, or when it is hidden', async () => {
  const wrong = [await hear(talk, 3), await hear(photo, 1)];
  await database.admin.query(`UPDATE archive_item SET state = 'hidden' WHERE id = $1`, [talk]);
  for (const answer of [...wrong, await hear(talk, 1)]) {
    expect([answer.status, answer.headers.get('location')]).toEqual([404, null]);
  }
});
