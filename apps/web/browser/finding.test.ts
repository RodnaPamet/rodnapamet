import { expect } from '@playwright/test';
import { open, PAGES, test } from './site.ts';
import { obstacles } from './tools.ts';

test('an old name typed on a keyboard leads to the page of the town', async ({ page }) => {
  await open(page, PAGES.home.bg);
  await page.getByRole('link', { name: 'Намери своето село или град по име' }).click();
  await expect(page).toHaveURL(PAGES.places.bg);
  const box = page.getByRole('combobox', { name: 'Село или град' });
  await expect(box).toBeEnabled();
  await box.pressSequentially('ferdinand');
  const found = page.getByRole('option', { name: 'Монтана' }).first();
  await expect(found).toContainText('по-рано Фердинанд, град, община Монтана, област Монтана');
  await box.press('ArrowDown');
  await expect(found).toHaveAttribute('aria-selected', 'true');
  expect(await obstacles(page)).toEqual([]);
  await box.press('Enter');
  await expect(page).toHaveURL('/grad/montana-3058');
});

test('a finger chooses one of many places with the same name', async ({ page }) => {
  await open(page, PAGES.places.en);
  await page.getByRole('combobox', { name: 'Village or town' }).fill('izgrev burgas');
  await page.getByText('village, Tsarevo municipality, Burgas region').click();
  await expect(page).toHaveURL(/^http:\/\/[^/]+\/en\/village\/izgrev-\d+$/u);
});

test('the lists lead on where JavaScript is off', async ({ browser }) => {
  const page = await browser.newPage({ javaScriptEnabled: false });
  await page.goto(PAGES.places.bg);
  expect(await page.getByRole('main').innerText()).toContain('само с включен JavaScript');
  await page.getByRole('link', { name: 'Габрово' }).click();
  await expect(page).toHaveURL(PAGES.region.bg);
  await page.close();
});
