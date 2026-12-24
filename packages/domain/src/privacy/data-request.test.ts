import { describe, expect, it } from 'vitest';
import { answerBy, requestNumber } from './data-request.ts';

describe('the last day for an answer', () => {
  it.each([
    ['2027-03-01', '2027-04-01', '2027-06-01'],
    ['2026-12-22', '2027-01-22', '2027-03-22'],
    ['2027-01-31', '2027-02-28', '2027-04-30'],
    ['2028-01-30', '2028-02-29', '2028-04-30'],
    ['2026-11-30', '2026-12-30', '2027-02-28'],
  ])('for what somebody asked on %s is %s, and at the most %s', (asked, usual, longest) => {
    expect(answerBy(asked)).toBe(usual);
    expect(answerBy(asked, 'longest')).toBe(longest);
  });
});

it('gives a request a number that somebody can say on the telephone', () => {
  expect(requestNumber('3f2a91bc-0c5e-4d0a-9a7e-5f1f6f0d7a11')).toBe('3F2A-91BC');
});
