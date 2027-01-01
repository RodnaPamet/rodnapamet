import * as fc from 'fast-check';
import { expect, test } from 'vitest';
import {
  momentsFrom,
  MOST_MUTED,
  numbersOfMoments,
  waveWithout,
  wrongOfMuted,
  type MutedMoment,
} from './muting.ts';

const moment = fc
  .tuple(fc.integer({ min: 0, max: 500 }), fc.integer({ min: 1, max: 30 }))
  .map(([from, length]) => ({ from, to: from + length }));

const isSilent = (moments: readonly MutedMoment[], second: number): boolean =>
  moments.some(({ from, to }) => from <= second && second < to);

test('moments are written in the order of the recording, whichever was marked first', () => {
  expect(
    numbersOfMoments([
      { from: 90, to: 95 },
      { from: 10, to: 12 },
    ]),
  ).toEqual([10, 12, 90, 95]);
  expect(numbersOfMoments([])).toEqual([]);
});

test('moments that touch or lie in each other are one', () => {
  const [start, touching, inside, later] = [
    { from: 10, to: 20 },
    { from: 20, to: 25 },
    { from: 12, to: 14 },
    { from: 26, to: 30 },
  ];
  expect(numbersOfMoments([later, inside, touching, start])).toEqual([10, 25, 26, 30]);
});

test('the same is silent after moments have been written down and read again', async () => {
  await fc.assert(
    fc.property(fc.array(moment, { maxLength: 20 }), (moments) => {
      const numbers = numbersOfMoments(moments);
      const again = momentsFrom(numbers);
      for (let second = 0; second < 540; second += 1)
        expect(isSilent(again, second)).toBe(isSilent(moments, second));
      expect(numbersOfMoments(again)).toEqual(numbers);
      expect(numbers.every((number, at) => at === 0 || number > (numbers[at - 1] ?? 0))).toBe(true);
    }),
  );
});

test('only recordings of the interview can be muted that we have looked at, and each of them once', () => {
  const moments = [{ from: 1, to: 2 }];
  const files = new Map([
    ['one', 60],
    ['waiting', null],
  ]);
  const wrongOf = (...names: readonly string[]) =>
    wrongOfMuted(
      names.map((file) => ({ file, moments })),
      files,
    );
  expect(wrongOf('one')).toEqual([]);
  expect(wrongOf('one', 'one')).toEqual(['muted.1.file']);
  expect(wrongOf('waiting', 'other', 'one')).toEqual(['muted.0.file', 'muted.1.file']);
  // A recording of less than half a second is no second long.
  expect(wrongOfMuted([{ file: 'short', moments: [] }], new Map([['short', 0]]))).toEqual([]);
});

test.each<[string, readonly MutedMoment[], boolean]>([
  ['nothing', [], true],
  ['all of it', [{ from: 0, to: 60 }], true],
  ['until after its last second has begun', [{ from: 59, to: 61 }], true],
  ['a moment beyond its end', [{ from: 59, to: 62 }], false],
  ['one that begins at its end', [{ from: 60, to: 61 }], false],
  ['one of no length', [{ from: 5, to: 5 }], false],
  ['one that ends before it begins', [{ from: 6, to: 5 }], false],
  ['one before its beginning', [{ from: -1, to: 5 }], false],
  [
    'a possible one beside an impossible one',
    [
      { from: 1, to: 2 },
      { from: 5, to: 5 },
    ],
    false,
  ],
  ['as many as there may be', Array.from({ length: MOST_MUTED }, () => ({ from: 1, to: 2 })), true],
  ['one too many', Array.from({ length: MOST_MUTED + 1 }, () => ({ from: 1, to: 2 })), false],
])('in a minute somebody mutes %s', (_, moments, isPossible) => {
  const wrong = wrongOfMuted([{ file: 'one', moments }], new Map([['one', 60]]));
  expect(wrong).toEqual(isPossible ? [] : ['muted.0.moments']);
});

// Ten points of ten seconds each.
const LOUD = new Uint8Array(10).fill(200);
const flatIn = (seconds: number, ...moments: readonly (readonly [number, number])[]) =>
  waveWithout(
    LOUD,
    seconds,
    moments.map(([from, to]) => ({ from, to })),
  ).flatMap((loudness, at) => (loudness === 0 ? [at] : []));

test.each<[string, readonly (readonly [number, number])[], readonly number[]]>([
  ['nothing', [], []],
  ['a moment in the middle of a point', [[13, 17]], [1]],
  ['a moment that ends a second before the next point', [[13, 19]], [1]],
  ['a moment that may reach into the next point', [[13, 20]], [1, 2]],
  ['a moment that begins just after a second of the next point', [[11, 17]], [1]],
  ['a moment that may begin in the point before', [[10, 17]], [0, 1]],
  ['the first second', [[0, 1]], [0]],
  ['the last second, which has begun when it ends', [[99, 101]], [9]],
  [
    'two moments',
    [
      [3, 5],
      [44, 62],
    ],
    [0, 4, 5, 6],
  ],
  ['all of it', [[0, 100]], [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]],
])('the wave is flat where %s is muted', (_what, moments, flat) => {
  expect(flatIn(100, ...moments)).toEqual(flat);
});

test('a short recording has many points in a second, and they are all flat', () => {
  expect(flatIn(5, [3, 4])).toEqual([4, 5, 6, 7, 8, 9]);
  expect(flatIn(5, [0, 1])).toEqual([0, 1, 2, 3]);
});

test('the wave is as loud as before everywhere else', () => {
  const wave = new Uint8Array([0, 9, 255, 31]);
  expect(waveWithout(wave, 400, [])).toEqual([0, 9, 255, 31]);
  expect(waveWithout(wave, 400, [{ from: 150, to: 160 }])).toEqual([0, 0, 255, 31]);
  expect(waveWithout(new Uint8Array(), 0, [{ from: 0, to: 1 }])).toEqual([]);
});

test('however long it really is, no point of the wave shows what nobody hears', async () => {
  const moment = fc.tuple(fc.nat(600), fc.integer({ min: 1, max: 60 }));
  await fc.assert(
    fc.property(
      fc.double({ min: 1, max: 700, noNaN: true }),
      fc.integer({ min: 1, max: 400 }),
      moment,
      (length, points, [from, lasts]) => {
        const wave = new Uint8Array(points).fill(7);
        const shown = waveWithout(wave, Math.round(length), [{ from, to: from + lasts }]);
        const isHeardIn = (at: number) => {
          const [begins, ends] = [(at * length) / points, ((at + 1) * length) / points];
          return ends <= from || begins >= from + lasts;
        };
        expect(shown.every((loudness, at) => loudness === 0 || isHeardIn(at))).toBe(true);
      },
    ),
  );
});
