import type { NewSession } from '@rodnapamet/core/accounts';

/** With this name, browsers take the cookie only over an encrypted connection and from this very site. */
const SAFE = '__Host-session';
/** On a developer's computer nothing is encrypted, and not every browser makes an exception for it. */
const LOCAL = 'session';

const isLocal = (headers: Headers) =>
  /^(?:localhost|127\.0\.0\.1)(?::\d+)?$/u.test(headers.get('host') ?? '');

const TOKEN = /^[\w-]{43}$/u;

/** The token with which a device asks: the app sends it openly, a browser in its cookie. */
export function tokenOf({ headers }: Pick<Request, 'headers'>): string | undefined {
  const [, sent] = /^bearer +(\S+)$/iu.exec(headers.get('authorization') ?? '') ?? [];
  const name = `${isLocal(headers) ? LOCAL : SAFE}=`;
  const cookie = headers
    .get('cookie')
    ?.split(/; */u)
    .find((each) => each.startsWith(name));
  const token = sent ?? cookie?.slice(name.length) ?? '';
  return TOKEN.test(token) ? token : undefined;
}

/**
 * What makes a browser keep the session, or forget it if there is none. No script can read the cookie,
 * and other sites can send it only by leading somebody here.
 */
export function sessionCookie({ headers }: Pick<Request, 'headers'>, session?: NewSession): string {
  const [name, ...secure] = isLocal(headers) ? [LOCAL] : [SAFE, 'Secure'];
  return [
    `${name}=${session?.token ?? ''}`,
    'Path=/',
    `Expires=${(session?.endsAt ?? new Date(0)).toUTCString()}`,
    'HttpOnly',
    'SameSite=Lax',
    ...secure,
  ].join('; ');
}
