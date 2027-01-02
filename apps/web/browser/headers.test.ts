import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { expect, type APIRequestContext, type APIResponse } from '@playwright/test';
import { API } from '@rodnapamet/contracts';
import { EXAMPLES } from '@rodnapamet/db/testing/examples';
import { siteHeaders } from '../src/http/site-headers.ts';
import { routing } from '../src/i18n/routing.ts';
import { MEDIA } from '../src/media.ts';
import {
  itemPage,
  municipalityPage,
  PATTERNS,
  type Place,
  PLACES,
  settlementPage,
} from '../src/shell/site-map.ts';
import { CLOSED_SITE, SITE, TEST_SITE } from './servers.ts';
import { test } from './site.ts';

/** The database knows more places. One of each kind stands for them. */
const FROM_THE_DATABASE = [
  municipalityPage({ whole: { kind: 'region', slug: 'gabrovo' }, slug: 'gabrovo' }),
  municipalityPage({ whole: { kind: 'land', slug: 'makedoniya' }, slug: 'kukush' }),
  settlementPage({ id: '2332', kind: 'village', nameLatin: 'Kovachevitsa' }),
  settlementPage({ id: '3667', kind: 'town', nameLatin: 'Pomorie' }),
  itemPage(EXAMPLES.photo),
  itemPage(EXAMPLES.talk),
];

/** Addresses of the site in every language. A test beside the site map compares it with the pages. */
const addressesOf = (places: readonly Place[]) =>
  places.flatMap((place) =>
    routing.locales.map((locale) => {
      const { pathname, params } =
        typeof place === 'string' ? { pathname: place, params: {} } : place;
      const names = routing.pathnames[pathname];
      const language = locale === routing.defaultLocale ? '' : `/${locale}`;
      const address = Object.entries(params).reduce<string>(
        (name, [part, value]) => name.replace(`[${part}]`, value),
        typeof names === 'string' ? names : names[locale],
      );
      return `${language}${address}`.replace(/(?<=.)\/$/u, '');
    }),
  );

const RULES = await siteHeaders();
const EVERYWHERE = RULES.find(({ source }) => source === '/:path*')?.headers ?? [];

/** What is wrong with an answer: a header that is missing or says something else, one line each. */
function mistakesIn(answer: APIResponse): string[] {
  const headers = answer.headers();
  const wrong = EVERYWHERE.filter(({ key, value }) => headers[key] !== value).map(({ key }) => key);
  if (!headers['content-security-policy']?.includes("frame-ancestors 'none'")) wrong.push('frames');
  // Whoever looks for an old version with a known hole need not be told.
  if (headers['x-powered-by'] || headers['server']) wrong.push('names its software');
  // The policy for all pages leaves scripts in the page to a second one, which each page brings.
  const isPage = headers['content-type']?.startsWith('text/html');
  if (isPage && !/script-src[^;,]* 'sha256-/u.test(headers['content-security-policy'] ?? '')) {
    wrong.push('scripts in the page');
  }
  return wrong.map((header) => `${answer.status()} ${answer.url()}: ${header}`);
}

/** Asks for each address and expects this answer, with every header. */
async function expectSafe(
  request: APIRequestContext,
  addresses: readonly string[],
  status: number,
) {
  expect(addresses).not.toEqual([]);
  for (const address of addresses) {
    const answer = await request.get(address, { maxRedirects: 0 });
    expect(answer.status(), address).toBe(status);
    expect(mistakesIn(answer)).toEqual([]);
  }
}

test('every page has all headers', async ({ request }) => {
  await expectSafe(request, addressesOf([...PLACES, ...FROM_THE_DATABASE]), 200);
});

test('every page of the test site has them, and so has its closed door', async ({ playwright }) => {
  const [inside, outside] = [
    await playwright.request.newContext(TEST_SITE.visitor),
    await playwright.request.newContext({ baseURL: TEST_SITE.url }),
  ];
  const pages = addressesOf([...PLACES, ...FROM_THE_DATABASE, ...PATTERNS]);
  await expectSafe(inside, pages, 200);
  await expectSafe(outside, [...pages, '/robots.txt', '/no-such-page'], 401);
  await Promise.all([inside.dispose(), outside.dispose()]);
});

test('a closed site shows at every address that it is closed', async ({ playwright }) => {
  const outside = await playwright.request.newContext({ baseURL: CLOSED_SITE.url });
  const pages = [...addressesOf(PLACES), '/robots.txt', '/no-such-page'];
  await expectSafe(outside, [...pages, '/api/v1/places'], 503);
  await expectSafe(outside, ['/enter'], 401);
  await expectSafe(outside, ['/icon.png', '/api/v1/health'], 200);
  const answer = await outside.get('/en/region/gabrovo');
  expect(answer.headers()).toMatchObject({ 'cache-control': 'no-store', 'retry-after': '3600' });
  expect(await answer.text()).toContain('The site is closed for a short while');
  await outside.dispose();
});

test('every answer of the API has them, also a refusal', async ({ request }) => {
  const calls = Object.values(API).map(({ method, path }) => ({ method, path }));
  expect(calls).not.toEqual([]);
  for (const { method, path } of [...calls, { method: 'GET', path: '/api/v1/no-such-thing' }]) {
    for (const asked of new Set([method, 'GET', 'POST', 'DELETE'])) {
      expect(mistakesIn(await request.fetch(path, { method: asked, data: {} }))).toEqual([]);
    }
  }
});

test('files, old addresses and mistakes have them', async ({ request }) => {
  const home = await (await request.get('/')).text();
  const files = new Set(home.match(/\/_next\/static\/[^"\\?]+/gu));
  await expectSafe(
    request,
    [
      '/robots.txt',
      '/sitemap.xml',
      '/icon.png',
      '/apple-icon.png',
      '/map/still/region/vidin.svg',
      '/map/tiles/4/9/5.pbf',
      ...files,
    ],
    200,
  );
  await expectSafe(
    request,
    [
      '/no-such-page',
      '/en/no-such-page',
      '/oblast/gabrovo/no-such-place',
      '/%',
      '/_next/static/no-such-file.js',
    ],
    404,
  );
  await expectSafe(request, ['/beliefs', '/zone/gabrovo', '/favicon.ico'], 308);
  await expectSafe(request, ['/login'], 307);
});

test('the site makes only our own photographs smaller', async ({ request }) => {
  const { origin } = new URL(MEDIA.house.src);
  for (const url of [
    `${origin}/another.jpg`,
    'https://example.com/a.jpg',
    `${SITE.url}/icon.png`,
  ]) {
    const address = `/_next/image?${new URLSearchParams({ url, w: '640', q: '75' })}`;
    await expectSafe(request, [address], 400);
  }
});

test('an answer without the headers is noticed', async ({ request }) => {
  const server = createServer((_, answer) => {
    answer.writeHead(200, { 'content-type': 'text/html', 'x-powered-by': 'Something 1.0' }).end();
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address() as AddressInfo;
  const found = mistakesIn(await request.get(`http://127.0.0.1:${port}/`));
  server.close();
  expect(found.map((line) => line.split(': ')[1])).toEqual([
    ...EVERYWHERE.map(({ key }) => key),
    'frames',
    'names its software',
    'scripts in the page',
  ]);
});
