import { expect, it } from 'vitest';
import { namesThroughTime } from './through-time.ts';

const OHRID = { name: 'Охрид', language: 'bg', kind: 'present' } as const;

it('goes from the old names to those of today, first in Bulgarian', () => {
  const names = namesThroughTime([
    { name: 'Ohri', language: 'tr', kind: 'foreign' },
    { name: 'Ὀχρίς', language: 'el', kind: 'former' },
    { name: 'Охрида', language: 'mk', kind: 'local' },
    { name: 'Ohër', language: 'sq', kind: 'present' },
    OHRID,
    { name: 'Охридат', language: 'bg', kind: 'local' },
    { name: 'Лихнида', language: 'bg', kind: 'former', since: null, until: 1880 },
  ]);
  expect(names.map(({ names: [name] }) => name)).toEqual([
    'Лихнида',
    'Охридат',
    'Охрид',
    'Ohër',
    'Охрида',
    'Ὀχρίς',
    'Ohri',
  ]);
  expect(names[0]).toEqual({
    kind: 'former',
    language: 'bg',
    since: undefined,
    until: 1880,
    names: ['Лихнида'],
  });
});

it('keeps those together of which we know the same', () => {
  const former = { language: 'bg', kind: 'former' } as const;
  const names = namesThroughTime([
    { ...former, name: 'Ахилу' },
    { ...former, name: 'Анхиало', since: 1885, until: 1934 },
    { ...former, name: 'Анхело' },
    { ...former, name: 'Акили', since: 1885 },
    { ...former, name: 'Ахело', until: 1934 },
    { ...former, name: 'Ахилле', language: 'uk' },
  ]);
  expect(names.map((each) => each.names)).toEqual([
    ['Ахилу', 'Анхело'],
    ['Анхиало'],
    ['Акили'],
    ['Ахело'],
    ['Ахилле'],
  ]);
  expect(names[1]).toMatchObject({ since: 1885, until: 1934 });
});

it('does not repeat our name for those who write it the same way', () => {
  const names = namesThroughTime([
    OHRID,
    { name: 'Охрид', language: 'mk', kind: 'present' },
    { name: 'Охрид', language: 'uk', kind: 'foreign' },
    // It was given back to the place, which is worth telling.
    { name: 'Охрид', language: 'bg', kind: 'former', until: 1912 },
    { name: 'Охрид', language: 'sr', kind: 'former', until: 1941 },
    // This one is only an old name of ours.
    { name: 'Лихнида', language: 'bg', kind: 'former' },
    { name: 'Лихнида', language: 'sr', kind: 'present' },
  ]);
  expect(names.map(({ kind, language }) => `${kind} ${language}`)).toEqual([
    'former bg',
    'former bg',
    'present bg',
    'present sr',
    'former sr',
  ]);
});

it('leaves out what only helps the search', () => {
  const names = namesThroughTime([OHRID, { name: 'Охридъ', language: 'bg', kind: 'spelling' }]);
  expect(names.flatMap((each) => each.names)).toEqual(['Охрид']);
});
