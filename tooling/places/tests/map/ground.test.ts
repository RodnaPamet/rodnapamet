import { onFlatMap } from '@rodnapamet/domain';
import { describe, expect, it } from 'vitest';
import { pairsOf } from '../../src/map/arcs.ts';
import { type Drawn, layersOf } from '../../src/map/ground.ts';
import { smallGround, smallNature } from './small.ts';

const FINE = 1e-7;

/** Whether one of the lines goes through this point. */
const goesThrough = (drawn: readonly Drawn[], latitude: number, longitude: number) => {
  const [x, y] = onFlatMap({ latitude, longitude });
  return drawn.some(({ lines }) =>
    lines.some((line) =>
      pairsOf(line).some(([atX, atY], n, all) => {
        const [nextX, nextY] = all[n + 1] ?? [atX, atY];
        const away =
          Math.hypot(x - atX, y - atY) +
          Math.hypot(x - nextX, y - nextY) -
          Math.hypot(atX - nextX, atY - nextY);
        return away < 1e-9;
      }),
    ),
  );
};

describe('what lies around Bulgaria', () => {
  it('is only what reaches into the frame', () => {
    const { countries, lakes, rivers } = smallNature();
    expect(countries.map(({ name, rings }) => [name, rings.length])).toEqual([
      ['BGR', 1],
      ['ROU', 2],
      ['SRB', 1],
    ]);
    expect(lakes.map(({ rings }) => rings.length)).toEqual([2, 1]);
    expect(rivers.map(({ rank, points }) => [rank, points.length / 2])).toEqual([
      [6, 3],
      [2, 2],
      [2, 2],
    ]);
  });
});

describe('the ground of the map', () => {
  const layers = () => layersOf(smallGround(), FINE);

  it('has every municipality with its region, and holes where others lie within', () => {
    expect(layers().area.map(({ tags, lines }) => [tags, lines.length])).toEqual([
      [{ region: 'BGS', municipality: 'BGS01' }, 1],
      [{ region: 'BGS', municipality: 'BGS02' }, 1],
      [{ region: 'VAR', municipality: 'VAR01' }, 2],
      [{ region: 'VAR', municipality: 'VAR01' }, 1],
      [{ region: 'VAR', municipality: 'VAR02' }, 1],
      [{ region: 'SOF', municipality: 'SOF46' }, 1],
    ]);
  });

  it('tells the borders of countries, regions and municipalities apart', () => {
    const { border } = layers();
    const [country = [], region = [], municipality = []] = [0, 1, 2].map((level) =>
      border.filter(({ tags }) => tags['level'] === level),
    );
    // Between Romania and Serbia; the coast of Bulgaria; its border with Romania.
    for (const [latitude, longitude] of [
      [44, 26],
      [41, 26.5],
      [43, 26.5],
    ] as const) {
      expect(goesThrough(country, latitude, longitude)).toBe(true);
    }
    // The coast of Romania is no border.
    expect(goesThrough(country, 44, 28)).toBe(false);
    expect(goesThrough(region, 42, 26.5)).toBe(true);
    expect(goesThrough(region, 42.6, 26.5)).toBe(true);
    expect(goesThrough(region, 41.5, 27)).toBe(false);
    expect(goesThrough(municipality, 41.5, 27)).toBe(true);
    expect(goesThrough(municipality, 42.5, 27)).toBe(true);
    expect(goesThrough(municipality, 42, 26.5)).toBe(false);
  });

  it('fills the gaps to the neighbours, but shows no other coast of Bulgaria', () => {
    const { land } = layers();
    expect(goesThrough(land, 43, 27)).toBe(true);
    expect(goesThrough(land, 41, 27)).toBe(false);
    expect(goesThrough(land, 42.75, 25.5)).toBe(true);
  });

  it('leaves out what is too small to be seen', () => {
    expect(layers().lake.map(({ lines }) => lines.length)).toEqual([2]);
    const coarse = layersOf(smallGround(), 0.0005);
    expect(coarse.lake.map(({ lines }) => lines.length)).toEqual([1]);
    expect(coarse.area.map(({ tags }) => tags['municipality'])).not.toContain('SOF46');
    expect(coarse.area.filter(({ tags }) => tags['municipality'] === 'VAR01')).toHaveLength(1);
  });

  it('has the rivers from the largest to the smallest', () => {
    expect(layers().river.map(({ tags, lines }) => [tags['rank'], lines.length])).toEqual([
      [2, 2],
      [6, 1],
    ]);
  });
});
