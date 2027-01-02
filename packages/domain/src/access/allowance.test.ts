import { expect, it } from 'vitest';
import { ALLOWANCES, allowanceOf, GIBIBYTE, SPACE, SPACE_DAYS, type Extra } from './allowance.ts';

const NOW = new Date('2027-03-01T10:00:00Z');
const later = new Date(NOW.getTime() + 1);

const trees = (amount: number, until: Date | null = null): Extra => ({
  kind: 'trees',
  amount,
  until,
});

it.each<[string, Extra[], number]>([
  ['what everybody has', [], ALLOWANCES.trees],
  ['more, for good', [trees(50)], 50],
  ['more, until later', [trees(50, later)], 50],
  ['what everybody has again, from that moment on', [trees(50, NOW)], ALLOWANCES.trees],
  ['the most of several', [trees(20), trees(50), trees(30)], 50],
  ['never less than everybody else', [trees(1)], ALLOWANCES.trees],
  ['nothing from an extra for something else', [{ ...trees(50), kind: 'gigabytes' }], 5],
])('gives a member %s', (_, extras, amount) => {
  expect(allowanceOf('trees', extras, NOW)).toBe(amount);
});

it('lets an admin give between what everybody has and two terabytes, for up to ten years', () => {
  expect(SPACE).toEqual({ min: ALLOWANCES.gigabytes, max: 2000 });
  expect(SPACE_DAYS).toEqual({ min: 1, max: 3650 });
  expect(GIBIBYTE).toBe(1_073_741_824);
});
