import { expect } from '@playwright/test';
import { routing } from '../src/i18n/routing.ts';
import { PATTERNS } from '../src/shell/site-map.ts';
import { open, PAGE_TYPES, PAGES, test } from './site.ts';
import { expectApprovedLook, usePlainCloth } from './tools.ts';

for (const type of PAGE_TYPES) {
  test(`${type} looks as it was approved`, async ({ page }) => {
    await usePlainCloth(page);
    await open(page, PAGES[type].bg);
    await expectApprovedLook(page, type);
  });
}

test('every type of page is looked at', () => {
  const known = Object.values(PAGES).map(({ bg }) =>
    bg
      .replace(/[?#].*/u, '')
      .replace(/(?<=^\/(?:oblast|zemya)\/)[^/]+/u, '[slug]')
      .replace(/(?<=\[slug\]\/).+/u, '[municipality]')
      .replace(/(?<=^\/(?:grad|selo)\/).+/u, '[settlement]')
      .replace(/(?<=^\/arhiv\/).+/u, '[item]'),
  );
  // The same page as that of a municipality in Bulgaria.
  known.push('/zemya/[slug]/[municipality]');
  // patterns.test.ts looks at the samples, which visitors never see.
  expect([...known, ...PATTERNS]).toEqual(expect.arrayContaining(Object.keys(routing.pathnames)));
});

test('cloth and paper look as they were approved', async ({ page }) => {
  await open(page, PAGES.home.bg);
  const stripe = page.locator('#About');
  await stripe.evaluate((element) => {
    // The stripe begins on a whole pixel, whatever stands above it. The browser draws the grain of
    // the paper a little differently in between.
    const top = element.getBoundingClientRect().top + window.scrollY;
    document.body.style.paddingTop = `${Math.ceil(top) - top}px`;
    element.scrollIntoView({ block: 'center', behavior: 'instant' });
  });
  const middle = await stripe.boundingBox();
  if (!middle) throw new Error('The stripe is not on the page.');
  await expect(page).toHaveScreenshot('cloth.png', {
    clip: { x: 0, y: middle.y - 100, width: 400, height: 400 },
  });
});
