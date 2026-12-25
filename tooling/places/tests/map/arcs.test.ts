import { describe, expect, it } from 'vitest';
import { arcsOf, joined, pairsOf, ringFrom, type Shape } from '../../src/map/arcs.ts';
import { square } from '../world.ts';

const ring = (...corners: (readonly [number, number])[]) => Float64Array.from(corners.flat());
const shape = (name: string, ...rings: Float64Array[]): Shape => ({ name, rings });
const squareOf = (west: number, south: number, size = 1) =>
  ring(...square([west, south], [west + size, south + size]));

/** The corners of a ring, from the smallest one on, so that two rings can be compared. */
const cornersOf = (points: Float64Array) => {
  const corners = pairsOf(points)
    .slice(1)
    .map((corner) => corner.join(' '));
  const first = corners.indexOf(corners.toSorted()[0] ?? '');
  return [...corners.slice(first), ...corners.slice(0, first)];
};

describe('the pieces of border', () => {
  it('are used by both neighbours, by one of them backwards', () => {
    const { arcs, outlines } = arcsOf([
      shape('west', squareOf(0, 0)),
      shape('east', squareOf(1, 0)),
    ]);
    const shared = arcs.findIndex(({ between }) => between.length === 2);
    expect(arcs).toHaveLength(3);
    expect(arcs[shared]?.between).toEqual(['west', 'east']);
    expect(outlines.map(({ name, rings }) => [name, rings.length])).toEqual([
      ['west', 1],
      ['east', 1],
    ]);
    const [west = [], east = []] = outlines.map(({ rings }) => rings.flat());
    expect(west).toContain(shared);
    expect(east).toContain(~shared);
  });

  it('make the same areas again', () => {
    const shapes = [
      shape('a', squareOf(0, 0)),
      shape('b', squareOf(1, 0)),
      shape('c', squareOf(0, 1), squareOf(5, 5)),
      shape('d', squareOf(1, 1)),
    ];
    const { arcs, outlines } = arcsOf(shapes);
    const lines = arcs.map(({ points }) => points);
    expect(arcs).toHaveLength(9);
    for (const [n, { rings }] of outlines.entries()) {
      const again = rings.map((numbers) => ringFrom(lines, numbers));
      expect(again.map(cornersOf)).toEqual(shapes[n]?.rings.map(cornersOf));
      for (const points of again) expect(points.subarray(0, 2)).toEqual(points.subarray(-2));
    }
  });

  it('are one for an area that lies within another, wherever its ring begins', () => {
    const [hole] = [squareOf(1, 1)];
    const turned = ring([2, 2], [2, 1], [1, 1], [1, 2], [2, 2]);
    const { arcs, outlines } = arcsOf([
      shape('around', squareOf(0, 0, 3), turned),
      shape('within', hole),
    ]);
    expect(arcs.map(({ between }) => between)).toEqual([['around'], ['around', 'within']]);
    expect(outlines[1]?.rings).toEqual([[~1]]);
  });

  it('are nothing for a number that is not there', () => {
    expect(ringFrom([], [3])).toHaveLength(0);
  });
});

describe('areas put together', () => {
  const four = arcsOf([
    shape('a1', squareOf(0, 0)),
    shape('a2', squareOf(1, 0)),
    shape('b1', squareOf(0, 1)),
    shape('b2', squareOf(1, 1)),
  ]);
  const linesOf = ({ arcs }: typeof four) => arcs.map(({ points }) => points);
  /** How large the area within a ring is. */
  const sizeOf = (points: Float64Array) =>
    Math.abs(
      pairsOf(points).reduce((sum, [x, y], n, all) => {
        const [nextX, nextY] = all[n + 1] ?? [x, y];
        return sum + x * nextY - nextX * y;
      }, 0) / 2,
    );

  it('keep only the border around each group', () => {
    const groups = joined(four, (name) => name.slice(0, 1));
    expect(groups.map(({ name, rings }) => [name, rings.length])).toEqual([
      ['a', 1],
      ['b', 1],
    ]);
    for (const { rings } of groups) {
      expect(rings.map((numbers) => sizeOf(ringFrom(linesOf(four), numbers)))).toEqual([2]);
    }
    const [all] = joined(four, () => 'all');
    expect(all?.rings.map((numbers) => sizeOf(ringFrom(linesOf(four), numbers)))).toEqual([4]);
  });

  it('keep a hole, and the parts that lie apart', () => {
    const areas = arcsOf([
      shape('a1', squareOf(0, 0, 3), squareOf(1, 1).toReversed().slice()),
      shape('b1', squareOf(1, 1)),
      shape('a2', squareOf(10, 10)),
    ]);
    const [a, b] = joined(areas, (name) => name.slice(0, 1));
    const sizes = a?.rings.map((numbers) => sizeOf(ringFrom(linesOf(areas), numbers)));
    expect(sizes?.toSorted()).toEqual([1, 1, 9]);
    expect(b?.rings).toHaveLength(1);
  });
});
