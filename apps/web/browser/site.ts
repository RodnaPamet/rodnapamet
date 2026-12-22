import { expect, test as plain, type Page } from '@playwright/test';
import { MEDIA } from '../src/media.ts';

/** One page of each type. A page type that is new gets its approved pictures and its budget with it. */
export const PAGES = {
  home: { bg: '/', en: '/en' },
  creed: { bg: '/veruyu', en: '/en/creed' },
  contact: { bg: '/pishi-ni', en: '/en/write-to-us' },
  supporters: { bg: '/saratnitsi', en: '/en/companions' },
  privacy: { bg: '/lichni-danni', en: '/en/privacy' },
  reminder: { bg: '/zabravena-tayna-duma', en: '/en/forgotten-password' },
  region: { bg: '/oblast/gabrovo', en: '/en/region/gabrovo' },
  'not-found': { bg: '/nyama-takava-stranitsa', en: '/en/no-such-page' },
} as const;

export type PageType = keyof typeof PAGES;
export const PAGE_TYPES = Object.keys(PAGES) as PageType[];

/** The samples for new sections. Only a test site shows them, so they have no budget. */
export const SAMPLES = {
  patterns: { bg: '/obraztsi', en: '/en/patterns' },
  village: { bg: '/obraztsi/selo', en: '/en/patterns/village' },
  'empty-village': { bg: '/obraztsi/prazno-selo', en: '/en/patterns/empty-village' },
  archive: { bg: '/obraztsi/arhiv', en: '/en/patterns/archive' },
  tree: { bg: '/obraztsi/darvo', en: '/en/patterns/tree' },
} as const;

const PICTURES = [MEDIA.house, MEDIA.letters.wide, MEDIA.letters.tall];

/**
 * The site as a visitor gets it, with two differences: the time stands still, and nothing comes from
 * other servers. A plain area of the same size takes the place of each photograph.
 */
export const test = plain.extend({
  page: async ({ page, baseURL }, use) => {
    const mistakes: string[] = [];
    page.on('pageerror', ({ message }) => mistakes.push(message));
    await page.clock.setFixedTime('2026-12-22T09:00:00+02:00');
    await page.route(
      ({ origin }) => origin !== baseURL,
      (route) => route.abort(),
    );
    await page.route('**/_next/image?*', (route, request) =>
      route.fulfill({
        contentType: 'image/svg+xml',
        body: placeholder(new URL(request.url()).searchParams),
      }),
    );

    await use(page);
    expect(mistakes, 'errors in the scripts of the page').toEqual([]);
  },
});

function placeholder(asked: URLSearchParams): string {
  const { width, height } = PICTURES.find(({ src }) => src === asked.get('url')) ?? {
    width: 3,
    height: 2,
  };
  const wide = Number(asked.get('w'));
  return area(wide, (wide * height) / width, '#7a8a6a');
}

/** A picture of one colour. */
export const area = (width: number, height: number, colour: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><rect width="100%" height="100%" fill="${colour}"/></svg>`;

/** Opens a page and waits until everything that loads later is there, also far below. */
export async function open(page: Page, address: string): Promise<void> {
  await page.goto(address);
  await page.evaluate(async () => {
    for (const picture of document.images) picture.loading = 'eager';
    await Promise.all([
      document.fonts.ready,
      ...Array.from(document.images, (picture) => picture.decode().catch(() => undefined)),
    ]);
  });
}
