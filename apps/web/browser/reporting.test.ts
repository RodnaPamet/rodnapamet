import { expect } from '@playwright/test';
import { onKeyboard, onPhone } from './hands.ts';
import { open, PAGES, test } from './site.ts';
import { answer, obstacles } from './tools.ts';

test('a visitor says that somebody in a photograph is alive, and keeps the receipt', async ({
  page,
  isMobile,
}) => {
  const { goTo, press, choose } = isMobile ? onPhone : onKeyboard(page);
  const receipt = 'a'.repeat(64);
  const sent = { number: '3F2A-91BC', receipt, isHidden: true };
  const asked = await answer(page, 'POST', '/reports', 202, sent);
  await open(page, PAGES.photo.bg);
  await press(page.getByRole('link', { name: 'Съобщете за грешка или нередност' }));

  const form = page.getByRole('form', { name: 'Сигнал за тази страница' });
  await choose(form.getByRole('radio', { name: 'Човек в нея е жив' }));
  await goTo(form.getByLabel('Разкажете ни повече'));
  await page.keyboard.type('Второто момче отляво е дядо ми. Той е жив.');
  await goTo(form.getByRole('checkbox', { name: 'е вярно, доколкото знам' }));
  if (!isMobile) await page.keyboard.press('Space');
  expect(await obstacles(page)).toEqual([]);

  await press(form.getByRole('button', { name: 'Изпратете' }));
  await expect(page.getByText('Страницата вече не се вижда в архива')).toBeVisible();
  expect(asked[0]?.postDataJSON()).toMatchObject({ kind: 'alive', isTrue: true });
  expect(await obstacles(page)).toEqual([]);

  const opened = await answer(page, 'POST', '/reports/receipts', 200, {
    ...{ number: '3F2A-91BC', sentAt: '2026-12-22T08:00:00.000Z', kind: 'alive', isHidden: true },
  });
  await press(page.getByRole('link', { name: 'Сигнал 3F2A-91BC' }));
  await expect(page.getByRole('heading', { level: 1, name: 'Вашият сигнал' })).toBeVisible();
  await expect(page.getByText('22 декември 2026 г.')).toBeVisible();
  expect(opened[0]?.postDataJSON()).toEqual({ token: receipt });
  expect(await obstacles(page)).toEqual([]);
});
