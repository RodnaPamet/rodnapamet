import { expect, it } from 'vitest';
import { double } from './tested.ts';

it('doubles', () => {
  expect(double(2)).toBe(4);
});
