import { expect } from '@playwright/test';
import { CONSENTS, open, PAGES, test } from './site.ts';
import { answer, obstacles } from './tools.ts';

const EMAIL = 'rada@example.com';
const CODE = '123456789012';

test('somebody without an account asks for our news, agrees, and ends it with the code', async ({
  page,
}) => {
  const main = page.getByRole('main');
  const wishes = await answer(page, 'POST', '/news-readers', 202, { id: CONSENTS[0]?.id });
  await open(page, PAGES.home.bg);
  const news = page.getByRole('form', { name: 'Новини по имейл' });
  await news.getByRole('textbox').fill(EMAIL);
  expect(await obstacles(page)).toEqual([]);
  await news.getByRole('button').click();
  await expect(main).toContainText(EMAIL);
  expect(wishes[0]?.postDataJSON()).toMatchObject({ email: EMAIL, language: 'bg' });

  const joined = await answer(page, 'POST', '/news-readers/confirmations', 201);
  await open(page, PAGES['confirm-news'].bg);
  await main.getByRole('button', { name: 'Съгласие' }).click();
  await expect(main).toContainText('Готово, ще ти пишем.');
  expect(joined[0]?.postDataJSON()).toEqual({
    token: 'a'.repeat(64),
    textVersion: 1,
    language: 'bg',
  });
  expect(await obstacles(page)).toEqual([]);

  // The link in every letter with news.
  await answer(page, 'POST', '/consent-slips', 200, { language: 'bg', consents: CONSENTS });
  await open(page, `${PAGES.slip.bg}#${CODE}`);
  await expect(main.getByRole('listitem')).toHaveCount(2);
  await expect(page).toHaveURL(PAGES.slip.bg);
  expect(await obstacles(page)).toEqual([]);

  const ended = await answer(page, 'POST', '/consent-slips/withdrawals', 200);
  await main.getByRole('listitem').first().getByRole('button').click();
  const dialog = page.getByRole('dialog');
  expect(await obstacles(page)).toEqual([]);
  await dialog.getByRole('button', { name: 'Оттегли' }).click();
  await expect(main).toContainText('Съгласието е оттеглено.');
  await expect(main.getByRole('listitem')).toHaveCount(1);
  expect(ended[0]?.postDataJSON()).toEqual({ code: CODE, consent: CONSENTS[0]?.id });
});

test('a member finds their consents from the profile, and can leave the news', async ({ page }) => {
  const main = page.getByRole('main');
  await open(page, PAGES.profile.bg);
  await main.getByRole('link', { name: 'Съгласията ти и новините по имейл' }).click();
  await expect(main.getByRole('listitem')).toHaveCount(2);

  const ended = await answer(page, 'DELETE', '/consents/*', 200);
  await main.getByRole('listitem').first().getByRole('button').click();
  await page.getByRole('dialog').getByRole('button', { name: 'Оттегли' }).click();
  await expect(main).toContainText('Новини по имейл');
  await expect(main.getByRole('button', { name: 'Съгласие' })).toBeVisible();
  expect(ended).toHaveLength(1);
  expect(await obstacles(page)).toEqual([]);
});
