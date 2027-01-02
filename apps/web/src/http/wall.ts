import { timingSafeEqual } from 'node:crypto';

/** The passwords of a site that is not for everybody, or not now. */
export interface Passwords {
  readonly stagingPassword?: string | undefined;
  readonly closedPassword?: string | undefined;
}

/** The time this takes tells how long the password is, and nothing about its letters. */
function isSame(given: string, password: string): boolean {
  const [one, other] = [Buffer.from(given), Buffer.from(password)];
  return one.length === other.length && timingSafeEqual(one, other);
}

/**
 * Why a request may not enter, if it may not. A site that is closed for a while is so for everybody, also
 * for those who know the password of a test site.
 */
export function turnedAway(
  headers: Headers,
  { stagingPassword, closedPassword }: Passwords,
): 'unavailable' | 'unauthenticated' | undefined {
  const password = closedPassword ?? stagingPassword;
  if (password === undefined || knows(headers, password)) return undefined;
  return closedPassword === undefined ? 'unauthenticated' : 'unavailable';
}

/** Browsers ask for the password by themselves (RFC 7617) and also want a name, which may be anything. */
function knows(headers: Headers, password: string): boolean {
  const [, code = ''] = /^basic +(\S+)$/iu.exec(headers.get('authorization') ?? '') ?? [];
  const given = Buffer.from(code, 'base64')
    .toString()
    .replace(/^[^:]*:/u, '');
  return isSame(given, password);
}
