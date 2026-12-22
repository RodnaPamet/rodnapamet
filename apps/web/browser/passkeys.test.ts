import type { NewPasskey, PasskeyAnswer, PasskeyWish } from '@rodnapamet/contracts';
import { PASSKEY_MINUTES } from '@rodnapamet/domain';
import { passkeySite, readMade, readShown } from '@rodnapamet/core/testing';
import { expect, type Page } from '@playwright/test';
import { SITE } from './servers.ts';
import { ACCOUNT, open, PAGES, test } from './site.ts';
import { answer, obstacles } from './tools.ts';

/** A passkey belongs to a name, so it can not belong to 127.0.0.1. */
const HERE = SITE.url.replace('127.0.0.1', 'localhost');
const { id: rpId } = passkeySite(HERE);
const OURS = { id: rpId, origin: HERE };
const timeout = PASSKEY_MINUTES * 60_000;
const type = 'public-key';
const PASSKEY = {
  id: '0197a3c4-5b6d-7e8f-9a0b-1c2d3e4f5a6b',
  device: 'Chrome, Windows',
  since: '2026-12-22T07:00:00.000Z',
  lastUsedAt: null,
};

test.use({ baseURL: HERE });

/** A reader in this browser. Its owner always puts the right finger on it. */
async function withReader(page: Page) {
  const browser = await page.context().newCDPSession(page);
  await browser.send('WebAuthn.enable');
  const { authenticatorId } = await browser.send('WebAuthn.addVirtualAuthenticator', {
    options: {
      protocol: 'ctap2',
      transport: 'internal',
      hasResidentKey: true,
      hasUserVerification: true,
      isUserVerified: true,
    },
  });
  return async () => {
    const { credentials } = await browser.send('WebAuthn.getCredentials', { authenticatorId });
    return credentials.length;
  };
}

/** What our server answers when it would like a passkey. */
const wish = (excluded: readonly string[] = []) =>
  ({
    rp: { id: rpId, name: 'RodnaPamet' },
    user: { id: 'cmFkYQ', name: ACCOUNT.email, displayName: ACCOUNT.email },
    challenge: 'bWFrZQ',
    pubKeyCredParams: [-8, -7, -257].map((alg) => ({ type, alg })),
    timeout,
    excludeCredentials: excluded.map((id) => ({ type, id })),
    authenticatorSelection: {
      residentKey: 'required',
      requireResidentKey: true,
      userVerification: 'required',
    },
    attestation: 'none',
  }) satisfies PasskeyWish;

test('somebody adds a passkey, gets in with it, and removes it', async ({ page }) => {
  const kept = await withReader(page);
  const main = page.getByRole('main');
  await answer(page, 'POST', '/account/passkey-challenges', 201, wish());
  const news = await answer(page, 'POST', '/account/passkeys', 201);
  await open(page, PAGES.ways.bg);
  await main.getByRole('link', { name: 'Добави: Ключове за достъп' }).click();
  await expect(page).toHaveURL(PAGES.passkeys.bg);
  await expect(main).toContainText('Още нямаш ключ за достъп');
  expect(await obstacles(page)).toEqual([]);

  await answer(page, 'GET', '/account', 200, { ...ACCOUNT, passkeys: [PASSKEY] });
  const add = main.getByRole('button', { name: 'Добави на това устройство' });
  await add.click();
  await expect(main.getByRole('listitem')).toContainText('Добавен на 22 декември 2026');
  await expect(page.getByRole('status').filter({ hasText: 'Готово' })).toBeVisible();
  const made = readMade(news[0]?.postDataJSON() as NewPasskey, OURS);
  expect(made?.challenge).toBe('bWFrZQ');
  expect(await obstacles(page)).toEqual([]);

  await answer(page, 'POST', '/account/passkey-challenges', 201, wish([String(made?.credential)]));
  await add.click();
  await expect(main.getByRole('alert')).toContainText('вече има ключ');
  expect(news).toHaveLength(1);
  expect(await kept()).toBe(1);

  const question = { challenge: 'c2hvdw', rpId, timeout, userVerification: 'required' };
  await answer(page, 'POST', '/passkey-challenges', 201, question);
  const answers = await answer(page, 'POST', '/sessions/passkeys', 201);
  await open(page, PAGES.home.bg);
  await main.getByRole('button', { name: 'Влез с ключ за достъп' }).click();
  await expect(page).toHaveURL(PAGES.profile.bg);
  const shown = answers[0]?.postDataJSON() as PasskeyAnswer;
  expect(shown.id).toBe(made?.credential);
  expect(readShown(shown, made?.publicKey ?? Buffer.of(), OURS)?.challenge).toBe('c2hvdw');

  await answer(page, 'DELETE', `/account/passkeys/${PASSKEY.id}`, 200);
  await open(page, PAGES.passkeys.bg);
  await main.getByRole('button', { name: /^Премахни/u }).click();
  const sheet = page.getByRole('dialog');
  await expect(sheet).toContainText('Изтрий го и от самото устройство');
  expect(await obstacles(page)).toEqual([]);
  await answer(page, 'GET', '/account', 200, ACCOUNT);
  await sheet.getByRole('button', { name: 'Премахни' }).click();
  await expect(sheet).toBeHidden();
  await expect(main).toContainText('Още нямаш ключ за достъп');

  // The device still has it and offers it, until it hears that nobody knows it here.
  await answer(page, 'POST', '/sessions/passkeys', 404);
  await open(page, PAGES.phone.bg);
  await main.getByRole('button', { name: 'Влез с ключ за достъп' }).click();
  await expect(main.getByRole('alert')).toContainText('Този ключ вече не важи');
  expect(await obstacles(page)).toEqual([]);
  expect(await kept()).toBe(0);
});
