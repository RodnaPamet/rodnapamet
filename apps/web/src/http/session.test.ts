import { describe, expect, it } from 'vitest';
import { sessionCookie, tokenOf } from './session.ts';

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
      `__Host-session=${TOKEN}; Path=/; Expires=Mon, 01 Mar 2027 08:00:00 GMT; HttpOnly; SameSite=Lax; Secure`,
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
