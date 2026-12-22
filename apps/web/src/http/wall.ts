import { timingSafeEqual } from 'node:crypto';

/** The time this takes tells how long the password is, and nothing about its letters. */
function isSame(given: string, password: string): boolean {
  const [one, other] = [Buffer.from(given), Buffer.from(password)];
  return one.length === other.length && timingSafeEqual(one, other);
}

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
  return isSame(given, password);
}
