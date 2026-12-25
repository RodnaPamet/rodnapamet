import { createHash } from 'node:crypto';
import { PART_SIZE } from '@rodnapamet/domain';
import { expect, it } from 'vitest';
import { fingerprintOf } from '../../src/archive/index.ts';
import { asStream } from './tools.ts';

const sha256 = (...pieces: readonly Uint8Array[]) =>
  createHash('sha256').update(Buffer.concat(pieces)).digest();

/** Some bytes, no two parts of which are the same. */
const bytesOf = (length: number) => Buffer.from(Array.from({ length }, (_, at) => (at * 7) % 251));

const piecesOf = (bytes: Uint8Array, length: number) =>
  Array.from({ length: Math.ceil(bytes.length / length) }, (_, at) =>
    bytes.subarray(at * length, (at + 1) * length),
  );

it.each([0, 1, 9, 10, 11, 20, 35])(
  'is the same for %i bytes, however they come in',
  async (size) => {
    const bytes = bytesOf(size);
    const expected = sha256(...piecesOf(bytes, 10).map((part) => sha256(part)));

    for (const length of [1, 3, 10, 13, 100]) {
      const found = await fingerprintOf(asStream(...piecesOf(bytes, length)), 10);
      expect(found, `${String(length)} at once`).toEqual({ size, fingerprint: expected });
    }
  },
);

it('goes by the parts in which files are sent', async () => {
  const bytes = Buffer.alloc(PART_SIZE + 1, 'a');

  const { fingerprint } = await fingerprintOf(asStream(bytes));

  const parts = [bytes.subarray(0, PART_SIZE), bytes.subarray(PART_SIZE)];
  expect(fingerprint).toEqual(sha256(...parts.map((part) => sha256(part))));
});
