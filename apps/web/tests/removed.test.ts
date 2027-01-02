import * as api from '@rodnapamet/contracts';
import { EXAMPLES, plantExamples } from '@rodnapamet/db/testing/examples';
import { plantAreas } from '@rodnapamet/db/testing/planters';
import { beforeEach, expect, it } from 'vitest';
import { bring } from './connect.ts';
import { moderator, people, theDatabase } from './people.ts';

type Caller = Awaited<ReturnType<typeof people>>['ana'];

/** Where something of an item can be read, whoever asks. A new address joins them by itself. */
const PATHS = api.API.filter(({ method }) => method === 'GET')
  .map(({ path }) => path)
  .filter((path) => /\/archive\/(?:items|files)\/\{id\}/u.test(path));

/** The names of copies, of which each of these addresses knows some. */
const COPIES = ['original', 'sound', 'small', 'medium', 'large'];

/** Only whoever has brought the item reads what is here. */
const OF_THE_CONTRIBUTOR = [
  '/api/v1/archive/items/{id}/files/{file}/transcript',
  '/api/v1/archive/items/{id}/links',
];

let [ana, iva]: [Caller?, Caller?] = [];

beforeEach(async () => {
  const database = theDatabase();
  await plantAreas(database);
  await plantExamples(database.admin, '12');
  ({ ana } = await people());
  iva = await moderator(ana);
});

const team = () => {
  if (!ana || !iva) throw new Error('Nobody has joined.');
  return { ana, iva };
};

/** All that can be asked about an item: each of its files, the first page or part, every size. */
async function everythingOf(item: string) {
  const { rows } = await theDatabase().admin.query<{ id: string }>(
    'SELECT id FROM archive_file WHERE item_id = $1 ORDER BY position',
    [item],
  );
  const files = rows.map(({ id }) => id);
  return PATHS.flatMap((path) => {
    const ids = path.includes('/files/{id}') ? files : [item];
    const names = path.includes('{name}') ? COPIES : [''];
    return ids.flatMap((id) =>
      names.map((name) => ({
        path,
        address: path
          .replace('{id}', id)
          .replace('{file}', files[0] ?? '')
          .replace('{number}', '1')
          .replace('{name}', name),
      })),
    );
  });
}

const statusOf = async (address: string) => {
  const { ana: admin } = team();
  const headers = { cookie: admin.cookies() };
  const url = `https://example.test${address}${address.endsWith('/search') ? '?typed=билка' : ''}`;
  return (await bring(new Request(url, { headers }))).status;
};

/** Every address at which something of these items can be read now, and which of them still answer later. */
async function readable(items: readonly string[]) {
  const all = (await Promise.all(items.map(everythingOf))).flat();
  const before = await Promise.all(
    all.map(async (one) => ({ ...one, status: await statusOf(one.address) })),
  );
  const found = before.filter(({ status }) => status === 200 || status === 307);
  const reached = new Set(found.map(({ path }) => path));
  expect(PATHS.filter((path) => !reached.has(path))).toEqual(OF_THE_CONTRIBUTOR);
  return async () =>
    (await Promise.all(found.map(({ address }) => statusOf(address)))).filter((is) => is !== 404);
}

it('a removed item is at none of the addresses where it was, not even for our team', async () => {
  const items = Object.values(EXAMPLES);
  const still = await readable(items);
  const why = {
    ground: 'law',
    cause: 'report',
    explanation: 'Чуждо е, а няма разрешение.',
  } as const;
  const { ana: one, iva: another } = team();
  const reasons = (item: string) => one.ask(api.takeDownItem, { body: { item, ...why } });
  for (const item of items) await reasons(item);
  expect(await still()).toEqual([]);

  for (const id of items) {
    await another.ask(api.takeReview, { params: { id } });
    await another.ask(api.decideReview, { params: { id }, body: { decision: 'remove' } });
  }
  expect(await still()).toEqual([]);
});

it('neither is an item that is sealed for the police', async () => {
  const items = Object.values(EXAMPLES);
  const still = await readable(items);
  const { iva: one } = team();
  const explanation = 'На снимката някой бие дете.';
  for (const item of items) {
    await one.ask(api.sealItem, { body: { item, explanation, isSure: true } });
  }
  expect(await still()).toEqual([]);
});
