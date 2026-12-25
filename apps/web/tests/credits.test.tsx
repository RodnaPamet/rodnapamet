// @vitest-environment jsdom
import { testDatabase } from '@rodnapamet/db/testing';
import { plantAreas } from '@rodnapamet/db/testing/planters';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { at, pages } from './area-pages.ts';
import { useDatabase } from './connect.ts';
import { show } from './show.tsx';

beforeEach(async () => {
  vi.resetModules();
  const database = await testDatabase();
  await plantAreas(database);
  useDatabase(database);
});

/** GeoNames asks for its name, a link, the licence and a word about changes, the institute for its name. */
const LINKS = [
  'https://www.nsi.bg',
  'https://www.geonames.org',
  'https://creativecommons.org/licenses/by/4.0/',
  'https://www.wikidata.org',
];

const page =
  (kind: keyof typeof pages, ...parts: string[]) =>
  async (locale: string): Promise<ReactNode> =>
    (await pages[kind]()).default(await at(locale, ...parts));

const SHOWING_PLACES: Readonly<Record<string, (locale: string) => Promise<ReactNode>>> = {
  'of a region': page('region', 'gabrovo'),
  'of a land': page('land', 'makedoniya'),
  'of a municipality': page('regionPart', 'gabrovo', 'tryavna'),
  'of a municipality abroad': page('landPart', 'makedoniya', 'ohrid'),
  'of a town': page('town', 'tryavna-11'),
  'of a village abroad': page('village', 'zagorichani-10001'),
  'for finding a place': async (locale) => {
    await at(locale);
    const { default: Page } = await import('../app/[locale]/mesta/page.tsx');
    return <Page />;
  },
  'for telling of a missing place': async (locale) => {
    await at(locale);
    const { default: Page } = await import('../app/[locale]/lipsva-myasto/page.tsx');
    return <Page />;
  },
};

describe.each(Object.entries(SHOWING_PLACES))('the page %s', (_, open) => {
  it.each([
    ['bg', 'с наши промени'],
    ['en', 'changed by us'],
  ] as const)('names everybody whose places it shows (%s)', async (locale, changed) => {
    show(await open(locale), locale);
    const main = document.querySelector('main');
    const links = Array.from(main?.querySelectorAll('a') ?? [], ({ href }) => href);
    expect(links).toEqual(expect.arrayContaining(LINKS.map((link) => new URL(link).href)));
    expect(main?.textContent).toContain(changed);
  });
});
