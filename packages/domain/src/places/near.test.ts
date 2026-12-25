import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { kilometresBetween, nearest } from './near.ts';

const SOFIA = { latitude: 42.6977, longitude: 23.3219 };
const VARNA = { latitude: 43.2141, longitude: 27.9147 };
const PLOVDIV = { latitude: 42.1354, longitude: 24.7453 };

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
    const twin = { ...SOFIA };
    expect(nearest([SOFIA, twin, VARNA], SOFIA, 1)).toEqual([{ place: twin, kilometres: 0 }]);
  });
});
