import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { bulgarianMobile } from './number.ts';

describe('a mobile number', () => {
  it.each([
    '0881234567',
    '088 123 4567',
    '088/123-45-67',
    '(088) 123.4567',
    '+359 88 123 4567',
    '+359 (0)88 123 4567',
    '00359881234567',
    '359881234567',
    '881234567',
    '088\u{2011}123\u{2013}4567',
    '\u{202A}+359 88 123 4567\u{202C}',
  ])('is the same number written as "%s"', (text) => {
    expect(bulgarianMobile(text)).toBe('+359881234567');
  });

  it.each(['087', '088', '089', '098', '099'])('begins with %s', (beginning) => {
    expect(bulgarianMobile(`${beginning}1234567`)).toBe(`+359${beginning.slice(1)}1234567`);
  });

  it('stays as it is when it is asked about again', async () => {
    await fc.assert(
      fc.property(fc.stringMatching(/^0(?:8[789]|9[89])\d{7}$/u), (text) => {
        const number = bulgarianMobile(text);
        expect(bulgarianMobile(number ?? '')).toBe(number);
      }),
    );
  });
});

describe('something else', () => {
  it.each([
    ['nothing', ''],
    ['a number that is too short', '088123456'],
    ['a number that is too long', '08812345678'],
    ['a telephone in Sofia', '02 123 4567'],
    ['a telephone in a village', '086 123 456'],
    ['a telephone in Germany', '+49 151 23456789'],
    ['a zero before the country', '0359881234567'],
    ['words', 'моят телефон'],
    ['a number with a word', '0881234567 мама'],
    ['two numbers', '0881234567, 0881234568'],
    ['a personal number', '7523169263'],
  ])('is not one: %s', (_, text) => {
    expect(bulgarianMobile(text)).toBeUndefined();
  });
});
