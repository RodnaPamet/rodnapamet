import { expect, it } from 'vitest';
import { searchArchive } from './search.ts';

const wish = (query: object) => searchArchive.query.safeParse(query);

it('needs no wish, and then begins with the newest', () => {
  expect(wish({}).data).toEqual({ typed: '', family: '', page: 1 });
});

it('reads the years and the page out of an address', () => {
  expect(wish({ typed: ' мелница ', from: '1900', to: '1944', page: '2' }).data).toEqual({
    ...{ typed: 'мелница', family: '', from: 1900, to: 1944, page: 2 },
  });
});

it('refuses what nobody can mean', () => {
  const wrong = [
    { from: '0' },
    { to: '1944.5' },
    { page: '0' },
    { page: '51' },
    { kind: 'video' },
    { form: 'song' },
    { place: 'Трявна' },
    { area: '../GAB' },
    { typed: 'а'.repeat(101) },
    { family: '7523169263' },
  ];
  for (const one of wrong) expect(wish(one).success, JSON.stringify(one)).toBe(false);
});
