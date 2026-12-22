import { expect } from '@playwright/test';
import { SITE, TEST_SITE } from './servers.ts';
import { open, test } from './site.ts';
import { expectApprovedLook, expectOnlyOwnScripts, obstacles, usePlainCloth } from './tools.ts';

/** The samples for new sections. Only a test site shows them, so they have no budget. */
const SAMPLES = {
  patterns: { bg: '/obraztsi', en: '/en/patterns' },
  village: { bg: '/obraztsi/selo', en: '/en/patterns/village' },
  'empty-village': { bg: '/obraztsi/prazno-selo', en: '/en/patterns/empty-village' },
  archive: { bg: '/obraztsi/arhiv', en: '/en/patterns/archive' },
  tree: { bg: '/obraztsi/darvo', en: '/en/patterns/tree' },
} as const;

test.use(TEST_SITE.visitor);

for (const [name, { bg, en }] of Object.entries(SAMPLES)) {
  test(`${name} looks as it was approved`, async ({ page }) => {
    await usePlainCloth(page);
    await open(page, bg);
    await expectApprovedLook(page, name);
  });

  test(`${name} has no obstacles and runs only its own scripts`, async ({ page }) => {
    for (const address of [bg, en]) {
      await expectOnlyOwnScripts(page, address);
      expect(await obstacles(page)).toEqual([]);
    }
  });
}

test('the name of a village stands right under its photo', async ({ page }) => {
  await open(page, SAMPLES.village.bg);
  const title = page.getByRole('heading', { level: 1 }).locator('..');
  const [top, end] = await title.evaluate((stripe) => [
    stripe.getBoundingClientRect().top,
    stripe.previousElementSibling?.getBoundingClientRect().bottom,
  ]);
  expect(top).toBe(end);
});

test('visitors do not find them', async ({ request }) => {
  for (const { bg, en } of Object.values(SAMPLES)) {
    for (const address of [bg, en]) {
      expect((await request.get(SITE.url + address)).status()).toBe(404);
    }
  }
});

test('a dialog keeps the keyboard until Escape, and gives it back', async ({ page }) => {
  await open(page, SAMPLES.tree.bg);
  const button = page.getByRole('button', { name: 'Добавете роднина' });
  await button.press('Enter');
  const dialog = page.getByRole('dialog', { name: 'Нов роднина' });
  await expect(dialog).toBeVisible();
  expect(await obstacles(page)).toEqual([]);

  for (let step = 0; step < 12; step += 1) {
    await page.keyboard.press('Tab');
    const isInside = await dialog.evaluate(
      (element) =>
        element.contains(document.activeElement) ||
        // After the last field comes the browser itself, and then the first one again.
        document.activeElement === document.body,
    );
    expect(isInside).toBe(true);
  }

  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(button).toBeFocused();
});

test('pictures open on the whole screen and follow the arrow keys', async ({ page }) => {
  await open(page, SAMPLES.archive.bg);
  const button = page.getByRole('button', { name: 'Разгледайте: Лице' });
  await button.press('Enter');
  await expect(page.getByRole('dialog', { name: 'Лице' })).toBeVisible();
  expect(await obstacles(page)).toEqual([]);

  await page.keyboard.press('ArrowRight');
  await expect(page.getByRole('dialog', { name: 'Улицата днес' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toBeHidden();
  await expect(button).toBeFocused();
});
