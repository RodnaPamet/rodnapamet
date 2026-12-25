import { PART_SIZE, partsOf } from '@rodnapamet/domain';

const digestOf = async (bytes: Blob) =>
  new Uint8Array(await crypto.subtle.digest('SHA-256', await bytes.arrayBuffer()));

/** The bytes of the part with this number. The first one is 1. */
export const partOf = (file: Blob, number: number) =>
  file.slice((number - 1) * PART_SIZE, number * PART_SIZE);

/**
 * What the server compares with the file that arrived. The browser can not digest a file piece by piece, and
 * a long recording does not fit into the memory of a phone. So this is the digest of the digests of the parts.
 */
export async function fingerprintOf(file: Blob): Promise<string> {
  const digests = [];
  for (const { number } of partsOf(file.size)) digests.push(await digestOf(partOf(file, number)));
  const whole = await digestOf(new Blob(digests));
  return Array.from(whole, (byte) => byte.toString(16).padStart(2, '0')).join('');
}
