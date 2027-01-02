import { expect, it } from 'vitest';
import { totalsOfArchive } from '../../src/archive/totals.ts';
import { indexItem } from '../../src/search.ts';
import { plantNames } from '@rodnapamet/db/testing/planters';
import { archive } from './tools.ts';

const AREAS = [
  { id: 'GAB', slug: 'gabrovo' },
  { id: 'GAB35', slug: 'tryavna' },
  { id: 'BGS', slug: 'burgas' },
];

it('counts what is public, and leaves out what has nothing', async () => {
  const { database, clock, published } = await archive();
  await plantNames(database);
  const totals = () => totalsOfArchive(AREAS, { database });
  expect(await totals()).toEqual({ areas: [], decades: [], kinds: [], forms: [] });

  const ids: string[] = [];
  for (const edtf of ['1911', '1938~'])
    ids.push(await published({ dated: edtf, date: { edtf, calendar: null }, rights: 'own_work' }));
  await database.admin.query(
    `UPDATE archive_file SET state = 'ready', checked_at = now(), width = 900, height = 600`,
  );
  for (const id of ids) await indexItem(id, { database, clock });
  const [one, two] = [
    { count: 1, isMore: false },
    { count: 2, isMore: false },
  ];
  expect(await totals()).toEqual({
    areas: [
      { id: 'GAB', slug: 'gabrovo', ...two },
      { id: 'GAB35', slug: 'tryavna', ...two },
    ],
    decades: [
      { from: 1910, ...one },
      // About 1938 can be from two decades, and whoever looks for either of them finds it.
      { from: 1930, ...one },
      { from: 1940, ...one },
    ],
    kinds: [{ kind: 'photo', ...two }],
    forms: [],
  });

  await database.admin.query(`UPDATE archive_item SET state = 'hidden' WHERE id = $1`, [ids[1]]);
  expect(await totals()).toMatchObject({ decades: [{ from: 1910 }], kinds: [one] });
});
