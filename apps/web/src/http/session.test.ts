import { describe, expect, it } from 'vitest';
import {
  knownBrowser,
  knownCookie,
  sessionCookie,
  ticketCookie,
  ticketOf,
  tokenOf,
} from './session.ts';

const [TOKEN, OTHER] = ['a-B_9'.padEnd(43, 'x'), 'y'.repeat(43)];
const SESSION = { token: TOKEN, endsAt: new Date('2027-03-01T08:00:00Z') };
const request = (headers: Record<string, string>) => ({ headers: new Headers(headers) });

describe('the token of whoever asks', () => {
  it.each<[string, Record<string, string>]>([
    ['the cookie', { cookie: `__Host-session=${TOKEN}` }],
    ['the cookie among others', { cookie: `a=1; __Host-session=${TOKEN};b=2` }],
    ['the header of the app', { authorization: `Bearer ${TOKEN}` }],
    [
      'the header before the cookie',
      { authorization: `bearer ${TOKEN}`, cookie: `__Host-session=${OTHER}` },
    ],
    ['the cookie of a developer', { host: 'localhost:3000', cookie: `session=${TOKEN}` }],
  ])('comes from %s', (_, headers) => {
    expect(tokenOf(request(headers))).toBe(TOKEN);
  });

  it.each<[string, Record<string, string>]>([
    ['there is none', {}],
    ['it can not be one of ours', { cookie: '__Host-session=short' }],
    ['the session was forgotten', { cookie: '__Host-session=' }],
    ['only the name of the cookie ends like ours', { cookie: `x__Host-session=${TOKEN}` }],
    [
      'any page of our domain could have set the cookie',
      { host: 'www.example.org', cookie: `session=${TOKEN}` },
    ],
    ['the header has the password of a test site', { authorization: `Basic ${TOKEN}` }],
  ])('is not there when %s', (_, headers) => {
    expect(tokenOf(request(headers))).toBeUndefined();
  });
});

describe('the cookie', () => {
  it('is kept from scripts, from other sites and from connections that anybody can read', () => {
    expect(sessionCookie(request({ host: 'www.example.org' }), SESSION)).toBe(
      `__Host-session=${TOKEN}; Path=/; Expires=Mon, 01 Mar 2027 08:00:00 GMT; SameSite=Lax; HttpOnly; Secure`,
    );
  });

  it('works on the computer of a developer, where nothing is encrypted', () => {
    for (const host of ['localhost:3000', '127.0.0.1:3100']) {
      const cookie = sessionCookie(request({ host }), SESSION);
      expect(cookie).toMatch(/^session=/u);
      expect(cookie).not.toContain('Secure');
    }
    expect(sessionCookie(request({ host: 'localhost.example.org' }), SESSION)).toContain('Secure');
  });

  it('is gone when there is no session', () => {
    expect(sessionCookie(request({ host: 'www.example.org' }))).toContain(
      '__Host-session=; Path=/; Expires=Thu, 01 Jan 1970 00:00:00 GMT',
    );
  });
});

describe('the ticket of a visit to Google or Apple', () => {
  const atHome = { host: 'www.example.org' };

  it('stays with this browser for an hour, and only our own pages can bring it back', () => {
    expect(ticketCookie(request(atHome), TOKEN)).toBe(
      `__Host-ticket=${TOKEN}; Path=/; Max-Age=3600; SameSite=Strict; HttpOnly; Secure`,
    );
  });

  it('is read beside the session, and never taken for it', () => {
    const both = { ...atHome, cookie: `__Host-session=${OTHER}; __Host-ticket=${TOKEN}` };
    expect(ticketOf(request(both))).toBe(TOKEN);
    expect(tokenOf(request(both))).toBe(OTHER);
    expect(tokenOf(request({ ...atHome, cookie: `__Host-ticket=${TOKEN}` }))).toBeUndefined();
  });

  it('is not there for whoever was not on a visit', () => {
    expect(ticketOf(request(atHome))).toBeUndefined();
    expect(ticketOf(request({ ...atHome, cookie: '__Host-ticket=short' }))).toBeUndefined();
  });
});

describe('the note that somebody has signed in here before', () => {
  const SECRET = 'secret of the test';
  const [HERS, HIS] = ['ana@example.invalid', 'boris@example.invalid'];
  const atHome = { host: 'www.example.org' };
  /** The same browser again, after signing in with these addresses, one after another. */
  const after = (...addresses: string[]) => {
    let cookie = '';
    for (const address of addresses) {
      cookie = knownCookie(request({ ...atHome, cookie }), SECRET, [address]).split(';')[0] ?? '';
    }
    return request({ ...atHome, cookie });
  };

  it('stays for a year, and says nothing about anybody', () => {
    expect(knownCookie(request(atHome), SECRET, [HERS])).toMatch(
      /^__Host-known=[\w-]{22}\.[\w-]{22}; Path=\/; Max-Age=31536000; SameSite=Strict; HttpOnly; Secure$/u,
    );
  });

  it('holds for that address, in that browser', () => {
    const name = knownBrowser(after(HERS), SECRET, HERS);
    expect(name).toMatch(/^[\w-]{22}$/u);
    expect(knownBrowser(after(HERS), SECRET, HERS)).not.toBe(name);
    expect(knownBrowser(after(HERS), SECRET, HIS)).toBeUndefined();
    expect(knownBrowser(request(atHome), SECRET, HERS)).toBeUndefined();
  });

  it('keeps the name of the browser when others sign in there', () => {
    const family = after(HERS, HIS, HERS);
    const name = knownBrowser(family, SECRET, HERS);
    expect(name).toBeDefined();
    expect(knownBrowser(family, SECRET, HIS)).toBe(name);
    expect(family.headers.get('cookie')?.split('.')).toHaveLength(3);
  });

  it('can hold for an address and a telephone at once', () => {
    const cookie = knownCookie(after('c'), SECRET, [HERS, '+359881234567', HERS]).split(';')[0];
    const both = request({ ...atHome, cookie: cookie ?? '' });
    const name = knownBrowser(both, SECRET, 'c');
    expect(name).toBeDefined();
    expect(knownBrowser(both, SECRET, HERS)).toBe(name);
    expect(knownBrowser(both, SECRET, '+359881234567')).toBe(name);
    expect(cookie?.split('.')).toHaveLength(4);
  });

  it('is kept for the last five', () => {
    const library = after(HERS, HIS, 'c', 'd', 'e', 'f');
    expect(knownBrowser(library, SECRET, HERS)).toBeUndefined();
    expect(knownBrowser(library, SECRET, HIS)).toBeDefined();
  });

  it('can not be made by anybody else', () => {
    const cookie = after(HERS).headers.get('cookie') ?? '';
    const [name = '', seal = ''] = cookie.replace('__Host-known=', '').split('.');
    const forged = [`${'x'.repeat(22)}.${seal}`, `${name}.${'x'.repeat(22)}`, name, `${name}.`, ''];
    for (const value of forged) {
      const asked = request({ ...atHome, cookie: `__Host-known=${value}` });
      expect(knownBrowser(asked, SECRET, HERS), value).toBeUndefined();
    }
    expect(knownBrowser(after(HERS), 'another secret', HERS)).toBeUndefined();
  });
});
