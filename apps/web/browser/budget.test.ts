import { expect } from '@playwright/test';
import { open, PAGE_TYPES, PAGES, test } from './site.ts';
import { countDownloads, overBudget } from './tools.ts';

for (const type of PAGE_TYPES) {
  test(`${type} stays within its download budget`, async ({ page }) => {
    const downloads = countDownloads(page);
    await open(page, PAGES[type].bg);
    expect(overBudget(type, await downloads())).toEqual([]);
  });
}
