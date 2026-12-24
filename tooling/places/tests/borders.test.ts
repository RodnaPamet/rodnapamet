import { describe, expect, it } from 'vitest';
import { contains, ringsOf, toMetres } from '../src/borders.ts';
import { areaOf, square } from './world.ts';

describe('from degrees to metres', () => {
  // Worked out by another method: the series of Krüger, as Karney (2011) gives it.
  it.each([
    ['far in the west', 42.69751, 23.32415, 198905.122, 4733779.074],
    ['by the sea', 43.2167, 27.9167, 574455.794, 4785287.298],
    ['in the south', 41.3, 26.5, 458140.409, 4572181.327],
  ])('a point %s', (_, latitude, longitude, x, y) => {
    const [east, north] = toMetres({ latitude, longitude });
    expect(east).toBeCloseTo(x, 2);
    expect(north).toBeCloseTo(y, 2);
  });

  it('puts the middle of the zone where it belongs', () => {
    expect(toMetres({ latitude: 0, longitude: 27 })).toEqual([500_000, 0]);
  });
});

describe('an area', () => {
  const at = (longitude: number, latitude: number) => toMetres({ latitude, longitude });
  const outer = square([25, 42], [26, 43]);
  const hole = square([25.4, 42.4], [25.6, 42.6]);
  const island = square([27, 42], [27.1, 42.1]);
  const area = [[outer, hole], [island]];

  it('has its points inside, but not those of its hole', () => {
    const rings = ringsOf(areaOf(area));
    expect(rings).toHaveLength(3);
    expect(contains(rings, at(25.2, 42.5))).toBe(true);
    expect(contains(rings, at(25.8, 42.5))).toBe(true);
    expect(contains(rings, at(25.5, 42.5))).toBe(false);
    expect(contains(rings, at(27.05, 42.05))).toBe(true);
    expect(contains(rings, at(26.5, 42.05))).toBe(false);
    expect(contains(rings, at(25.5, 43.2))).toBe(false);
    expect(contains(rings, at(24.5, 42.5))).toBe(false);
  });

  it('holds nothing without rings', () => {
    expect(contains([], at(25, 42))).toBe(false);
  });

  it.each([0, 1, 2, 3, 4])('is read behind a box of the kind %i', (box) => {
    expect(ringsOf(areaOf(area, { box }))).toEqual(ringsOf(areaOf(area)));
  });

  it('is read in both orders of the bytes, wherever it lies in the memory', () => {
    const bytes = areaOf(area, { isLittle: false });
    const moved = new Uint8Array(bytes.length + 5);
    moved.set(bytes, 5);
    expect(ringsOf(moved.subarray(5))).toEqual(ringsOf(areaOf(area)));
  });

  it('must be one of polygons', () => {
    expect(() => ringsOf(areaOf(area, { kind: 5 }))).toThrow('An area of the kind 5 is not known');
  });
});
