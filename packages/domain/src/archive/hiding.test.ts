import * as fc from 'fast-check';
import { expect, test } from 'vitest';
import {
  discIn,
  HIDDEN_RADIUS,
  showsPeopleOfToday,
  numbersOf,
  placesFrom,
  type HiddenPlace,
} from './hiding.ts';
import { ITEM_KINDS } from './item.ts';

const thousandth = fc.integer({ min: 0, max: 1000 });
const place = fc.record({ x: thousandth, y: thousandth, radius: fc.integer(HIDDEN_RADIUS) });

test('the numbers of the same places are the same, in whatever order they were marked', () => {
  const [one, other] = [
    { x: 500, y: 250, radius: 40 },
    { x: 90, y: 100, radius: 30 },
  ];
  expect(numbersOf([one, other, one])).toEqual([500, 250, 40, 90, 100, 30]);
  expect(numbersOf([other, one])).toEqual([500, 250, 40, 90, 100, 30]);
  expect(numbersOf([])).toEqual([]);
});

test('something has to be hidden only on photographs of somebody who lives', () => {
  for (const showsLiving of [true, false, null])
    expect(
      ITEM_KINDS.filter((kind) => showsPeopleOfToday({ kind, showsLiving })),
      String(showsLiving),
    ).toEqual(showsLiving ? ['photo', 'album'] : []);
});

test('nothing gets lost between places and numbers', async () => {
  await fc.assert(
    fc.property(fc.uniqueArray(place, { selector: (one) => JSON.stringify(one) }), (places) => {
      const again = placesFrom(numbersOf(places));
      expect(again).toHaveLength(places.length);
      expect(again).toEqual(expect.arrayContaining(places));
      expect(numbersOf(again)).toEqual(numbersOf(places));
    }),
  );
});

test('a disc is a little larger than the place, in points of the picture', () => {
  expect(discIn({ width: 1200, height: 800 }, { x: 500, y: 250, radius: 50 })).toEqual({
    centre: { x: 600, y: 200 },
    radius: 61,
    box: { left: 539, top: 139, width: 122, height: 122 },
  });
});

test('of a disc at the edge only the part inside the picture is in the box', () => {
  const picture = { width: 1200, height: 800 };
  expect(discIn(picture, { x: 0, y: 1000, radius: 50 }).box).toEqual({
    ...{ left: 0, top: 739, width: 61, height: 61 },
  });
  expect(discIn(picture, { x: 1000, y: 0, radius: 500 }).box).toEqual({
    ...{ left: 599, top: 0, width: 601, height: 601 },
  });
});

test('every point of a hidden place is in the box, and every box is in the picture', async () => {
  const side = fc.integer({ min: 1, max: 3000 });
  const isInside = (picture: { width: number; height: number }, hidden: HiddenPlace) => {
    const { centre, radius, box } = discIn(picture, hidden);
    const wanted = (hidden.radius / 1000) * Math.max(picture.width, picture.height);
    expect(radius).toBeGreaterThan(wanted);
    for (const [middle, first, long, all] of [
      [centre.x, box.left, box.width, picture.width],
      [centre.y, box.top, box.height, picture.height],
    ] as const) {
      expect(Number.isInteger(first) && Number.isInteger(long)).toBe(true);
      expect(first).toBeGreaterThanOrEqual(0);
      expect(long).toBeGreaterThanOrEqual(1);
      expect(first + long).toBeLessThanOrEqual(all);
      expect(first).toBeLessThanOrEqual(Math.max(0, middle - wanted));
      expect(first + long).toBeGreaterThanOrEqual(Math.min(all, middle + wanted));
    }
  };
  await fc.assert(
    fc.property(side, side, place, (width, height, hidden) => {
      isInside({ width, height }, hidden);
    }),
  );
});
