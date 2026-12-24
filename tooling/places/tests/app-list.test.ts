import type { Catalogue, Settlement } from '@rodnapamet/domain';
import { expect, it } from 'vitest';
import { matchAppList, reportOf, type AppPlace } from '../src/app-list.ts';

const ours = (id: number, name: string, change: Partial<Settlement> = {}): Settlement => ({
  id,
  name,
  nameLatin: 'Bov',
  kind: 'village',
  municipality: 'SFO43',
  latitude: 43,
  longitude: 23.4,
  status: 'existing',
  ...change,
});
const theirs = (Name: string, change: Partial<AppPlace> = {}): AppPlace => ({
  Kod: '1',
  Name,
  Type: 'с.',
  Oblast: 'SFO',
  Obstina: 'SFO43',
  ...change,
});

it('compares the list of the old app by name, kind and municipality, never by its code', () => {
  const catalogue: Catalogue = {
    validOn: '2025-12-31',
    regions: [],
    municipalities: [],
    settlements: [
      ours(1, 'Бов'),
      ours(2, 'Бов (Гара Бов)'),
      ours(3, 'Елена', { kind: 'town' }),
      ours(4, 'Елена'),
      ours(5, 'Градина'),
      ours(6, 'Лакатник'),
    ],
  };
  const town = theirs('Елена', { Type: 'гр.' });
  const list = [
    theirs('Бов'),
    theirs('Бов'),
    town,
    theirs('Елена', { Obstina: 'VTR13' }),
    theirs('Лакатник'),
    theirs('Лакатник'),
  ];
  const matches = matchAppList(list, catalogue);
  expect([...matches.matched].map(([entry, { id }]) => [entry, id])).toEqual([[town, 3]]);
  expect(reportOf(matches)).toBe(
    [
      'Clear: 1',
      'More than one of the same name, kind and municipality: 4',
      '  с. Бов, SFO43',
      '  с. Бов, SFO43',
      '  с. Лакатник, SFO43',
      '  с. Лакатник, SFO43',
      'Only in the app: 1',
      '  с. Елена, VTR13',
      'Only in our catalogue: 2',
      '  4 Елена, SFO43',
      '  5 Градина, SFO43',
    ].join('\n'),
  );
});
