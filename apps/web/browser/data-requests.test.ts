import { expect } from '@playwright/test';
import { open, PAGES, test } from './site.ts';
import { answer, obstacles } from './tools.ts';

test('somebody without a profile asks about the data of a person who has died', async ({
  page,
}) => {
  const asked = await answer(page, 'POST', '/data-requests', 202, { id: '' });
  await open(page, PAGES['data-request'].bg);
  const form = page.getByRole('form', { name: 'Искане за лични данни' });
  await form.getByLabel('Име', { exact: true }).fill('Вера');
  await form.getByLabel('Имейл').fill('vera@example.org');
  await form.getByLabel('За кого се отнася').selectOption('За починал човек');
  await form.getByLabel('Име на този човек').fill('Стоян Примеров');
  await form.getByLabel('Подробности').fill('Той ми беше дядо.');
  expect(await obstacles(page)).toEqual([]);

  await form.getByRole('button', { name: 'Изпрати' }).click();
  await expect(page.getByRole('main').getByRole('status')).toContainText('Изпратихме ти писмо');
  expect(asked[0]?.postDataJSON()).toMatchObject({
    subject: 'deceased',
    personName: 'Стоян Примеров',
    wish: 'copy',
  });
  expect(await obstacles(page)).toEqual([]);
});

test('the link in the letter hands the request over', async ({ page }) => {
  await answer(page, 'POST', '/data-requests/confirmations', 200, {
    number: '3F2A-91BC',
    answerBy: '2027-01-22',
  });
  await open(page, PAGES['confirm-request'].bg);
  await page.getByRole('button', { name: 'Потвърди' }).click();
  await expect(page.getByRole('main').getByRole('status')).toContainText(
    'Номерът му е 3F2A-91BC. Ще ти отговорим най-късно на 22 януари 2027 г.',
  );
  expect(await obstacles(page)).toEqual([]);
});
