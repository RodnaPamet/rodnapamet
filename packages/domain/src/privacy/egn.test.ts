import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { makeEgn } from '../testing/egn.ts';
import { containsEgn, HIDDEN_EGN, isValidEgn, withoutEgn } from './egn.ts';

const birth = fc.record({
  year: fc.integer({ min: 1800, max: 2099 }),
  month: fc.integer({ min: 1, max: 12 }),
  day: fc.integer({ min: 1, max: 28 }),
  serial: fc.integer({ min: 0, max: 999 }),
});

describe('isValidEgn', () => {
  it('accepts every well-formed number in all three centuries', async () => {
    await fc.assert(
      fc.property(birth, ({ year, month, day, serial }) => {
        expect(isValidEgn(makeEgn(year, month, day, serial))).toBe(true);
      }),
    );
  });

  it('rejects a number with a wrong check digit', async () => {
    await fc.assert(
      fc.property(birth, fc.integer({ min: 1, max: 9 }), ({ year, month, day, serial }, shift) => {
        const egn = makeEgn(year, month, day, serial);
        const wrong = egn.slice(0, 9) + String((Number(egn.charAt(9)) + shift) % 10);
        expect(isValidEgn(wrong)).toBe(false);
      }),
    );
  });

  it.each([
    ['30 February', makeEgn(1950, 2, 30, 1)],
    ['29 February 1900', makeEgn(1900, 2, 29, 1)],
    ['a month after every century', makeEgn(2001, 21, 10, 1)],
    ['month zero', makeEgn(1950, 0, 10, 1)],
    ['month thirteen', makeEgn(1950, 13, 10, 1)],
    ['month thirteen after 2000', makeEgn(2001, 13, 10, 1)],
    ['nine digits', '123456789'],
    ['one with a digit too many', `${makeEgn(1950, 1, 10, 1)}0`],
    ['one in front of another', makeEgn(1950, 1, 10, 1).repeat(2)],
    ['letters', 'abcdefghij'],
  ])('rejects %s', (_name, value) => {
    expect(isValidEgn(value)).toBe(false);
  });
});

it('accepts 29 February 2000', () => {
  expect(isValidEgn(makeEgn(2000, 2, 29, 1))).toBe(true);
});

describe('containsEgn', () => {
  const egn = makeEgn(1931, 5, 24, 7);

  it.each([
    ['inside a sentence', `Баба Мария, ЕГН ${egn}, с. Йоглав`],
    ['with a space after the date', `${egn.slice(0, 6)} ${egn.slice(6)}`],
    ['with dashes', egn.split('').join('-')],
    ['after another number', `тел. 0888 12, ЕГН:${egn}`],
  ])('finds one %s', (_name, text) => {
    expect(containsEgn(text)).toBe(true);
  });

  it.each([
    ['ordinary text', 'Родена около 1931 г. в с. Йоглав, Ловешко'],
    ['a longer digit string', `9${egn}`],
    ['a phone number', '+359 888 123 456'],
    ['nothing', ''],
  ])('ignores %s', (_name, text) => {
    expect(containsEgn(text)).toBe(false);
  });
});

describe('withoutEgn', () => {
  const egn = makeEgn(1931, 5, 24, 7);
  const later = makeEgn(2003, 5, 24, 7);

  it('puts a mark in place of each', () => {
    const text = `Мария, ${egn}, и Петър (${later.slice(0, 6)} ${later.slice(6)}), тел. 0888123456`;

    expect(withoutEgn(text)).toBe(`Мария, ${HIDDEN_EGN}, и Петър (${HIDDEN_EGN}), тел. 0888123456`);
    expect(containsEgn(withoutEgn(text))).toBe(false);
  });

  it('leaves everything else as it is', () => {
    expect(withoutEgn('Родена през 1931 г., № 1234567890')).toBe(
      'Родена през 1931 г., № 1234567890',
    );
  });
});
