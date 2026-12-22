import type { NewSession } from '@rodnapamet/core/accounts';

const SESSION = 'session';
/** Proves that whoever comes back from Google or Apple is the one who went there. */
const TICKET = 'ticket';
/** As long as somebody may need to sign in there. Without the cookie the visit is worth nothing. */
const TICKET_MINUTES = 60;

/** On a developer's computer nothing is encrypted, and not every browser makes an exception for it. */
const isLocal = (headers: Headers) =>
  /^(?:localhost|127\.0\.0\.1)(?::\d+)?$/u.test(headers.get('host') ?? '');

const TOKEN = /^[\w-]{43}$/u;

/** The token with which a device asks: the app sends it openly, a browser in its cookie. */
export function tokenOf({ headers }: Pick<Request, 'headers'>): string | undefined {
  const [, sent] = /^bearer +(\S+)$/iu.exec(headers.get('authorization') ?? '') ?? [];
  return checked(sent ?? cookieOf(headers, SESSION));
}

/** The ticket of a visit to Google or Apple, if this browser is on one. */
export const ticketOf = ({ headers }: Pick<Request, 'headers'>): string | undefined =>
  checked(cookieOf(headers, TICKET));

const checked = (token = '') => (TOKEN.test(token) ? token : undefined);

function cookieOf(headers: Headers, name: string): string | undefined {
  const start = `${nameFor(headers, name)}=`;
  const cookie = headers
    .get('cookie')
    ?.split(/; */u)
    .find((each) => each.startsWith(start));
  return cookie?.slice(start.length);
}

/** With this beginning, browsers take a cookie only over an encrypted connection and from this very site. */
const nameFor = (headers: Headers, name: string) => (isLocal(headers) ? name : `__Host-${name}`);

/**
 * What makes a browser keep the session, or forget it if there is none. No script can read the cookie,
 * and other sites can send it only by leading somebody here.
 */
export const sessionCookie = ({ headers }: Pick<Request, 'headers'>, session?: NewSession) =>
  writeCookie(headers, SESSION, session?.token ?? '', [
    `Expires=${(session?.endsAt ?? new Date(0)).toUTCString()}`,
    'SameSite=Lax',
  ]);

/** Only a page of ours that is already open can send it, not even a link to us. */
export const ticketCookie = ({ headers }: Pick<Request, 'headers'>, ticket: string) =>
  writeCookie(headers, TICKET, ticket, [`Max-Age=${TICKET_MINUTES * 60}`, 'SameSite=Strict']);

const writeCookie = (headers: Headers, name: string, value: string, rules: readonly string[]) =>
  [
    `${nameFor(headers, name)}=${value}`,
    'Path=/',
    ...rules,
    'HttpOnly',
    ...(isLocal(headers) ? [] : ['Secure']),
  ].join('; ');
