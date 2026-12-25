import { createHash } from 'node:crypto';
import { PART_SIZE } from '@rodnapamet/domain';

export interface Fingerprint {
  readonly size: number;
  /** SHA-256 of the SHA-256 of each part, 32 bytes. */
  readonly fingerprint: Buffer<ArrayBuffer>;
}

/**
 * By what we recognise a file. A browser can compute SHA-256 only of something that it holds in memory as
 * a whole, and a telephone cannot hold a book of 500 MB. So it computes one for each part, and another one
 * for all of these together. This is the same for the worker, however the pieces come in.
 */
export async function fingerprintOf(
  file: AsyncIterable<Uint8Array>,
  partSize = PART_SIZE,
): Promise<Fingerprint> {
  const whole = createHash('sha256');
  let [part, inPart, size] = [createHash('sha256'), 0, 0];
  const closePart = () => {
    whole.update(part.digest());
    [part, inPart] = [createHash('sha256'), 0];
  };
  for await (const chunk of file) {
    let from = 0;
    while (from < chunk.length) {
      const piece = chunk.subarray(from, from + partSize - inPart);
      part.update(piece);
      from += piece.length;
      inPart += piece.length;
      if (inPart === partSize) closePart();
    }
    size += chunk.length;
  }
  if (inPart > 0) closePart();
  return { size, fingerprint: whole.digest() };
}
