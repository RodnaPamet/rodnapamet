import { unstable_doesMiddlewareMatch } from 'next/experimental/testing/server';
import { NextRequest } from 'next/server';
import { describe, expect, it } from 'vitest';
import proxy, { config } from '../proxy.ts';

const SITE = 'https://example.test';

function visit(path: string, headers: Record<string, string> = {}) {
  const answer = proxy(new NextRequest(SITE + path, { headers }));
  const page = answer.headers.get('x-middleware-rewrite') ?? `${SITE}${path}`;
  return {
    /** Which page is shown, or where the visitor is sent. */
    leads: (answer.headers.get('location') ?? page).replace(SITE, ''),
    moved: answer.headers.has('location'),
    cookies: answer.cookies.getAll(),
  };
}

describe('every language has its own address', () => {
  it.each([
    ['/', '/bg'],
    ['/en', '/en'],
    ['/oblast/vidin', '/bg/oblast/vidin'],
    ['/en/region/vidin', '/en/oblast/vidin'],
  ])('%s shows %s', (path, page) => {
    expect(visit(path)).toEqual({ leads: page, moved: false, cookies: [] });
  });

  it.each([
    ['/bg', '/'],
    ['/en/oblast/vidin', '/en/region/vidin'],
  ])('%s moves to %s', (path, address) => {
    expect(visit(path)).toMatchObject({ leads: address, moved: true });
  });

  it('does not guess a language from the browser', () => {
    expect(visit('/', { 'accept-language': 'en-GB,en;q=0.9' }).leads).toBe('/bg');
  });
});

it.each([
  ['/', true],
  ['/oblast/vidin', true],
  ['/_next/static/chunk.js', false],
  ['/api/health', false],
  ['/favicon.ico', false],
])('looks at %s: %s', (url, looks) => {
  expect(unstable_doesMiddlewareMatch({ config, nextConfig: {}, url })).toBe(looks);
});
