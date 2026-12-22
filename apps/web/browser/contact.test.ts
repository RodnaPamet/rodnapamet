import { expect, type Page } from '@playwright/test';
import { open, PAGES, test } from './site.ts';
import { obstacles } from './tools.ts';

/** Answers in the place of our server, which has no database here. Gives back what was sent. */
async function answer(page: Page, status: number, body: object): Promise<() => unknown> {
  let sent: unknown;
  await page.route('/api/v1/contact-messages', async (route, request) => {
    sent = request.postDataJSON();
    await route.fulfill({ status, json: body });
  });
  await open(page, PAGES.contact.bg);
  await page.getByLabel('Име', { exact: true }).fill('Рада');
  await page.getByLabel('Имейл').fill('rada@example.com');
  await page.getByLabel('Съобщение').fill('Здравейте!');
  return () => sent;
}

const send = (page: Page) => page.getByRole('button', { name: 'Изпрати' }).click();

test('a message can be written and sent, and the page says that it arrived', async ({ page }) => {
  const sent = await answer(page, 202, { id: '0197a3c4-5b6d-7e8f-9a0b-1c2d3e4f5a6b' });
  await send(page);
  await expect(page.getByRole('status')).toHaveText('Благодарим ти! Съобщението ти е при нас.');
  expect(sent()).toMatchObject({ name: 'Рада', email: 'rada@example.com', language: 'bg' });
  expect(await obstacles(page)).toEqual([]);
});

test('mistakes are shown beside the fields, without new obstacles', async ({ page }) => {
  await answer(page, 400, { error: { code: 'invalid', fields: ['body.email'] } });
  await send(page);
  const email = page.getByLabel('Имейл');
  await expect(email).toBeFocused();
  await expect(email).toHaveAccessibleDescription(/Провери имейла/u);
  expect(await obstacles(page)).toEqual([]);
});

test('what was written stays when it does not arrive', async ({ page }) => {
  await answer(page, 500, {});
  await send(page);
  await expect(page.getByRole('alert').filter({ hasText: 'не тръгна' })).toBeVisible();
  await expect(page.getByLabel('Съобщение')).toHaveValue('Здравейте!');
  expect(await obstacles(page)).toEqual([]);
});

test('nobody meets the field that is there for programs', async ({ page }) => {
  await open(page, PAGES.contact.bg);
  const button = page.getByRole('button', { name: 'Изпрати' });
  // Until its script works the button is off, and the Tab key would pass it by.
  await expect(button).toBeEnabled();
  await page.getByLabel('Съобщение').focus();
  await page.keyboard.press('Tab');
  await expect(button).toBeFocused();
  await expect(page.getByLabel('Остави това поле празно')).toBeHidden();
});
