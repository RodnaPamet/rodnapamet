import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { isAboutThing, PURPOSES } from './purposes.ts';
import { readSlipCode, writeSlipCode } from './slip-code.ts';

describe('the code of a slip', () => {
  it('is written in three groups', () => {
    expect(writeSlipCode('012345678901')).toBe('0123 4567 8901');
  });

  it('is read again as it was written', async () => {
    await fc.assert(
      fc.property(fc.stringMatching(/^\d{12}$/u), (digits) => {
        expect(readSlipCode(writeSlipCode(digits))).toBe(digits);
      }),
    );
  });

  it.each([
    '0123 4567 8901',
    '012345678901',
    ' 0123-4567-8901 ',
    '0123–4567–8901',
    '0123.4567.8901',
  ])('is understood as "%s"', (typed) => {
    expect(readSlipCode(typed)).toBe('012345678901');
  });

  it.each(['', '01234567890', '0123456789012', '0123 4567 890a', '٠١٢٣٤٥٦٧٨٩٠١', '+012345678901'])(
    'is not "%s"',
    (typed) => {
      expect(readSlipCode(typed)).toBeUndefined();
    },
  );
});

it('is about one thing only for what somebody has made', () => {
  expect(PURPOSES.filter(isAboutThing)).toEqual(['recording', 'photo', 'named', 'remembered']);
});
