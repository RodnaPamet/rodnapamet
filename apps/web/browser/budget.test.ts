import { gzipSync } from 'node:zlib';
import { expect } from '@playwright/test';
import { open, PAGE_TYPES, PAGES, test } from './site.ts';
import { atRest, countDownloads, FULLEST_MAP, openMap, overBudget } from './tools.ts';

for (const type of PAGE_TYPES) {
  test(`${type} stays within its download budget`, async ({ page }) => {
    const downloads = countDownloads(page);
    await open(page, PAGES[type].bg);
    expect(overBudget(type, await downloads())).toEqual([]);
  });
}

/** Zooming in this often leads from a whole land to the streets of a town. */
const STEPS = 6;

interface Counted {
  /** How often the busiest picture so far asked the graphics card to draw something. */
  drawn: number;
}

/** Runs before the scripts of the page. */
function countDrawing(): void {
  const counted = globalThis as unknown as Counted;
  counted.drawn = 0;
  let now = 0;
  const { prototype } = WebGL2RenderingContext;
  for (const name of ['drawArrays', 'drawElements', 'drawElementsInstanced'] as const) {
    const draw = Reflect.get(prototype, name) as (...values: unknown[]) => void;
    prototype[name] = function (this: WebGL2RenderingContext, ...values: unknown[]) {
      now += 1;
      counted.drawn = Math.max(counted.drawn, now);
      draw.apply(this, values);
    };
  }
  const nextPicture = () => {
    now = 0;
    requestAnimationFrame(nextPicture);
  };
  requestAnimationFrame(nextPicture);
}

test('the large map stays within its budget with all places on it', async ({ page }) => {
  await page.addInitScript(countDrawing);
  await open(page, FULLEST_MAP);
  const rest = atRest(page);
  // What the page itself brings only down there does not belong to the map.
  await page.getByRole('button', { name: 'Отвори картата' }).scrollIntoViewIfNeeded();
  await rest();
  const downloads = countDownloads(page);
  const asked: string[] = [];
  page.on('request', (request) => asked.push(request.url()));
  await openMap(page);
  for (const name of ['По-далеч', ...Array<string>(STEPS).fill('По-близо')]) {
    await page.getByRole('button', { name }).click();
    await rest();
  }
  const sizes = await downloads();
  const drawings = await page.evaluate(() => (globalThis as unknown as Counted).drawn);
  // The browser does not say how large the part of the library is that runs beside the page.
  const [address = ''] = asked.filter((one) => one.includes('/maplibre-gl-worker.'));
  const worker = gzipSync(await (await page.request.get(address)).body()).length / 1000;
  expect(overBudget('large-map', { ...sizes, worker, drawings })).toEqual([]);
});
