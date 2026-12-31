import { createServer, type RequestListener, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { crawl } from './crawl.ts';

const REAL = 'https://www.site.invalid';
const PLACES = ['/selo/Белица-12', '/grad/tryavna-11', '/en/town/tryavna-11'].map(encodeURI);

/** How busy this computer is must not decide whether a site is fast enough. So each look at the clock takes 1 ms. */
beforeEach(() => {
  let now = 0;
  vi.spyOn(performance, 'now').mockImplementation(() => ++now);
});

let server: Server | undefined;
afterEach(() => {
  vi.restoreAllMocks();
  server?.closeAllConnections();
  server?.close();
});

/** A site whose list names these addresses, and that answers for them like this. */
function siteWith(addresses: string[], answer: RequestListener): Promise<string> {
  return serverWith((request, response) => {
    if (request.url !== '/sitemap.xml') answer(request, response);
    else response.end(addresses.map((one) => `<url><loc>${REAL}${one}</loc></url>`).join(''));
  });
}
async function serverWith(answer: RequestListener): Promise<string> {
  server = createServer(answer);
  await new Promise<void>((ready) => server?.listen(0, '127.0.0.1', ready));
  return `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
}
/** The page at this address says so itself, in the words of our list and not in those of the request. */
const pageAt = (url?: string) =>
  `<link rel="canonical" href="${REAL}${PLACES.find((place) => place === url) ?? ''}"/>`;

async function visit(
  site: string,
  words: { perSecond?: number; atOnce?: number; password?: string } = {},
) {
  const lines: string[] = [];
  const print = (line: string) => void lines.push(line);
  const code = await crawl({ site, perSecond: 50, atOnce: 10, fewest: 3, print, ...words });
  return { code, lines };
}

it('is content when each page is there and is itself', async () => {
  const asked: string[] = [];
  const site = await siteWith(PLACES, ({ url = '' }, response) => {
    asked.push(url);
    response.end(pageAt(url));
  });
  const { code, lines } = await visit(site);
  expect(code).toBe(0);
  expect(asked).toEqual(PLACES);
  expect(lines).toEqual([
    expect.stringMatching(/^3 pages, \d+\.\d a second\.$/u),
    expect.stringMatching(/^95 of 100 were there within \d+ ms\.$/u),
  ]);
});

it.each<[string, RequestListener, string]>([
  ['is broken', (_, response) => response.writeHead(500).end(), 'answers with 500'],
  [
    'leads elsewhere',
    (_, response) => response.writeHead(308, { location: '/' }).end(),
    'answers with 308',
  ],
  ['has no address', (_, response) => response.end('<p>'), 'does not say which page it is'],
  [
    'is that of another place',
    (_, response) => response.end(pageAt(PLACES[1])),
    'is the page /grad/tryavna-11',
  ],
  ['breaks off', ({ socket }) => socket.destroy(), 'TypeError: fetch failed'],
])('finds a page that %s', async (_, wrong, problem) => {
  const site = await siteWith(PLACES, (request, response) => {
    if (request.url === PLACES[0]) wrong(request, response);
    else response.end(pageAt(request.url));
  });
  const { code, lines } = await visit(site);
  expect(code).toBe(1);
  expect(lines.slice(2)).toEqual([`/selo/Белица-12: ${problem}`, 'Wrong: 1 of 3 pages.']);
});

it('finds a site that cannot keep up, and never asks for more at once than told', async () => {
  vi.restoreAllMocks();
  let open = 0;
  let most = 0;
  const site = await siteWith([...PLACES, ...PLACES], ({ url }, response) => {
    most = Math.max(most, ++open);
    setTimeout(() => {
      open -= 1;
      response.end(pageAt(url));
    }, 100);
  });
  const { code, lines } = await visit(site, { atOnce: 2 });
  expect(code).toBe(1);
  expect(lines.at(-1)).toBe('The site cannot keep up with 50 pages a second.');
  expect(most).toBe(2);
});

it('does not fill the screen when everything is wrong', async () => {
  const many = Array.from({ length: 30 }, (_, index) => `/selo/${index}`);
  const site = await siteWith(many, (_, response) => response.writeHead(500).end());
  const { lines } = await visit(site, { perSecond: 1000 });
  expect(lines.filter((line) => line.endsWith('answers with 500'))).toHaveLength(20);
  expect(lines).toContain('Wrong: 30 of 30 pages.');
});

it('gives the password to a site that asks for one, also for the list', async () => {
  const wanted = `Basic ${Buffer.from('crawl:only for tests').toString('base64')}`;
  const site = await serverWith(({ url, headers }, response) => {
    if (headers.authorization !== wanted) response.writeHead(401).end();
    else if (url !== '/sitemap.xml') response.end(pageAt(url));
    else response.end(PLACES.map((one) => `<loc>${REAL}${one}</loc>`).join(''));
  });
  expect(await visit(site, { password: 'only for tests' })).toMatchObject({ code: 0 });
  await expect(visit(site)).rejects.toThrow('The list of pages answers with 401.');
});

it('is not content with a list that is cut short', async () => {
  const site = await siteWith(PLACES.slice(1), (_, response) => response.end());
  await expect(visit(site)).rejects.toThrow('names 2 pages, but it has at least 3');
});

it('is not content without a list', async () => {
  const site = await serverWith((_, response) => response.writeHead(503).end());
  await expect(visit(site)).rejects.toThrow('The list of pages answers with 503.');
});
