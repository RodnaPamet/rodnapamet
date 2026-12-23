import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import type { NewSession } from '@rodnapamet/core/accounts';

const SESSION = 'session';
/** Proves that whoever comes back from Google or Apple is the one who went there. */
const TICKET = 'ticket';
/** As long as somebody may need to sign in there. Without the cookie the visit is worth nothing. */
const TICKET_MINUTES = 60;
/** Says of which addresses somebody has proved here that they are theirs. It opens nothing. */
const KNOWN = 'known';
const KNOWN_DAYS = 365;
/** Families share computers. */
const KNOWN_ADDRESSES = 5;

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

/**
 * The name of this browser, if somebody has proved here that this address is theirs. Whoever tries the
 * passwords of a member from elsewhere then takes no tries away from the member.
 */
export function knownBrowser(
  { headers }: Pick<Request, 'headers'>,
  secret: string,
  address: string,
): string | undefined {
  const [browser = '', ...seals] = knownIn(headers);
  const expected = Buffer.from(knownSeal(secret, browser, address));
  const isKnown = seals.some((seal) => {
    const given = Buffer.from(seal);
    return given.length === expected.length && timingSafeEqual(given, expected);
  });
  return isKnown ? browser : undefined;
}

/** Notes addresses in front of those that are there, in a form from which nobody can read them. */
export function knownCookie(
  { headers }: Pick<Request, 'headers'>,
  secret: string,
  addresses: readonly string[],
): string {
  const [browser = randomBytes(16).toString('base64url'), ...seals] = knownIn(headers);
  const added = addresses.map((address) => knownSeal(secret, browser, address));
  const all = [...new Set([...added, ...seals])].slice(0, KNOWN_ADDRESSES);
  const rules = [`Max-Age=${KNOWN_DAYS * 86_400}`, 'SameSite=Strict'];
  return writeCookie(headers, KNOWN, [browser, ...all].join('.'), rules);
}

/** The name of the browser and a seal for each address, or nothing. */
function knownIn(headers: Headers): readonly string[] {
  const cookie = cookieOf(headers, KNOWN) ?? '';
  return /^[\w-]{22}(?:\.[\w-]{22})+$/u.test(cookie) ? cookie.split('.') : [];
}

const knownSeal = (secret: string, browser: string, address: string) =>
  createHmac('sha256', secret)
    .update(JSON.stringify(['known_browser', browser, address]))
    .digest()
    .subarray(0, 16)
    .toString('base64url');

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
