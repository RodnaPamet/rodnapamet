import { describe, expect, it } from 'vitest';
import { ageOf, dayInBulgaria } from './age.ts';

describe('the age of a member', () => {
  it.each([
    ['nothing is known', null, 'unknown'],
    ['nothing had to be kept', { grownUpOn: null }, 'grown'],
    ['they grow up tomorrow', { grownUpOn: '2026-12-23' }, 'young'],
    ['they grow up today', { grownUpOn: '2026-12-22' }, 'grown'],
    ['they grew up yesterday', { grownUpOn: '2026-12-21' }, 'grown'],
  ])('when %s', (_, known, age) => {
    expect(ageOf(known, '2026-12-22')).toBe(age);
  });
});

it.each([
  ['2026-12-22T21:59:59Z', '2026-12-22'],
  ['2026-12-22T22:00:00Z', '2026-12-23'],
  ['2026-06-30T21:00:00Z', '2026-07-01'],
])('at %s it is %s in Bulgaria', (moment, day) => {
  expect(dayInBulgaria(new Date(moment))).toBe(day);
});
