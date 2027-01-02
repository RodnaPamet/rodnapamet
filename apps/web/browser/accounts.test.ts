import { text } from 'node:stream/consumers';
import { expect, type Page } from '@playwright/test';
import { ACCOUNT, DEVICES, LETTER, open, PAGES, test } from './site.ts';
import { answer, obstacles } from './tools.ts';

const EMAIL = 'rada@example.com';
const WORDS = 'три сини чаши';

const form = (page: Page, name: string) => page.getByRole('form', { name });

test('somebody signs up, follows the letter, and ends what is open elsewhere', async ({ page }) => {
  const wishes = await answer(page, 'POST', '/sign-ups', 202);
  await open(page, PAGES.home.bg);
  const signUp = form(page, 'Бъди');
  await signUp.getByLabel('Имейл').fill(EMAIL);
  await signUp.getByLabel('Тайна дума', { exact: true }).fill(WORDS);
  await signUp.getByLabel('Повтори тайната дума').fill(WORDS);
  await signUp.getByRole('button', { name: 'Напред' }).click();
  await expect(page.getByRole('main')).toContainText(`Писмото пътува към ${EMAIL}`);
  expect(wishes[0]?.postDataJSON()).toMatchObject({ email: EMAIL, language: 'bg' });
  expect(await obstacles(page)).toEqual([]);

  const proofs = await answer(page, 'POST', '/sign-ups/confirmations', 201);
  await open(page, PAGES.confirm.bg);
  const confirm = form(page, 'Потвърди адреса си');
  await confirm.getByLabel('Тайна дума').fill(WORDS);
  await confirm.getByRole('button').click();
  await expect(page).toHaveURL(PAGES.profile.bg);
  expect(proofs[0]?.postDataJSON()).toEqual({ token: 'a'.repeat(64), password: WORDS });

  const facts = await answer(page, 'POST', '/profile', 201, {
    outcome: 'filled_in',
    leavesAt: null,
  });
  const about = form(page, 'За теб');
  await about.getByLabel('Име').fill('Рада');
  await about.getByLabel('Ден').fill('4');
  await about.getByLabel('Месец').selectOption('май');
  await about.getByLabel('Година').fill('2010');
  expect(await obstacles(page)).toEqual([]);
  const profile = { name: 'Рада', grownUpOn: '2028-05-04' };
  await answer(page, 'GET', '/profile', 200, {
    profile,
    sessions: DEVICES,
    broughtOver: null,
    leavesAt: null,
    suspension: null,
    roles: [],
  });
  await about.getByLabel('Година').press('Enter');
  await expect(page.getByRole('main')).toContainText('Здравей, Рада!');
  await expect(page.getByRole('main')).toContainText('До 4 май 2028');
  expect(facts[0]?.postDataJSON()).toEqual({ name: 'Рада', bornOn: '2010-05-04' });
  expect(await obstacles(page)).toEqual([]);

  const names = await answer(page, 'PUT', '/profile/name', 200);
  await page.getByRole('button', { name: 'Смени името' }).click();
  const sheet = page.getByRole('dialog');
  await sheet.getByLabel('Име').fill('Рада Петрова');
  expect(await obstacles(page)).toEqual([]);
  await sheet.getByLabel('Име').press('Enter');
  await expect(page.getByRole('main')).toContainText('Здравей, Рада Петрова!');
  expect(names[0]?.postDataJSON()).toEqual({ name: 'Рада Петрова' });

  const ended = await answer(page, 'DELETE', '/sessions/*', 200);
  await page.getByRole('button', { name: 'Затвори: Safari, iPhone' }).click();
  await expect(page.getByRole('main').getByRole('listitem')).toHaveCount(1);
  expect(ended).toHaveLength(1);
  expect(await obstacles(page)).toEqual([]);

  // Nobody who comes next to this browser gets back to the used link.
  await page.goBack();
  await expect(page).not.toHaveURL(/#/u);
});

test('a member stops our team with one press, and not by opening the letter', async ({ page }) => {
  const objections = await answer(page, 'POST', '/recovery-objections', 200);
  await open(page, PAGES.stop.en);
  const stop = form(page, 'Stop the change').getByRole('button', { name: 'Stop the change' });
  await expect(stop).toBeEnabled();
  expect(objections).toHaveLength(0);
  await stop.click();
  await expect(page.getByRole('main').getByRole('status')).toContainText('We have stopped');
  expect(objections[0]?.postDataJSON()).toEqual({ token: 'a'.repeat(64) });
  expect(await obstacles(page)).toEqual([]);
});

test('the menu leads to the profile while somebody is signed in', async ({ page, isMobile }) => {
  await answer(page, 'POST', '/sessions', 201);
  await answer(page, 'DELETE', '/sessions/current', 200);
  const top = page.getByRole('banner');
  const inMenu = async (press: () => Promise<void>) => {
    if (isMobile) await top.locator('summary').click();
    await press();
  };

  await open(page, PAGES.home.en);
  const signIn = form(page, 'Sign in');
  await signIn.getByLabel('E-mail').fill(EMAIL);
  await signIn.getByLabel('Password').fill(WORDS);
  await signIn.getByRole('button', { name: 'Continue' }).click();
  await expect(page).toHaveURL(PAGES.profile.en);

  await open(page, PAGES.creed.en);
  await inMenu(() => top.getByRole('link', { name: 'Profile' }).click());
  await expect(page).toHaveURL(PAGES.profile.en);
  await inMenu(() => top.getByRole('button', { name: 'Sign out' }).click());
  await expect(page).toHaveURL(PAGES.home.en);
  await inMenu(() => expect(top.getByRole('link', { name: 'Sign in' })).toBeVisible());
});

test('somebody without an e-mail gets in with a telephone', async ({ page }) => {
  const calls = await answer(page, 'POST', '/phone-codes', 202);
  const codes = await answer(page, 'POST', '/phone-codes/confirmations', 201);
  await open(page, PAGES.home.bg);
  await page.getByRole('link', { name: 'Запиши се с телефона си' }).click();
  await expect(page).toHaveURL(PAGES.phone.bg);
  const phone = form(page, 'Вход с телефон');
  await phone.getByLabel('Мобилен телефон').fill('088 123 45 67');
  await phone.getByRole('button', { name: 'Напред' }).click();

  const code = phone.getByLabel('Код от съобщението');
  await expect(code).toBeFocused();
  expect(await obstacles(page)).toEqual([]);
  await code.fill('012345');
  await code.press('Enter');
  await expect(page).toHaveURL(PAGES.profile.bg);
  const { id } = calls[0]?.postDataJSON() as { id: string };
  expect(codes[0]?.postDataJSON()).toEqual({ id, code: '012345' });
});

test('somebody with a number that was used before says whose profile it is', async ({ page }) => {
  await answer(page, 'POST', '/phone-codes', 202);
  const path = '/phone-codes/confirmations';
  await answer(page, 'POST', path, 400, { error: { fields: ['body.isMine'] } });
  await open(page, PAGES.phone.bg);
  const phone = form(page, 'Вход с телефон');
  await phone.getByLabel('Мобилен телефон').fill('088 123 45 67');
  await phone.getByRole('button', { name: 'Напред' }).click();
  await phone.getByLabel('Код от съобщението').fill('012345');
  await phone.getByRole('button', { name: 'Напред' }).click();
  await expect(phone.getByText('Твой ли е този профил?')).toBeInViewport();
  expect(await obstacles(page)).toEqual([]);

  await answer(page, 'POST', path, 400, { error: { fields: ['body.name'] } });
  await phone.getByRole('button', { name: 'Да, моят е' }).click();
  const name = phone.getByLabel('С кое име е този профил?');
  await expect(name).toBeFocused();
  await name.fill('Мария');
  await name.press('Enter');
  await expect(phone.getByText('Профилът е с друго име')).toBeInViewport();
  expect(await obstacles(page)).toEqual([]);

  const codes = await answer(page, 'POST', path, 201);
  await name.fill('Ана Петрова');
  await name.press('Enter');
  await expect(page).toHaveURL(PAGES.profile.bg);
  expect(codes[0]?.postDataJSON()).toMatchObject({
    code: '012345',
    name: 'Ана Петрова',
    isMine: true,
  });
});

test('somebody comes back from Google, and gets in with the code from a letter', async ({
  page,
}) => {
  const visits = await answer(page, 'POST', '/provider-visits/confirmations', 200, {
    letter: LETTER,
  });
  const codes = await answer(page, 'POST', '/provider-visits/codes', 201);
  await open(page, PAGES.arrival.bg);
  const code = form(page, 'Вход с профил').getByLabel('Код от писмото');
  await expect(code).toBeFocused();
  await expect(page).toHaveURL('/vhod-s-profil');
  expect(await obstacles(page)).toEqual([]);
  await code.fill('012345');
  await code.press('Enter');
  await expect(page).toHaveURL(PAGES.profile.bg);
  expect(visits.map((visit) => visit.postDataJSON() as object)).toEqual([
    { code: '1', state: `google.bg.${'a'.repeat(43)}` },
  ]);
  expect(codes[0]?.postDataJSON()).toEqual({ id: LETTER.id, code: '012345' });
});

test('a visit to Google that was broken off can start again', async ({ page }) => {
  await open(page, '/vhod-s-profil');
  await expect(page.getByRole('alert').filter({ hasText: 'не стигна до края' })).toBeVisible();
  expect(await obstacles(page)).toEqual([]);
  await page.getByRole('main').getByRole('link', { name: 'Вход' }).click();
  await expect(form(page, 'Вход')).toBeInViewport();
});

test('somebody from the old site reads what is new, and finds their name', async ({ page }) => {
  await answer(page, 'GET', '/profile', 200, {
    profile: null,
    sessions: DEVICES,
    broughtOver: { name: 'Рада' },
    leavesAt: null,
    suspension: null,
    roles: [],
  });
  await open(page, PAGES.profile.bg);
  const what = page.getByRole('main').getByRole('link', { name: 'какво пазим за теб' });
  await expect(what).toHaveAttribute('href', PAGES['profile-data'].bg);
  await expect(form(page, 'За теб').getByLabel('Име')).toHaveValue('Рада');
  expect(await obstacles(page)).toEqual([]);
});

test('a wrong password is explained, and stays to be corrected', async ({ page }) => {
  await answer(page, 'POST', '/sessions', 401);
  await open(page, PAGES.home.bg);
  const signIn = form(page, 'Вход');
  await signIn.getByLabel('Имейл').fill(EMAIL);
  await signIn.getByLabel('Тайна дума').fill(WORDS);
  await signIn.getByLabel('Тайна дума').press('Enter');
  await expect(signIn.getByRole('alert')).toContainText('не са верни');
  await expect(signIn.getByLabel('Тайна дума')).toHaveValue(WORDS);
  expect(await obstacles(page)).toEqual([]);
});

test('a stranger has tried it too often, so the browser does a small task first', async ({
  page,
}) => {
  const sent: (string | undefined)[] = [];
  await page.route('/api/v1/sessions', (route, request) => {
    sent.push(request.headers()['task-answer']);
    const task = { challenge: 'c'.repeat(39), zeros: 16 };
    return sent.length === 1
      ? route.fulfill({ status: 428, json: { error: { code: 'task_required', task } } })
      : route.fulfill({ status: 401, json: {} });
  });
  await open(page, PAGES.home.bg);
  const signIn = form(page, 'Вход');
  await signIn.getByLabel('Имейл').fill(EMAIL);
  await signIn.getByLabel('Тайна дума').fill(WORDS);
  await signIn.getByLabel('Тайна дума').press('Enter');
  await expect(signIn.getByRole('alert')).toContainText('не са верни');
  expect(sent).toEqual([undefined, expect.stringMatching(/^c{39}\.\d+$/u)]);
});

test('a page for a letter that is opened without its link has no obstacles', async ({ page }) => {
  await open(page, '/nova-tayna-duma');
  await expect(page.getByRole('alert').filter({ hasText: 'връзката' })).toBeVisible();
  await expect(page.getByRole('main').getByRole('form')).toHaveCount(0);
  expect(await obstacles(page)).toEqual([]);
});

test('somebody changes their address with a code from the new one', async ({ page }) => {
  const wishes = await answer(page, 'POST', '/account/contact-codes', 202);
  const changes = await answer(page, 'PUT', '/account/contact', 200);
  await open(page, PAGES.profile.bg);
  await page.getByRole('main').getByRole('link', { name: 'Начини за вход' }).click();
  await expect(page).toHaveURL(PAGES.ways.bg);
  await expect(page.getByRole('main')).toContainText(ACCOUNT.email);
  await page.getByRole('button', { name: 'Смени: Имейл' }).click();
  const sheet = page.getByRole('dialog');
  await sheet.getByRole('textbox', { name: 'Имейл' }).fill('rada@example.net');
  expect(await obstacles(page)).toEqual([]);
  await sheet.getByRole('textbox', { name: 'Имейл' }).press('Enter');
  const code = sheet.getByLabel('Код от писмото');
  await expect(code).toBeFocused();
  await code.fill('012345');

  await answer(page, 'GET', '/account', 200, { ...ACCOUNT, email: 'rada@example.net' });
  await code.press('Enter');
  await expect(sheet).toBeHidden();
  await expect(page.getByRole('main')).toContainText('rada@example.net');
  await expect(page.getByRole('status').filter({ hasText: 'Вече влизаш' })).toBeVisible();
  const { id } = wishes[0]?.postDataJSON() as { id: string };
  expect(changes[0]?.postDataJSON()).toEqual({ id, code: '012345' });
  expect(await obstacles(page)).toEqual([]);
});

test('somebody turns on a second step and gets codes for a bad day', async ({ page }) => {
  const key = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  const recoveryCodes = Array.from({ length: 10 }, (_, one) => `AAAA-BBBB-CCCC-DDD${one}`);
  await answer(page, 'POST', '/account/authenticator', 201, {
    key,
    address: `otpauth://totp/RodnaPamet:rada?secret=${key}`,
    picture: { size: 41, path: 'M0 0h41v41h-41z' },
  });
  const figures = await answer(page, 'PUT', '/account/authenticator', 200, { recoveryCodes });
  await open(page, PAGES.ways.bg);
  await page.getByRole('button', { name: 'Включи: Втора стъпка' }).click();
  const sheet = page.getByRole('dialog');
  expect(await obstacles(page)).toEqual([]);
  await sheet.getByRole('button', { name: 'Напред' }).click();
  await expect(sheet.getByRole('img', { name: 'QR код' })).toBeVisible();
  await expect(sheet).toContainText('ABCD EFGH');
  expect(await obstacles(page)).toEqual([]);
  await sheet.getByLabel('Цифри от приложението').fill('012345');

  const secondStep = { since: '2026-12-22T07:00:00.000Z', recoveryCodesLeft: 10 };
  await answer(page, 'GET', '/account', 200, { ...ACCOUNT, secondStep });
  await sheet.getByRole('button', { name: 'Включи' }).click();
  await expect(sheet).toBeHidden();
  await expect(
    page.getByRole('heading', { name: 'Готово! Запази резервните си кодове' }),
  ).toBeFocused();
  await expect(page.getByRole('main')).toContainText('Включена на 22 декември 2026');
  for (const code of recoveryCodes) await expect(page.getByText(code)).toBeVisible();
  expect(figures[0]?.postDataJSON()).toEqual({ code: '012345' });
  expect(await obstacles(page)).toEqual([]);
});

test('a sign-in goes on with figures from an app', async ({ page }) => {
  const id = '0197a3c4-5b6d-7e8f-9a0b-1c2d3e4f5a6b';
  await answer(page, 'POST', '/sessions', 401, {
    error: { code: 'second_step', secondStep: { id } },
  });
  const figures = await answer(page, 'POST', '/sessions/second-steps', 201);
  await open(page, PAGES.home.bg);
  const signIn = form(page, 'Вход');
  await signIn.getByLabel('Имейл').fill(EMAIL);
  await signIn.getByLabel('Тайна дума').fill(WORDS);
  await signIn.getByLabel('Тайна дума').press('Enter');
  const field = form(page, 'Втора стъпка').getByLabel('Цифри от приложението');
  await expect(field).toBeFocused();
  expect(await obstacles(page)).toEqual([]);
  await field.fill('012345');
  await field.press('Enter');
  await expect(page).toHaveURL(PAGES.profile.bg);
  expect(figures[0]?.postDataJSON()).toEqual({ id, code: '012345' });
});

test('nothing can be changed long after the sign-in, before a new one', async ({ page }) => {
  await answer(page, 'GET', '/account', 200, { ...ACCOUNT, canChangeUntil: null });
  const ended = await answer(page, 'DELETE', '/sessions/current', 200);
  await open(page, PAGES.ways.en);
  await expect(page.getByRole('main')).toContainText(ACCOUNT.email);
  await expect(page.getByRole('main').getByRole('button')).toHaveCount(1);
  expect(await obstacles(page)).toEqual([]);
  await page.getByRole('button', { name: 'Sign in again' }).click();
  await expect(form(page, 'Sign in')).toBeInViewport();
  expect(ended).toHaveLength(1);
});

test('a member sees everything that we keep, and takes it along as a file', async ({ page }) => {
  const copy = {
    madeAt: '2026-12-22T22:30:00.000Z',
    sections: [
      {
        name: 'member',
        title: 'Profile',
        more: false,
        entries: [
          [{ name: 'member.email', title: 'E-mail', value: ACCOUNT.email, text: ACCOUNT.email }],
        ],
      },
    ],
  };
  const asked = await answer(page, 'POST', '/account/copy', 200, copy);
  await open(page, PAGES['own-data'].en);
  await page.getByRole('button', { name: 'Make a copy' }).click();
  await expect(page.locator(':focus')).toContainText('This is what we keep about you');
  expect(asked[0]?.postDataJSON()).toEqual({ language: 'en' });
  await expect(page.getByText(ACCOUNT.email)).toBeHidden();
  await page.getByText('Profile (1)').click();
  await expect(page.getByText(ACCOUNT.email)).toBeVisible();
  expect(await obstacles(page)).toEqual([]);

  const coming = page.waitForEvent('download');
  await page.getByRole('link', { name: 'Save as a file' }).click();
  const file = await coming;
  expect(file.suggestedFilename()).toBe('rodnapamet-2026-12-23.json');
  expect(JSON.parse(await text(await file.createReadStream()))).toEqual(copy);
});

test('somebody asks to be deleted, reads what it means, and thinks again', async ({ page }) => {
  const asked = await answer(page, 'POST', '/account/departure?items=stay', 200);
  const stayed = await answer(page, 'DELETE', '/account/departure', 200);
  await answer(page, 'GET', '/account', 200, { ...ACCOUNT, itemsThatMayStay: 3 });
  await open(page, PAGES['own-data'].en);
  await page.getByRole('button', { name: 'Delete my profile' }).click();
  const told = page.getByRole('main').getByRole('status');
  const dialog = page.getByRole('dialog', { name: 'Deleting your profile' });
  await expect(dialog).toContainText('in 14 days');
  expect(await obstacles(page)).toEqual([]);
  expect(asked).toEqual([]);

  await answer(page, 'GET', '/account', 200, { ...ACCOUNT, leavesAt: '2027-01-05T07:00:00.000Z' });
  await dialog.getByRole('radio', { name: 'Keep them in the archive' }).check();
  await dialog.getByRole('button', { name: 'Delete my profile' }).click();
  await expect(told).toContainText('On January 5, 2027 we will delete');
  await expect(page.locator(':focus')).toContainText('On January 5, 2027');
  expect(await obstacles(page)).toEqual([]);
  expect(asked).toHaveLength(1);

  await page.getByRole('button', { name: 'Keep my profile' }).click();
  await expect(told).toHaveText('Done. Your profile stays.');
  await expect(page.getByRole('button', { name: 'Delete my profile' })).toBeVisible();
  expect(stayed).toHaveLength(1);
});
