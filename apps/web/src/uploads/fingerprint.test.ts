import { randomBytes } from 'node:crypto';
import { fingerprintOf as onServer } from '@rodnapamet/core/archive';
import { PART_SIZE } from '@rodnapamet/domain';
import { expect, it } from 'vitest';
import { fingerprintOf, partOf } from './fingerprint.ts';

it.each([1, PART_SIZE - 1, PART_SIZE, PART_SIZE + 1, 2 * PART_SIZE + 7])(
  'is the same here and on the server for %i bytes',
  async (size) => {
    const bytes = randomBytes(size);
    const there = await onServer(new Blob([bytes]).stream());
    expect(await fingerprintOf(new Blob([bytes]))).toBe(there.fingerprint.toString('hex'));
  },
);

it('cuts a file where the server does', async () => {
  const file = new Blob([new Uint8Array(PART_SIZE), 'край']);
  expect([1, 2, 3].map((number) => partOf(file, number).size)).toEqual([PART_SIZE, 8, 0]);
  expect(await partOf(file, 2).text()).toBe('край');
});
