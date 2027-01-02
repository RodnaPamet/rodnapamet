import { testDatabase, type TestDatabase } from '@rodnapamet/db/testing';
import { EXAMPLES, plantExamples } from '@rodnapamet/db/testing/examples';
import { plantAreas } from '@rodnapamet/db/testing/planters';
import { NextRequest } from 'next/server';
import { randomUUID } from 'node:crypto';
import { beforeEach, expect, it, vi } from 'vitest';
import { useDatabase } from './connect.ts';

const { photo } = EXAMPLES;
let database: TestDatabase;

beforeEach(async () => {
  vi.resetModules();
  database = await testDatabase();
  await plantAreas(database);
  await plantExamples(database.admin, '12');
  useDatabase(database);
});

/** Which page is shown at an address, and what is said of keeping it. */
async function visit(path: string) {
  const { default: proxy } = await import('../proxy.ts');
  const { status, headers } = await proxy(new NextRequest(`https://example.test${path}`));
  const leads = headers.get('x-middleware-rewrite')?.replace('https://example.test', '');
  return { status, leads, kept: headers.get('cache-control') };
}

it('something in the archive has an address in each language, and nobody on the way keeps its page', async () => {
  const kept = 'private, no-cache';
  expect([await visit(`/arhiv/${photo}`), await visit(`/en/archive/${photo}`)]).toEqual([
    { status: 200, leads: `/bg/arhiv/${photo}`, kept },
    { status: 200, leads: `/en/arhiv/${photo}`, kept },
  ]);
});

it('nobody on the way keeps the page of a settlement either, because it shows what its archive holds', async () => {
  const kept = 'private, no-cache';
  expect([await visit('/selo/belitsa-12'), await visit('/en/town/tryavna-11')]).toEqual([
    { status: 200, leads: '/bg/selo/belitsa-12', kept },
    { status: 200, leads: '/en/grad/tryavna-11', kept },
  ]);
  expect((await visit('/oblast/gabrovo')).kept).toBeNull();
});

it('what is hidden can not be told from what never was, from the next moment on', async () => {
  await visit(`/arhiv/${photo}`);
  await database.admin.query(`UPDATE archive_item SET state = 'hidden' WHERE id = $1`, [photo]);
  const hidden = await visit(`/arhiv/${photo}`);
  expect(hidden).toEqual({ status: 200, leads: '/bg/missing', kept: 'no-cache' });
  expect(await visit(`/arhiv/${randomUUID()}`)).toEqual(hidden);
  expect((await visit(`/en/archive/${photo}`)).leads).toBe('/en/missing');
});

it('nothing is shown while nobody can say whether it may be seen', async () => {
  vi.stubEnv('APP_DATABASE_URL', 'postgres://rodnapamet_app@127.0.0.1:1/nothing');
  expect(await visit(`/arhiv/${photo}`)).toEqual({ status: 503, leads: undefined, kept: null });
});
