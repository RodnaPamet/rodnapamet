import * as fc from 'fast-check';
import { expect, it } from 'vitest';
import { copiesOf } from './copies.ts';

it('makes three copies of a large picture, each as wide and high as the picture is', () => {
  expect(copiesOf({ width: 4000, height: 3000 })).toEqual([
    { name: 'small', width: 480, height: 360 },
    { name: 'medium', width: 1200, height: 900 },
    { name: 'large', width: 2600, height: 1950 },
  ]);
  expect(copiesOf({ width: 3000, height: 4000 })[0]).toEqual({
    ...{ name: 'small', width: 360, height: 480 },
  });
});

it.each([
  [100, ['small']],
  [480, ['small']],
  [481, ['small', 'medium']],
  [1200, ['small', 'medium']],
  [1201, ['small', 'medium', 'large']],
])('of a picture of %i points it makes %j', (longer, names) => {
  const copies = copiesOf({ width: longer, height: 10 });
  expect(copies.map(({ name }) => name)).toEqual(names);
  expect(copies.at(-1)?.width).toBe(longer);
});

it('makes none that is larger than the picture, or that has no points at all', async () => {
  const side = fc.integer({ min: 1, max: 60_000 });
  await fc.assert(
    fc.property(side, side, (width, height) => {
      for (const copy of copiesOf({ width, height })) {
        expect(copy.width).toBeGreaterThanOrEqual(1);
        expect(copy.height).toBeGreaterThanOrEqual(1);
        expect(copy.width).toBeLessThanOrEqual(width);
        expect(copy.height).toBeLessThanOrEqual(height);
      }
    }),
  );
});
