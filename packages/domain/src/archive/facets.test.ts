import { describe, expect, it } from 'vitest';
import { decadesAsked, facetsAsked, facetsOf, yearOfDecade, type ItemToFind } from './facets.ts';
import { periodOf } from './when.ts';

const PHOTO: ItemToFind = {
  kind: 'photo',
  form: null,
  when: { earliest: '1928-01-01', latest: '1931-12-31' },
  settlements: ['12', '11'],
  areas: ['GAB', 'GAB05', 'GAB'],
};

const decadesOf = (edtf: string) =>
  facetsOf({ ...PHOTO, when: periodOf({ edtf, calendar: null }) }).filter((one) =>
    one.startsWith('decade:'),
  );

describe('by what one can choose an item', () => {
  it('is its kind, its places with the areas around them, and each decade that it touches', () => {
    expect(facetsOf(PHOTO)).toEqual([
      'kind:photo',
      'place:12',
      'place:11',
      'area:GAB',
      'area:GAB05',
      'decade:1920',
      'decade:1930',
    ]);
  });

  it('is also what kind of interview it is, and no time if nobody knows it', () => {
    const talk = { kind: 'audio', form: 'talk', when: {}, settlements: [], areas: [] } as const;
    expect(facetsOf(talk)).toEqual(['kind:audio', 'form:talk']);
    expect(facetsOf({ ...PHOTO, when: { latest: '1912-12-31' } })).not.toContain('decade:1910');
    expect(facetsOf({ ...PHOTO, when: { earliest: '1912-01-01' } })).not.toContain('decade:1910');
  });

  it('has all decades of a century, but none if it says still less', () => {
    expect(decadesOf('1935')).toEqual(['decade:1930']);
    expect(decadesOf('18XX')).toHaveLength(10);
    expect(decadesOf('1800/1909')).toHaveLength(11);
    expect(decadesOf('1800/1910')).toEqual([]);
  });
});

describe('what somebody chooses', () => {
  it('is written as it stands at the items', () => {
    const asked = facetsAsked({ kind: 'photo', place: '12', area: 'GAB' });
    expect(asked).toEqual(['kind:photo', 'place:12', 'area:GAB']);
    expect(facetsOf(PHOTO)).toEqual(expect.arrayContaining([...asked]));
    expect(facetsAsked({ kind: 'audio', form: 'story' })).toEqual(['kind:audio', 'form:story']);
    expect(facetsAsked({})).toEqual([]);
  });

  it('is a time of one decade or more, within the years that an archive can know', () => {
    expect(decadesAsked(1935, 1935)).toEqual(['decade:1930']);
    expect(decadesAsked(1939, 1950)).toEqual(['decade:1930', 'decade:1940', 'decade:1950']);
    expect(decadesAsked(1, 1512)).toEqual(['decade:1500', 'decade:1510']);
    expect(decadesAsked(2085, 9999)).toEqual(['decade:2080', 'decade:2090']);
    expect(decadesAsked(1950, 1939)).toEqual(['decade:1930', 'decade:1940', 'decade:1950']);
    expect(decadesAsked(1, 1200)).toEqual([]);
  });

  it('can be read again as a year', () => {
    expect(decadesAsked(1939, 1940).map(yearOfDecade)).toEqual([1930, 1940]);
  });
});
