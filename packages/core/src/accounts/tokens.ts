import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

/** Whoever has it is signed in, so it cannot be guessed, and only its hash is kept. */
export const newSessionToken = (): string => randomBytes(32).toString('base64url');

/** A fast hash is enough here, because nobody can try all tokens. */
export const hashOfToken = (token: string): Buffer => createHash('sha256').update(token).digest();

/** What a link in a letter is good for. A link for one thing does not open another. */
export type LinkPurpose = 'new_account' | 'new_password';

const ID_BYTES = 16;

/**
 * What stands in the link of a letter: the id of the proof, and what only we can calculate from it. So
 * neither the site, which gets the id from the sender, nor the database has anything that would do.
 */
export function linkToken(secret: string, purpose: LinkPurpose, id: string): string {
  const bytes = Buffer.from(id.replaceAll('-', ''), 'hex');
  return Buffer.concat([bytes, signature(secret, purpose, bytes)]).toString('base64url');
}

/** The id in a token of ours, or nothing if somebody made it up. */
export function idInLink(secret: string, purpose: LinkPurpose, token: string): string | undefined {
  const bytes = Buffer.from(token, 'base64url');
  const [id, given] = [bytes.subarray(0, ID_BYTES), bytes.subarray(ID_BYTES)];
  const expected = signature(secret, purpose, id);
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return undefined;
  return id.toString('hex').replace(/^(.{8})(.{4})(.{4})(.{4})/u, '$1-$2-$3-$4-');
}

const signature = (secret: string, purpose: LinkPurpose, id: Buffer) =>
  createHmac('sha256', secret).update(`${purpose}:`).update(id).digest();
