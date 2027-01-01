import { expect, it } from 'vitest';
import {
  correctText,
  decideTextCorrection,
  listTextVersions,
  openText,
  restoreText,
} from './texts.ts';

const id = '0b6e2c1e-7a65-4c0b-9a5e-3f0d7f4f2a11';
const WISH = { version: 1, text: 'Протоколъ отъ събранието', isWhole: true } as const;

const isWish = (wish: object) => correctText.body.safeParse({ ...WISH, ...wish }).success;

it('asks for one page of an item by its number', () => {
  expect(openText.params.parse({ id, number: '12' })).toEqual({ id, number: 12 });
  for (const number of ['0', '-1', '1.5', 'one', '']) {
    expect(openText.params.safeParse({ id, number }).success, number).toBe(false);
  }
});

it('takes the whole text of a page, without the spaces that nobody sees', () => {
  expect(correctText.body.parse(WISH)).toEqual(WISH);
  const { text } = correctText.body.parse({ ...WISH, text: '  Протоколъ  \r\n\n\n\nотъ\t \n' });
  expect(text).toBe('Протоколъ\n\nотъ');
  // There can be pictures on a page and not one word.
  expect(isWish({ text: '' })).toBe(true);
  expect(isWish({ text: 'a'.repeat(100_001) })).toBe(false);
  expect(isWish({ version: 0 })).toBe(false);
  expect(isWish({ isWhole: undefined })).toBe(false);
});

it('takes the number of a person in no text', () => {
  expect(isWish({ text: 'Роденъ на 16.03.1875 г., 7523169263' })).toBe(false);
});

it('asks why a correction is declined', () => {
  const isDecision = (decision: object) => decideTextCorrection.body.safeParse(decision).success;
  expect(isDecision({ decision: 'accept' })).toBe(true);
  expect(isDecision({ decision: 'decline', reason: 'На страницата не пише така.' })).toBe(true);
  expect(isDecision({ decision: 'decline' })).toBe(false);
});

it('goes on with older versions, and brings back one that there was', () => {
  expect(listTextVersions.query.parse({ before: '3' })).toEqual({ before: 3 });
  expect(listTextVersions.query.parse({})).toEqual({});
  expect(listTextVersions.query.safeParse({ before: '0' }).success).toBe(false);
  expect(restoreText.body.safeParse({ number: 1, version: 2 }).success).toBe(true);
  expect(restoreText.body.safeParse({ number: 0, version: 2 }).success).toBe(false);
});
