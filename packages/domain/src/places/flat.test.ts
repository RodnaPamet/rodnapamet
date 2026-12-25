import { expect, it } from 'vitest';
import { onFlatMap } from './flat.ts';

it('has the corner of the world in the north-west', () => {
  expect(onFlatMap({ latitude: 0, longitude: 0 })).toEqual([0.5, 0.5]);
  const [x, y] = onFlatMap({ latitude: 85.0511287798, longitude: -180 });
  expect(x).toBe(0);
  expect(y).toBeCloseTo(0, 9);
});

it('puts Sofia on the tile where every map has it', () => {
  const [x, y] = onFlatMap({ latitude: 42.6977, longitude: 23.3219 });
  expect([Math.floor(x * 2 ** 8), Math.floor(y * 2 ** 8)]).toEqual([144, 94]);
});
