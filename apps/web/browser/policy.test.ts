import { expect, type Page } from '@playwright/test';
import { open, PAGE_TYPES, PAGES, test } from './site.ts';
import { watchRefusals } from './tools.ts';

/** Two ways in which text of a stranger becomes a script when a page fails to write it safely. */
const RUN = 'globalThis.planted = (globalThis.planted ?? 0) + 1';
const PLANTED = `<script>${RUN}</script><img src="/no-such-picture" alt="" onerror="${RUN}">`;

/** Opens a page with the planted scripts in it, and says how many of them ran. */
async function plant(page: Page, address: string, without?: string): Promise<unknown> {
  await page.route(address, async (route) => {
    const response = await route.fetch();
    const body = (await response.text()).replace('</body>', `${PLANTED}</body>`);
    const headers = Object.entries(response.headers()).filter(([name]) => name !== without);
    await route.fulfill({ response, body, headers: Object.fromEntries(headers) });
  });
  await open(page, address);
  return page.evaluate('globalThis.planted ?? 0');
}

for (const type of PAGE_TYPES) {
  test(`${type} runs its own scripts and no planted ones`, async ({ page }) => {
    const refused = watchRefusals(page);
    for (const address of Object.values(PAGES[type])) {
      expect(await plant(page, address)).toBe(0);
      // Any more would be something that the page itself needs.
      expect(refused.splice(0)).toHaveLength(2);
    }
  });
}

test('the same scripts would run without the content policy', async ({ page }) => {
  expect(await plant(page, PAGES.home.bg, 'content-security-policy')).toBe(2);
});
