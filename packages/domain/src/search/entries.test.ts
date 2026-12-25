import { expect, it } from 'vitest';
import { obscurityOf, searchEntries, type Known } from './entries.ts';

it('keeps a Bulgarian name whole and from each of its words on', () => {
  const parts = (name: string) =>
    searchEntries(name, 'bg').map(({ sound, before }) => [before, sound].join('|'));
  expect(parts('Елена')).toEqual(['|elena']);
  expect(parts('Велико Търново')).toEqual(['|velikotarnovo', 'veliko|tarnovo']);
  expect(parts('Долна Баня-гара')).toEqual([
    ...['|dolnabaniagara', 'dolna|baniagara', 'dolnabania|gara'],
  ]);
  // Two letters at the end would fit too much, but a whole name may be as short.
  expect(parts('Горни Ер')).toEqual(['|gornier']);
  expect(parts('Ер')).toEqual(['|er']);
});

it('keeps a foreign name only whole', () => {
  expect(searchEntries('Büyük Boğaziçi', 'tr')).toHaveLength(1);
  expect(searchEntries('Ohri', 'tr')).toEqual([
    { sound: 'ohri', before: '', bones: 'ahr', nearly: ['ohri', 'hri', 'ori', 'ohi', 'ohr'] },
  ]);
});

const known = (about: Partial<Known>): Known => ({
  name: 'Елена',
  kind: 'village',
  status: 'existing',
  municipality: 'Котел',
  region: 'Сливен',
  isAbroad: false,
  ...about,
});

it.each<[string, Partial<Known>, number]>([
  ['the centre of a region', { kind: 'town', name: 'Сливен', municipality: 'Сливен' }, 0],
  ['the capital', { kind: 'town', name: 'София', region: 'София (столица)' }, 0],
  ['the centre of a municipality', { kind: 'town', name: 'Котел' }, 10],
  ['a village that is one', { name: 'Котел' }, 10],
  ['another town', { kind: 'town' }, 20],
  ['a village', {}, 30],
  ['a village that is called like its region', { name: 'Сливен' }, 30],
  ['a village of which nothing else is known', { municipality: undefined, region: undefined }, 30],
  ['a village that is gone', { status: 'abandoned' }, 40],
  ['the centre of a municipality abroad', { kind: 'town', name: 'Котел', isAbroad: true }, 25],
  ['another town abroad', { kind: 'town', isAbroad: true }, 30],
  ['a village abroad', { name: 'Котел', isAbroad: true }, 40],
])('puts %s in its place', (_what, about, obscurity) => {
  expect(obscurityOf(known(about))).toBe(obscurity);
});
