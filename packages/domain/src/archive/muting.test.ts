import * as fc from 'fast-check';
import { expect, test } from 'vitest';
import {
  momentsFrom,
  MOST_MUTED,
  numbersOfMoments,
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
