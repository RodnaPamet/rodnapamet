import { createHash, timingSafeEqual } from 'node:crypto';

const hash = (text: string) => createHash('sha256').update(text).digest();

/**
 * Whether a request may enter a site that has one password for everybody. Browsers ask for it by
 * themselves (RFC 7617) and also want a name, which may be anything.
 */
export function mayEnter(headers: Headers, password: string | undefined): boolean {
  if (password === undefined) return true;
  const [, code = ''] = /^basic +(\S+)$/iu.exec(headers.get('authorization') ?? '') ?? [];
  const given = Buffer.from(code, 'base64')
    .toString()
    .replace(/^[^:]*:/u, '');
  // Equal hashes take as long to compare as different ones, so the time says nothing.
  return timingSafeEqual(hash(given), hash(password));
}
