import { expect, it } from 'vitest';
import { sealedUntil } from './seal.ts';

it('evidence is kept for a year', () => {
  expect(sealedUntil('2027-01-15')).toBe('2028-01-15');
  expect(sealedUntil('2028-02-29')).toBe('2029-02-28');
});
