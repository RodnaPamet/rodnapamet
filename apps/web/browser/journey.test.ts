import { expect } from '@playwright/test';
import { open, PAGE_TYPES, PAGES, test } from './site.ts';

/**
 * A browser that has the scripts of a page already runs them sooner. An early version then drew some
 * pages twice, which shows as an error that every test here notices.
 */
test('one page after another opens without errors', async ({ page }) => {
  // Every new page makes this way longer.
  test.setTimeout(PAGE_TYPES.length * 3000);
  for (const language of ['bg', 'en', 'bg'] as const) {
    for (const type of PAGE_TYPES) await open(page, PAGES[type][language]);
  }
});

test('a page that breaks says so, and comes back on demand', async ({ page }) => {
  // The button for more of the page listens to this. While the page is broken, it can not.
  await page.addInitScript(() => {
    const listen = window.addEventListener.bind(window);
    window.addEventListener = (...asked: Parameters<typeof listen>) => {
      if (asked[0] === 'scroll' && !sessionStorage.getItem('repaired')) throw new Error('planted');
      listen(...asked);
    };
  });
  const title = page.getByRole('heading', { level: 1 });
  await page.goto(PAGES.creed.en);
  await expect(title).toHaveText('Something broke');

  await page.evaluate(() => {
    sessionStorage.setItem('repaired', 'yes');
  });
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(title).toHaveText('Creed');
});

test('a title under a photo leaves no empty strip between them', async ({ page }) => {
  await open(page, PAGES.creed.bg);
  const title = page.getByRole('heading', { level: 1 }).locator('..');
  const [top, end] = await title.evaluate((stripe) => [
    stripe.getBoundingClientRect().top,
    stripe.previousElementSibling?.getBoundingClientRect().bottom,
  ]);
  expect(top).toBe(end);
});
