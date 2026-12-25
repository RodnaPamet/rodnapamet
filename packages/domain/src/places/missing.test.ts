import { describe, expect, it } from 'vitest';
import { IDS_ABROAD } from './abroad.ts';
import { FIRST_OF_MEMBERS, isOfMembers, wrongOfMissing } from './missing.ts';

const TRYAVNA = { latitude: 42.8667, longitude: 25.4917 };
const QUARTER = {
  name: 'Стояновци',
  status: 'existing',
  point: { latitude: 42.88, longitude: 25.5 },
} as const;

describe('The numbers of places that members add', () => {
  it('begin after those of the places abroad', () => {
    expect(FIRST_OF_MEMBERS).toBe(IDS_ABROAD.last + 1);
    expect(isOfMembers(FIRST_OF_MEMBERS)).toBe(true);
    expect(isOfMembers(IDS_ABROAD.last)).toBe(false);
  });
});

describe('What is wrong with a missing place', () => {
  it('is nothing if it can be so', () => {
    expect(wrongOfMissing(QUARTER, TRYAVNA)).toEqual([]);
    expect(wrongOfMissing(QUARTER, null)).toEqual([]);
  });

  it('is a name that is not written in Bulgarian', () => {
    for (const name of ['Stoyanovtsi', 'стояновци', 'Стояновци 2', ''])
      expect(wrongOfMissing({ ...QUARTER, name }, TRYAVNA), name).toEqual(['name']);
  });

  it('is an existing place that nobody can find', () => {
    expect(wrongOfMissing({ ...QUARTER, point: null }, TRYAVNA)).toEqual(['point']);
    for (const status of ['abandoned', 'flooded'] as const)
      expect(wrongOfMissing({ ...QUARTER, status, point: null }, TRYAVNA), status).toEqual([]);
  });

  it('is a point where no Bulgarians have lived', () => {
    const point = { latitude: 25.5, longitude: 42.88 };
    expect(wrongOfMissing({ ...QUARTER, point }, null)).toEqual(['point']);
  });

  it('is a point far from the place that is said to be the nearest', () => {
    // One degree of latitude is about 111 kilometres.
    const away = (kilometres: number) => ({
      ...QUARTER,
      point: { ...TRYAVNA, latitude: TRYAVNA.latitude + kilometres / 111.2 },
    });
    expect(wrongOfMissing(away(49), TRYAVNA)).toEqual([]);
    expect(wrongOfMissing(away(51), TRYAVNA)).toEqual(['point']);
    expect(wrongOfMissing({ ...away(51), status: 'abandoned' }, TRYAVNA)).toEqual(['point']);
    expect(wrongOfMissing({ ...away(51), name: 'x' }, TRYAVNA)).toEqual(['name', 'point']);
  });
});
