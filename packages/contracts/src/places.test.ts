import { expect, it } from 'vitest';
import { listPlacePoints } from './places.ts';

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
