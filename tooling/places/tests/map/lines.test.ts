import { describe, expect, it } from 'vitest';
import { toDegrees, toMetres } from '../../src/borders.ts';
import { simplify } from '../../src/map/simplify.ts';

describe('from metres back to degrees', () => {
  it.each([
    [42.69751, 23.32415],
    [43.2167, 27.9167],
    [41.3, 26.5],
    [44.21, 22.36],
  ])('%f, %f is the same point again', (latitude, longitude) => {
    const again = toDegrees(toMetres({ latitude, longitude }));
    // A ten millionth of a degree is about a centimetre.
    expect(Math.abs(again.latitude - latitude)).toBeLessThan(1e-7);
    expect(Math.abs(again.longitude - longitude)).toBeLessThan(1e-7);
  });
});

describe('a line with fewer points', () => {
  const line = (...points: number[]) => Float64Array.from(points);

  it('loses what lies on the way, and keeps what does not', () => {
    const points = line(0, 0, 1, 0.01, 2, 0, 3, 1, 4, 0);
    expect(simplify(points, 0.1)).toEqual(line(0, 0, 2, 0, 3, 1, 4, 0));
    expect(simplify(points, 0.001)).toEqual(points);
    expect(simplify(points, 5)).toEqual(line(0, 0, 4, 0));
  });

  it('keeps a point behind its end, which is near the line only if that went on for ever', () => {
    expect(simplify(line(0, 0, 5, 0, 1, 0), 0.5)).toEqual(line(0, 0, 5, 0, 1, 0));
    expect(simplify(line(0, 0, -5, 0, 1, 0), 0.5)).toEqual(line(0, 0, -5, 0, 1, 0));
  });

  it('keeps the shape of a ring, though it ends where it begins', () => {
    const ring = line(0, 0, 1, 0.01, 2, 0, 2, 2, 0, 2, 0, 0);
    expect(simplify(ring, 0.1)).toEqual(line(0, 0, 2, 0, 2, 2, 0, 2, 0, 0));
  });
});
