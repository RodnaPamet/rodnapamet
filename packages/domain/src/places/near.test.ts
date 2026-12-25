import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { kilometresBetween, nearest } from './near.ts';

const SOFIA = { id: '1', latitude: 42.6977, longitude: 23.3219 };
const VARNA = { id: '2', latitude: 43.2141, longitude: 27.9147 };
const PLOVDIV = { id: '3', latitude: 42.1354, longitude: 24.7453 };

const point = fc.record({
  latitude: fc.double({ min: -90, max: 90, noNaN: true }),
  longitude: fc.double({ min: -180, max: 180, noNaN: true }),
});

describe('the way between two places', () => {
  it('is as long as on a map', () => {
    expect(kilometresBetween(SOFIA, VARNA)).toBeCloseTo(378.1, 0);
    expect(kilometresBetween(SOFIA, PLOVDIV)).toBeCloseTo(132.5, 0);
    // A quarter of the way around the earth.
    const [pole, equator] = [
      { latitude: 90, longitude: 0 },
      { latitude: 0, longitude: 77 },
    ];
    expect(kilometresBetween(pole, equator)).toBeCloseTo(10_007.5, 0);
  });

  it('is the same in both directions, and nothing to the place itself', async () => {
    await fc.assert(
      fc.property(point, point, (one, other) => {
        expect(kilometresBetween(one, other)).toBeCloseTo(kilometresBetween(other, one), 6);
        expect(kilometresBetween(one, one)).toBe(0);
      }),
    );
  });
});

describe('the nearest places', () => {
  it('come first, without the place itself', () => {
    const found = nearest([VARNA, SOFIA, PLOVDIV], SOFIA, 5);
    expect(found.map(({ place }) => place)).toEqual([PLOVDIV, VARNA]);
    expect(found[0]?.kilometres).toBeCloseTo(132.5, 0);
  });

  it('are no more than asked for', () => {
    expect(nearest([VARNA, SOFIA, PLOVDIV], SOFIA, 1)).toHaveLength(1);
  });

  it('may be another place at the same point', () => {
    const twin = { ...SOFIA, id: '4' };
    expect(nearest([SOFIA, twin, VARNA], SOFIA, 1)).toEqual([{ place: twin, kilometres: 0 }]);
  });

  it('do not hold the place itself when the list was read again since', () => {
    expect(nearest([{ ...SOFIA }, PLOVDIV], SOFIA, 1)).toMatchObject([{ place: PLOVDIV }]);
  });

  it('are told apart when one lies a few steps nearer', () => {
    const farther = { id: '4', latitude: 43, longitude: 25 };
    const nearer = { id: '5', latitude: 42.999_995, longitude: 25 };
    const from = { id: '6', latitude: 42, longitude: 25 };
    expect(nearest([farther, nearer], from, 1).map(({ place }) => place.id)).toEqual(['5']);
  });

  it('are none when none is asked for', () => {
    expect(nearest([VARNA, PLOVDIV], SOFIA, 0)).toEqual([]);
  });

  it('are the same as those at the head of the whole list, in any order of the places', async () => {
    // Close together and on a coarse grid, so that many are equally far away.
    const degree = fc.integer({ min: 0, max: 12 }).map((step) => 40 + step / 4);
    const places = fc
      .array(fc.record({ latitude: degree, longitude: degree }), { maxLength: 40 })
      .map((points) => points.map((point, index) => ({ ...point, id: `${index + 10}` })));
    await fc.assert(
      fc.property(places, fc.integer({ min: 0, max: 8 }), (all, count) => {
        const sorted = all
          .map((place) => ({ place, kilometres: kilometresBetween(place, PLOVDIV) }))
          .toSorted((one, other) => one.kilometres - other.kilometres);
        expect(nearest([PLOVDIV, ...all], PLOVDIV, count)).toEqual(sorted.slice(0, count));
      }),
    );
  });
});
