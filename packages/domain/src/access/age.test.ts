import { describe, expect, it } from 'vitest';
import { admissionOf, ageOf, dayInBulgaria } from './age.ts';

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

describe('a date of birth', () => {
  it.each([
    ['of tomorrow', '2026-12-23', 'wrong'],
    ['of a small child', '2022-12-23', 'wrong'],
    ['of a child who can type', '2022-12-22', 'too_young'],
    ['of somebody who turns 14 tomorrow', '2012-12-23', 'too_young'],
    ['of somebody who turns 14 today', '2012-12-22', { grownUpOn: '2030-12-22' }],
    ['of somebody who turns 18 tomorrow', '2008-12-23', { grownUpOn: '2026-12-23' }],
    ['of somebody who turns 18 today', '2008-12-22', { grownUpOn: null }],
    ['of the oldest', '1906-12-23', { grownUpOn: null }],
    ['of nobody alive', '1906-12-22', 'wrong'],
  ])('%s', (_, born, admission) => {
    expect(admissionOf(born, '2026-12-22')).toEqual(admission);
  });

  it.each([
    ['2026-02-28', { grownUpOn: '2026-03-01' }],
    ['2026-03-01', { grownUpOn: null }],
  ])('on 29 February, asked for on %s', (today, admission) => {
    expect(admissionOf('2008-02-29', today)).toEqual(admission);
  });
});
