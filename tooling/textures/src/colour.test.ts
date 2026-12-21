import { describe, expect, it } from 'vitest';
import { colourAt, ranks, type Ramp } from './colour.ts';

const RAMP: Ramp = [
  [0, [0, 0, 0]],
  [0.5, [100, 50, 0]],
  [1, [200, 50, 10]],
];

describe('colourAt', () => {
  it.each([
    [-1, [0, 0, 0]],
    [0, [0, 0, 0]],
    [0.25, [50, 25, 0]],
    [0.5, [100, 50, 0]],
    [0.75, [150, 50, 5]],
    [2, [200, 50, 10]],
  ])('blends at %s', (share, colour) => {
    expect(colourAt(RAMP, share)).toEqual(colour);
  });
});

describe('ranks', () => {
  it('spreads values evenly from 0 to 1 and keeps their order', () => {
    expect([...ranks(Float32Array.of(7, -2, 100, 8, 7.5))]).toEqual([0.25, 0, 1, 0.75, 0.5]);
    expect([...ranks(Float32Array.of(3))]).toEqual([0]);
  });
});
