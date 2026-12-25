import { expect } from '@playwright/test';
import { open, test } from './site.ts';
import { atRest, FULLEST_MAP, obstacles, openMap } from './tools.ts';

/** A municipality with a single place, which then stands in the middle of its map. */
const ALONE = '/zemya/banat/kikinda';

test('asks nobody but our own server for anything', async ({ page, baseURL }) => {
  const asked: URL[] = [];
  page.on('request', (request) => asked.push(new URL(request.url())));
  const rest = atRest(page);
  await open(page, FULLEST_MAP);
  await openMap(page);
  for (const name of ['По-далеч', 'По-близо', 'По-близо'])
    await page.getByRole('button', { name }).click();
  await rest();

  // The library makes pictures of its own letters. Those never leave the browser.
  const strangers = asked.filter(
    ({ protocol, origin }) => origin !== baseURL && protocol !== 'blob:' && protocol !== 'data:',
  );
  expect(strangers.map(({ href }) => href)).toEqual([]);
  // Without this the test would also hold for a map that never came.
  const files = asked.map(({ pathname }) => pathname).join('\n');
  expect(files).toMatch(/\/maplibre-gl-worker\./u);
  expect(files).toMatch(/\/map\/tiles\/\d+\/\d+\/\d+\.pbf/u);
});

test('opens without obstacles, and closing it leads back to the button', async ({ page }) => {
  await open(page, FULLEST_MAP);
  await openMap(page);
  expect(await obstacles(page)).toEqual([]);
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Отвори картата' })).toBeFocused();
});

test('tells about a place that somebody touches', async ({ page }) => {
  await open(page, ALONE);
  const map = await openMap(page);
  await map.locator('canvas').click();
  await expect(map).toContainText('Град');
  expect(await obstacles(page)).toEqual([]);
});

test('says so when the places do not come', async ({ page }) => {
  await page.route('**/api/v1/place-points*', (route) => route.abort());
  await open(page, FULLEST_MAP);
  await page.getByRole('button', { name: 'Отвори картата' }).click();
  await expect(page.getByRole('dialog').getByRole('status')).toContainText('не се отвори');
  expect(await obstacles(page)).toEqual([]);
});
