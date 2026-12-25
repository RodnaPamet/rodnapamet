import type { OpenedPlacePage } from '@rodnapamet/contracts';
import { describe, expect, test } from 'vitest';
import { fieldMeant, fieldsOf, readWish, type Row } from './wish.ts';
import type { Name } from './words.ts';

const FORMER: Name = {
  name: 'Тревненци',
  kind: 'former',
  language: 'bg',
  since: null,
  until: 1934,
};
const TURKISH: Name = {
  name: 'Tirevne',
  kind: 'foreign',
  language: 'tr',
  since: null,
  until: null,
};

const page = (changed: Partial<OpenedPlacePage> = {}): OpenedPlacePage => ({
  place: { id: '11', name: 'Трявна', kind: 'town', municipality: 'Трявна' },
  language: null,
  version: 3,
  facts: {
    ours: null,
    point: { latitude: 42.866_712, longitude: 25.483_345 },
    names: [
      { ...FORMER, source: 'geonames' },
      { ...TURKISH, source: 'wikidata' },
    ],
    history: null,
  },
  canDecide: false,
  ...changed,
});

const kept = (...names: readonly Name[]): Row[] =>
  names.map((was, key) => ({ key, was, state: 'kept' }));

const UNCHANGED = { 'facts.point': '42.8667, 25.4833', source: 'Разказа ми баба ми.' };

const read = (entries: Record<string, string>, rows: Row[], of = page()) => {
  const data = new FormData();
  for (const [name, value] of Object.entries({ ...UNCHANGED, ...entries })) data.set(name, value);
  return readWish(data, { page: of, rows, year: 2026 });
};

describe('what the form of a correction sends', () => {
  test('a village that members added has a name that members can correct', () => {
    const lost = page({ facts: { ...page().facts, ours: 'Долна махла', names: [] } });
    expect(read({ 'facts.ours': 'Долна махала' }, [], lost)).toMatchObject({
      facts: { ours: 'Долна махала' },
    });
  });

  test('a point and names that nobody touched stay exactly as they were', () => {
    expect(read({}, kept(FORMER, TURKISH))).toEqual({
      version: 3,
      facts: { ours: null, point: page().facts.point, names: [FORMER, TURKISH], history: null },
      source: 'Разказа ми баба ми.',
    });
  });

  test('a changed name, a new one, and none of those that go', () => {
    const rows: Row[] = [
      { key: 0, was: FORMER, state: 'open' },
      { key: 1, was: TURKISH, state: 'removed' },
      { key: 2, was: undefined, state: 'open' },
    ];
    const wish = read(
      {
        'name-0': ' Тревна ',
        'what-0': 'former bg',
        'since-0': '1880',
        'until-0': '1934',
        'name-2': 'Τρέβνα',
        'what-2': 'foreign el',
      },
      rows,
    );
    expect(wish).toMatchObject({
      facts: {
        names: [
          { name: 'Тревна', kind: 'former', language: 'bg', since: 1880, until: 1934 },
          { name: 'Τρέβνα', kind: 'foreign', language: 'el', since: null, until: null },
        ],
      },
    });
  });

  test('a history with its source, another point, or none', () => {
    const text = 'Градът на майсторите резбари и на часовника.';
    expect(
      read(
        {
          'facts.history.text': text,
          'facts.history.source': 'Летопис',
          'facts.point': '42,87 25,49',
        },
        [],
      ),
    ).toMatchObject({
      facts: {
        point: { latitude: 42.87, longitude: 25.49 },
        names: [],
        history: { text, source: 'Летопис' },
      },
    });
    expect(read({ 'facts.point': '' }, [])).toMatchObject({ facts: { point: null } });
  });

  test('the Bulgarian name of a place abroad', () => {
    const abroad = page({
      language: 'mk',
      facts: { ours: 'Охрид', point: null, names: [], history: null },
    });
    const rows: Row[] = [{ key: 0, was: undefined, state: 'open' }];
    const names = { 'name-0': 'Лихнида', 'what-0': 'former bg', 'facts.point': '' };
    expect(read({ ...names, 'facts.ours': 'Охрида' }, rows, abroad)).toMatchObject({
      facts: { ours: 'Охрида', point: null, names: [{ name: 'Лихнида' }] },
    });
    // The other names must differ from the new name, not from the one before.
    expect(read({ ...names, 'facts.ours': 'Лихнида' }, rows, abroad)).toEqual(['name-0']);
  });
});

describe('what cannot be so', () => {
  const NEW: Row[] = [{ key: 7, was: undefined, state: 'open' }];
  const NAME = { 'name-7': 'Тревна', 'what-7': 'former bg' };

  test.each([
    ['a name in other letters', { 'name-7': 'Trevna' }, 'name-7'],
    ['the name of today', { 'name-7': 'Трявна' }, 'name-7'],
    ['a year before the oldest one', { 'since-7': '1877' }, 'since-7'],
    ['a year that has not come', { 'since-7': '2027' }, 'since-7'],
    ['a year that is no number', { 'since-7': 'след войната' }, 'since-7'],
    ['an end before the beginning', { 'since-7': '1900', 'until-7': '1899' }, 'until-7'],
    ['an end that is no year', { 'until-7': '34' }, 'until-7'],
    ['a history of a few words', { 'facts.history.text': 'Стар град.' }, 'facts.history.text'],
    ['a point in words', { 'facts.point': 'до реката' }, 'facts.point'],
    ['no source', { source: ' ' }, 'source'],
  ])('%s', (_, entries, field) => {
    const wrong = read({ 'facts.history.source': '', ...NAME, ...entries }, NEW);
    expect(wrong).toContain(field);
  });

  test('a history without its source', () => {
    expect(read({ 'facts.history.text': 'Градът на майсторите резбари.' }, [])).toEqual([
      'facts.history.source',
    ]);
  });

  test('a name that is there already', () => {
    const rows: Row[] = [...kept(FORMER), { key: 7, was: undefined, state: 'open' }];
    expect(read({ ...NAME, 'name-7': 'Тревненци' }, rows)).toEqual(['name-7']);
    // The same letters in another language are another name.
    const abroad = page({ language: 'mk', facts: { ...page().facts, ours: 'Охрид' } });
    const macedonian = { 'facts.ours': 'Охрид', 'name-7': 'Тревненци', 'what-7': 'local mk' };
    expect(read(macedonian, rows, abroad)).not.toBeInstanceOf(Array);
  });
});

describe('the field that the server means', () => {
  const rows: Row[] = [
    { key: 0, was: FORMER, state: 'removed' },
    { key: 1, was: TURKISH, state: 'open' },
    { key: 4, was: undefined, state: 'open' },
  ];

  test('it counts the names that it was sent', () => {
    expect(fieldMeant('facts.names.0.name', rows)).toBe('name-1');
    expect(fieldMeant('facts.names.1.until', rows)).toBe('until-4');
    expect(fieldMeant('facts.names.1.language', rows)).toBe('what-4');
  });

  test('everything else has the same name here', () => {
    expect(fieldMeant('facts.names.2.name', rows)).toBe('facts.names.2.name');
    expect(fieldMeant('facts.names', rows)).toBe('facts.names');
    expect(fieldMeant('source', rows)).toBe('source');
    expect(fieldMeant('facts.history', rows)).toBe('facts.history.text');
  });

  test('all fields come in the order in which they stand', () => {
    expect(fieldsOf(rows.slice(2))).toEqual([
      'facts.ours',
      'name-4',
      'what-4',
      'since-4',
      'until-4',
      'facts.names',
      'facts.history.text',
      'facts.history.source',
      'facts.point',
      'facts',
      'source',
    ]);
  });
});
