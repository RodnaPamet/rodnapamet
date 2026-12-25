import { expect, it } from 'vitest';
import { listPlacePoints, searchPlaces } from './places.ts';

it('asks for the names in one of our languages', () => {
  expect(listPlacePoints.query.parse({ language: 'en' })).toEqual({ language: 'en' });
  expect(listPlacePoints.query.safeParse({ language: 'de' }).success).toBe(false);
  expect(listPlacePoints.query.safeParse({}).success).toBe(false);
});

it('tells of a place no more than the map shows', () => {
  const place = {
    id: '11',
    name: 'Трявна',
    kind: 'town' as const,
    status: 'existing' as const,
    latitude: 42.87,
    longitude: 25.49,
  };
  const municipality = {
    id: 'GAB35',
    name: 'Трявна',
    slug: 'tryavna',
    country: 'BG' as const,
    whole: { kind: 'region' as const, slug: 'gabrovo' },
  };
  expect(
    listPlacePoints.response.parse({
      municipalities: [{ ...municipality, places: [{ ...place, ekatte: '73403' }] }],
    }),
  ).toEqual({ municipalities: [{ ...municipality, places: [place] }] });
});

it('searches for what is not empty, not endless and not the number of a person', () => {
  const isSearched = (typed: string) => searchPlaces.query.safeParse({ typed }).success;
  expect(searchPlaces.query.parse({ typed: ' с. Белица ' })).toEqual({ typed: 'с. Белица' });
  expect(isSearched('  ')).toBe(false);
  expect(isSearched('а'.repeat(101))).toBe(false);
  expect(isSearched('7523169263')).toBe(false);
});
