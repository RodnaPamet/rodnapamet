import { expect } from '@playwright/test';
import { open, PAGES, test } from './site.ts';
import {
  countDownloads,
  expectApprovedLook,
  obstacles,
  overBudget,
  usePlainCloth,
} from './tools.ts';

/** A check that has never failed proves nothing. Here each one gets a page with a planted fault. */
test.describe('a planted fault is noticed', () => {
  test('when one word changes its colour', async ({ page }) => {
    // With another setting the comparison below would replace the approved picture by the faulty one.
    expect(test.info().config.updateSnapshots).toBe('none');
    await usePlainCloth(page);
    await open(page, PAGES.region.bg);
    await page
      .getByRole('main')
      .getByRole('link')
      .evaluate((link) => {
        link.style.color = 'black';
      });
    await expect(expectApprovedLook(page, 'region')).rejects.toThrow('pixels');
  });

  test('when a field loses its label', async ({ page }) => {
    await open(page, PAGES.home.bg);
    await page
      .getByLabel('Имейл')
      .first()
      .evaluate((field: HTMLInputElement) => {
        for (const label of field.labels ?? []) label.remove();
      });
    expect((await obstacles(page)).map((line) => line.split(' ')[0])).toEqual(['label']);
  });

  test('when a page downloads too much', async ({ page }) => {
    await page.route('**/mark.*.webp', (route) =>
      route.fulfill({ contentType: 'image/webp', body: 'x'.repeat(400_000) }),
    );
    const downloads = countDownloads(page);
    await open(page, PAGES.region.bg);
    expect(overBudget('region', await downloads())).toEqual([
      expect.stringMatching(/^image: \d+\.\d kB, and \d+ kB is the most$/u),
    ]);
  });
});
