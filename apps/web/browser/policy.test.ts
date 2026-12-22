import { expect } from '@playwright/test';
import { PAGE_TYPES, PAGES, test } from './site.ts';
import { expectOnlyOwnScripts, plant } from './tools.ts';

for (const type of PAGE_TYPES) {
  test(`${type} runs its own scripts and no planted ones`, async ({ page }) => {
    for (const address of Object.values(PAGES[type])) await expectOnlyOwnScripts(page, address);
  });
}

test('the same scripts would run without the content policy', async ({ page }) => {
  expect(await plant(page, PAGES.home.bg, 'content-security-policy')).toBe(2);
});
