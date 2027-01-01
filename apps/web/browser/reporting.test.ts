import { expect } from '@playwright/test';
import { onKeyboard, onPhone } from './hands.ts';
import { open, PAGES, REPORT, REPORTS, test } from './site.ts';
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
    ...{ answers: [], objection: null, canObjectUntil: null },
  });
  await press(page.getByRole('link', { name: 'Сигнал 3F2A-91BC' }));
  await expect(page.getByRole('heading', { level: 1, name: 'Вашият сигнал' })).toBeVisible();
  await expect(page.getByText('22 декември 2026 г.')).toBeVisible();
  expect(opened[0]?.postDataJSON()).toEqual({ token: receipt });
  expect(await obstacles(page)).toEqual([]);
});

test('whoever reported reads our answer and says why it is wrong', async ({ page, isMobile }) => {
  const { goTo, press } = isMobile ? onPhone : onKeyboard(page);
  const token = 'a'.repeat(64);
  const objection = 'Тази мелница е в Белица. Там съм роден.';
  const sent = await answer(page, 'POST', '/reports/objections', 200, {
    ...{ ...REPORT, canObjectUntil: null },
    objection: { objectedAt: '2026-12-22T08:00:00.000Z', text: objection },
  });
  await open(page, PAGES.receipt.bg);
  await expect(page.getByText('Страницата остава, както е.')).toBeVisible();

  const form = page.getByRole('form', { name: 'Възражение' });
  await goTo(form.getByLabel('Защо не сте съгласни'));
  await page.keyboard.type(objection);
  await press(form.getByRole('button', { name: 'Изпратете' }));
  await expect(page.getByText('Получихме възражението ви.')).toBeVisible();
  expect(sent[0]?.postDataJSON()).toEqual({ token, objection });
  expect(await obstacles(page)).toEqual([]);
});

test('one of us reads a report and answers it', async ({ page, isMobile }) => {
  const { goTo, press } = isMobile ? onPhone : onKeyboard(page);
  const [, report] = REPORTS;
  const [id, number] = [report?.id ?? '', report?.number ?? ''];
  await answer(page, 'POST', `/staff/reports/${id}/openings`, 200, {
    ...{ ...report, language: 'bg', name: 'Вера Примерова', email: null, hidAt: null },
    ...{ explanation: 'Това не е Ковачевица.', answers: REPORT.answers, needsAnother: false },
    objection: { objectedAt: '2026-12-20T17:45:00.000Z', text: 'Мелницата е в Белица.' },
    outcomes: ['corrected', 'unfounded'],
  });
  const sent = await answer(page, 'POST', `/staff/reports/${id}/answer`, 200, {});
  await open(page, PAGES.reports.bg);
  await press(page.getByRole('button', { name: `Отвори сигнал ${number}` }));
  await expect(page.getByText('Мелницата е в Белица.')).toBeVisible();
  expect(await obstacles(page)).toEqual([]);

  const form = page.getByRole('form', { name: 'Отговори' });
  await form.getByLabel('Какво е направено').selectOption('corrected');
  await goTo(form.getByLabel('Защо'));
  await page.keyboard.type('Поправихме мястото.');
  await press(form.getByRole('button', { name: 'Изпрати отговора' }));
  await expect(page.getByText('Готово. Отговорът тръгна.')).toBeVisible();
  const said = { outcome: 'corrected', answer: 'Поправихме мястото.' };
  expect(sent[0]?.postDataJSON()).toEqual(said);
});
