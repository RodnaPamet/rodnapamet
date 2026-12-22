import { expect } from '@playwright/test';
import { open, PAGE_TYPES, PAGES, test } from './site.ts';
import { obstacles } from './tools.ts';

for (const type of PAGE_TYPES) {
  for (const language of ['bg', 'en'] as const) {
    test(`${type} has no obstacles in ${language}`, async ({ page }) => {
      await open(page, PAGES[type][language]);
      expect(await obstacles(page)).toEqual([]);
    });
  }
}

test('large text and the opened menu bring no obstacles', async ({ page, isMobile }) => {
  await open(page, PAGES.home.bg);
  const top = page.getByRole('banner');
  if (isMobile) await top.locator('summary').click();
  await top.getByRole('button', { name: 'А+' }).click();
  expect(await obstacles(page)).toEqual([]);
});
