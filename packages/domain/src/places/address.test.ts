import { expect, it } from 'vitest';
import { inAddress } from './address.ts';

it.each([
  ['Tryavna', 'tryavna'],
  ['Veliko Tarnovo', 'veliko-tarnovo'],
  ['Neapoli-Sikies', 'neapoli-sikies'],
  ['Sofia (stolitsa)', 'sofia-stolitsa'],
  ['', ''],
])('writes %j as %j', (name, address) => {
  expect(inAddress(name)).toBe(address);
});
