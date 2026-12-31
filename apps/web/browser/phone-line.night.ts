import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { expect, test as plain, type Browser, type Page } from '@playwright/test';
import { MEDIA } from '../src/media.ts';
import { area, PAGE_TYPES, PAGES } from './site.ts';

/** The moment in which the largest part of a page appears, in milliseconds (step 2H of the roadmap). */
const LIMIT = 2_500;
const VISITS = 3;

/** What Lighthouse calls slow 4G. Its phone is four times slower than this computer. */
const LINE = {
  offline: false,
  latency: 150,
  downloadThroughput: 1_600_000 / 8,
  uploadThroughput: 750_000 / 8,
};
const SLOWER = 4;

/** What the pictures weigh after the site made them smaller. Any other is as heavy as our heaviest one. */
const WEIGHTS = new Map<string | null, number>([
  [MEDIA.meadow.still.src, 22_000],
  [MEDIA.letters.tall.src, 15_000],
]);
const BYTES_PER_POINT = 0.07;

interface Fixtures {
  /** The address of a server with a film and photographs that weigh as much as the real ones. */
  readonly media: string;
}

/** Our own server for photographs is not there yet, and today's site is not ours to burden. */
const test = plain.extend<object, Fixtures>({
  media: [
    async ({ browser }, use) => {
      const film = await makeFilm(browser);
      const server = createServer(({ url = '' }, response) => {
        const { pathname, searchParams } = new URL(url, 'http://media');
        if (pathname.endsWith('.mp4')) {
          response.writeHead(200, { 'content-type': 'video/webm' }).end(film);
          return;
        }
        const wide = Number(searchParams.get('w'));
        const high = Math.round((wide * 2) / 3);
        const picture = area(wide, high, '#7a8a6a');
        const weight =
          WEIGHTS.get(searchParams.get('url')) ?? Math.round(wide * high * BYTES_PER_POINT);
        response.writeHead(200, { 'content-type': 'image/svg+xml' }).end(picture.padEnd(weight));
      });
      await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
      await use(`http://127.0.0.1:${(server.address() as AddressInfo).port}`);
      server.closeAllConnections();
      server.close();
    },
    { scope: 'worker' },
  ],
});

/** Films a restless picture for two seconds. It weighs as much for each second as the real film. */
async function makeFilm(browser: Browser): Promise<Buffer> {
  const page = await browser.newPage();
  const film = await page.evaluate(async () => {
    const canvas = Object.assign(document.createElement('canvas'), { width: 1280, height: 720 });
    const pen = canvas.getContext('2d');
    const parts: Blob[] = [];
    const camera = new MediaRecorder(canvas.captureStream(25), { videoBitsPerSecond: 2_100_000 });
    camera.ondataavailable = ({ data }) => parts.push(data);
    const done = new Promise((resolve) => (camera.onstop = resolve));
    camera.start();
    const drawing = setInterval(() => {
      for (let spot = 0; spot < 150 && pen; spot += 1) {
        pen.fillStyle = `hsl(${Math.random() * 360} 60% 50%)`;
        pen.fillRect(Math.random() * 1280, Math.random() * 720, 24, 24);
      }
    }, 40);
    setTimeout(() => {
      clearInterval(drawing);
      camera.stop();
    }, 2000);
    await done;
    return Array.from(new Uint8Array(await new Blob(parts).arrayBuffer()));
  });
  await page.close();
  return Buffer.from(film);
}

/** Visits a page and says when its largest part appeared, and what that was. */
async function visit(
  page: Page,
  address: string,
  media: string,
  prepare?: (page: Page) => Promise<unknown>,
) {
  await page.route('**/_next/image?*', (route, request) =>
    route.continue({ url: `${media}/${new URL(request.url()).search}` }),
  );
  await page.route(MEDIA.meadow.film, (route) => route.continue({ url: `${media}/film.mp4` }));
  // Asked before the others, because it comes last.
  await prepare?.(page);
  const line = await page.context().newCDPSession(page);
  await line.send('Network.enable');
  await line.send('Network.emulateNetworkConditions', LINE);
  await line.send('Emulation.setCPUThrottlingRate', { rate: SLOWER });
  const answer = await page.goto(address);
  // Otherwise the time would be that of the page which says that something is broken.
  expect(answer?.status(), `the answer of ${address}`).toBeLessThan(500);
  // A film begins after everything else, goes on loading, and may still turn out to be the largest part.
  // How long that takes differs from night to night, so nobody can wait for a fixed time.
  await page.waitForTimeout(3000);
  await page.waitForFunction(() =>
    Array.from(document.querySelectorAll('video')).every(
      ({ paused, readyState }) => paused || readyState >= HTMLMediaElement.HAVE_CURRENT_DATA,
    ),
  );
  await page.waitForTimeout(1000);
  return page.evaluate(
    () =>
      new Promise<{ at: number; what: string }>((resolve) => {
        new PerformanceObserver((list) => {
          const { startTime, element } = list.getEntries().at(-1) as PerformanceEntry & {
            element?: Element;
          };
          resolve({ at: Math.round(startTime), what: element?.tagName ?? 'something that left' });
        }).observe({ type: 'largest-contentful-paint', buffered: true });
      }),
  );
}

/** The middle one of a few first visits. A single one can be slow by chance. */
async function firstSight(
  browser: Browser,
  { address, media }: { readonly address: string; readonly media: string },
  prepare?: (page: Page) => Promise<unknown>,
) {
  const visits = [];
  for (let count = 0; count < VISITS; count += 1) {
    const page = await browser.newPage();
    visits.push(await visit(page, address, media, prepare));
    await page.close();
  }
  visits.sort((one, other) => one.at - other.at);
  const all = visits.map(({ at, what }) => `${at} ms (${what})`).join(', ');
  process.stdout.write(`${address} ${all}\n`);
  return visits[Math.floor(VISITS / 2)]?.at;
}

for (const type of PAGE_TYPES) {
  test(`${type} shows its largest part in time`, async ({ browser, media }) => {
    const address = PAGES[type].bg;
    expect(await firstSight(browser, { address, media })).toBeLessThanOrEqual(LIMIT);
  });
}

/** This is how it was before step 2H: everybody waited for the film. */
test('a home page that makes people wait is noticed', async ({ browser, media }) => {
  const late = await firstSight(browser, { address: PAGES.home.bg, media }, (page) =>
    page.route('**/_next/image?*meadow*', (route) => route.abort()),
  );
  expect(late).toBeGreaterThan(LIMIT);
});
