import { expect, type Page } from '@playwright/test';
import { TEST_SITE } from './servers.ts';
import { open, PAGE_TYPES, PAGES, SAMPLES, test, type PageType } from './site.ts';
import { unreadable } from './tools.ts';

/** Where a page has the least room. The second is a small laptop whose owner made everything twice as large. */
const WINDOWS = [
  { width: 320, height: 568 },
  { width: 640, height: 360 },
];

/** The longest word in the constitution of Bulgaria. No name of a person or a place is longer. */
const LONG = 'Непротивоконституционствувателствувайте';

/** Looks at a page in each window, first as it comes and then with our own large text. */
async function troubles(page: Page): Promise<string[]> {
  const found = [];
  for (const text of ['normal', 'large']) {
    if (text === 'large')
      await page.evaluate(() => {
        document.documentElement.setAttribute('data-text', 'large');
      });
    for (const window of WINDOWS) {
      await page.setViewportSize(window);
      const lines = await unreadable(page, window.width);
      found.push(...lines.map((line) => `${window.width} wide, ${text} text: ${line}`));
    }
  }
  return found;
}

for (const type of PAGE_TYPES) {
  test(`${type} can be read whole on a narrow screen and at 200%`, async ({ page }) => {
    for (const address of Object.values(PAGES[type])) {
      await open(page, address);
      expect(await troubles(page), address).toEqual([]);
    }
  });
}

test.describe('with a very long name', () => {
  test.use(TEST_SITE.visitor);

  for (const [name, { bg: address }] of Object.entries({ ...PAGES, ...SAMPLES })) {
    test(`${name} can still be read whole`, async ({ page }) => {
      await open(page, address);
      await page.getByRole('main').evaluate((main, long) => {
        const texts = document.createTreeWalker(main, NodeFilter.SHOW_TEXT);
        while (texts.nextNode()) {
          const { currentNode: text } = texts;
          if (text.nodeValue?.trim()) text.nodeValue = long;
        }
      }, LONG);
      expect(await troubles(page)).toEqual([]);
    });
  }
});

/** The words and the links that a reader of this page gets. */
async function contentOf(page: Page, address: string) {
  await page.goto(address);
  const main = page.getByRole('main');
  // The only things that may be there for readers without JavaScript alone.
  const advice = await main.locator('noscript').allInnerTexts();
  const text = advice.reduce((rest, line) => rest.replace(line, ''), await main.innerText());
  const links = page.locator('a').evaluateAll((all) => all.map((link) => link.outerHTML));
  return { lines: text.split('\n').filter(Boolean), links: await links };
}

/**
 * A page learns only from its script whether this browser has passkeys, and then takes their button
 * away if it has none. The WebKit that runs our tests has none, Safari has them.
 */
function teachPasskeys() {
  const known = { parseRequestOptionsFromJSON: () => undefined };
  Object.assign(window, { PublicKeyCredential: known });
}

test.describe('without JavaScript', () => {
  test.use({ javaScriptEnabled: false });

  // These ask our server about their reader once they are open, so here they have less to say.
  const personal: readonly PageType[] = [
    'care',
    'receipt',
    'archive-search',
    'archive-found',
    'profile',
    'ways',
    'passkeys',
    'consents',
    'own-items',
    'shared-item',
    'notifications',
    'own-data',
    'team',
    'record',
    'correction',
    'corrections',
    'text',
    'stewardship',
    'missing-place',
    'contribute',
    'tell',
    'interview',
    'review',
    'reports',
    'deaths',
    'requests',
    'recoveries',
    'callers',
    'applications',
    'missing-places',
    'arrival',
  ];
  for (const type of PAGE_TYPES.filter((type) => !personal.includes(type))) {
    test(`${type} says the same and leads to the same places`, async ({ page, browser }) => {
      const visitor = await browser.newPage({ javaScriptEnabled: true });
      await visitor.addInitScript(teachPasskeys);
      const expected = await contentOf(visitor, PAGES[type].bg);
      await visitor.close();
      expect(await contentOf(page, PAGES[type].bg)).toEqual(expected);
    });
  }

  test('a sentence that is missing without it is noticed', async ({ page, browser }) => {
    const sentence = 'Към картата на областите';
    const visitor = await browser.newPage({ javaScriptEnabled: true });
    const { lines } = await contentOf(visitor, PAGES.region.bg);
    await visitor.close();
    await page.route(PAGES.region.bg, async (route) => {
      const response = await route.fetch();
      await route.fulfill({ response, body: (await response.text()).replaceAll(sentence, '') });
    });
    const without = await contentOf(page, PAGES.region.bg);
    expect(lines).toContain(sentence);
    expect(without.lines).toEqual(lines.filter((line) => line !== sentence));
  });

  test('the menu of a phone opens', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 568 });
    await page.goto(PAGES.contact.bg);
    const link = page.getByRole('banner').getByRole('link', { name: 'Верую' });
    await expect(link).toBeHidden();
    await page.getByRole('banner').getByText('Разбор').click();
    await link.click();
    await expect(page).toHaveURL(PAGES.creed.bg);
  });

  const forms = [
    'contact',
    'data-request',
    'phone',
    'reminder',
    'confirm',
    'new-password',
    'stop',
    'confirm-news',
    'confirm-request',
    'slip',
  ] as const;
  for (const type of [...forms, ...personal]) {
    test(`${type} says that it needs JavaScript, and where to write instead`, async ({ page }) => {
      await page.goto(PAGES[type].bg);
      const words = await page.getByRole('main').innerText();
      expect(words).toContain('JavaScript');
      expect(words).toContain('dom@rodnapamet.bg');
    });
  }
});
