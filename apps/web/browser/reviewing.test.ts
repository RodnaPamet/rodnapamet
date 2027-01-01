import { expect, type Page } from '@playwright/test';
import type { OpenedReview } from '@rodnapamet/contracts';
import { ID, PHOTO, TALK, WAITING } from '../tests/reviewed.ts';
import { onKeyboard, onPhone } from './hands.ts';
import { open, PAGES, test } from './site.ts';
import { piece, silence } from './sound.ts';
import { obstacles } from './tools.ts';

const PICTURE = '<svg xmlns="http://www.w3.org/2000/svg" width="300" height="200"/>';

/** Takes the place of our server, where one thing waits until somebody has decided about it. */
async function desk(page: Page, review: OpenedReview) {
  const { title, kind } = review.facts;
  const decisions: unknown[] = [];
  const sound = silence();
  await page.route('/api/v1/staff/reviews?*', (route) => {
    const items = decisions.length > 0 ? [] : [{ ...WAITING, title, kind }];
    return route.fulfill({ json: { items, next: null } });
  });
  await page.route(`/api/v1/staff/reviews/${ID}**`, (route, request) => {
    const what = new URL(request.url()).pathname.split('/').slice(6).join('/');
    if (/views\/(?:whole|sound)$/u.test(what) && kind === 'audio') {
      return route.fulfill(piece(sound, request.headers()['range']));
    }
    if (what.includes('/views/')) {
      return route.fulfill({ contentType: 'image/svg+xml', body: PICTURE });
    }
    if (what === 'decision') decisions.push(request.postDataJSON());
    if (what === 'taking') return route.fulfill({ json: { until: review.until } });
    if (what.includes('/pages/')) {
      return route.fulfill({ json: { text: '[00:20] Сговор и търпение.', isChecked: false } });
    }
    return route.fulfill({ json: what === '' ? review : {} });
  });
  return decisions;
}

/** Step 5.7 of the roadmap: with a keyboard only, and on a phone. */
test('one of us sends a photograph back and says why', async ({ page, isMobile }) => {
  const { goTo, press, choose } = isMobile ? onPhone : onKeyboard(page);
  const decisions = await desk(page, PHOTO);
  const main = page.getByRole('main');

  await open(page, PAGES.review.bg);
  await press(main.getByRole('button', { name: 'Отвори „Жътва край реката“' }));
  await expect(main.getByText('Какво е разказано')).toBeVisible();
  expect(await obstacles(page)).toEqual([]);

  // A reviewer has to see it as closely as everybody will.
  await press(main.getByRole('button', { name: 'Разгледай: Снимка 1 от 2' }));
  const closer = page.getByRole('dialog');
  await expect(closer.locator('img').first()).toBeVisible();
  expect(await obstacles(page)).toEqual([]);
  await page.keyboard.press('Escape');

  await choose(main.getByLabel(/^Вижда се или е назован човек/u));
  await goTo(main.getByLabel(/^Какво да направи/u));
  await page.keyboard.type('Закрий лицето на жената вляво.');
  await press(main.getByRole('button', { name: 'Върни го' }));

  await expect(main.getByText('Нищо не чака преглед.')).toBeVisible();
  await expect(page.getByText('Върнато е.')).toBeVisible();
  expect(decisions).toEqual([
    {
      ...{ decision: 'send_back', reasons: ['living_person'] },
      words: 'Закрий лицето на жената вляво.',
    },
  ]);
  expect(await obstacles(page)).toEqual([]);
});

test('one of us hears how somebody agrees before everybody hears them', async ({
  page,
  isMobile,
}) => {
  const { press } = isMobile ? onPhone : onKeyboard(page);
  const decisions = await desk(page, TALK);
  const main = page.getByRole('main');

  await open(page, PAGES.review.bg);
  await press(main.getByRole('button', { name: 'Отвори „Разговор с баба Донка“' }));
  const whole = page.locator('audio[src$="/whole"]');
  await press(main.getByRole('button', { name: /^Чуй съгласието: баба Донка/u }));
  await expect
    .poll(() => whole.evaluate((sound: HTMLAudioElement) => sound.currentTime))
    .toBeGreaterThanOrEqual(7);
  expect(await obstacles(page)).toEqual([]);

  const question = main.getByRole('group', {
    name: 'Отбележи това, което наистина е направено:',
  });
  for (const check of await question.getByRole('checkbox').all()) {
    if (isMobile) await check.tap();
    else {
      await onKeyboard(page).goTo(check);
      await page.keyboard.press('Space');
    }
  }
  await press(main.getByRole('button', { name: 'Публикувай' }));
  await expect(page.getByText('Публикувано е.')).toBeVisible();
  expect(decisions).toEqual([{ decision: 'publish', checked: TALK.checks }]);
});
