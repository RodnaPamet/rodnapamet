// @vitest-environment jsdom
import { testDatabase, type TestDatabase } from '@rodnapamet/db/testing';
import { plantAreas } from '@rodnapamet/db/testing/planters';
import { accessibilityProblems } from '@rodnapamet/ui/testing';
import { cleanup, screen } from '@testing-library/react';
import { isHTTPAccessFallbackError } from 'next/dist/client/components/http-access-fallback/http-access-fallback';
import { NextRequest } from 'next/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { LAND_SLUGS } from '../src/regions.ts';
import { useDatabase } from './connect.ts';
import { show } from './show.tsx';

let database: TestDatabase;

/** The lists are kept, so every test starts with a server that has read none. */
beforeEach(async () => {
  vi.resetModules();
  database = await testDatabase();
  await plantAreas(database);
  useDatabase(database);
});

const pages = {
  region: () => import('../app/[locale]/oblast/[slug]/page.tsx'),
  land: () => import('../app/[locale]/zemya/[slug]/page.tsx'),
  regionPart: () => import('../app/[locale]/oblast/[slug]/[municipality]/page.tsx'),
  landPart: () => import('../app/[locale]/zemya/[slug]/[municipality]/page.tsx'),
};

/** The parts of an address, as Next passes them on. */
const at = async (locale: string, ...parts: readonly string[]) => {
  const { visit } = await import('./root-params.ts');
  visit(locale);
  const [slug = '', municipality = ''] = parts;
  return {
    params: Promise.resolve({ locale, slug, municipality }),
    searchParams: Promise.resolve({}),
  };
};

/** Everything that is written below the menu, line by line. */
const written = () =>
  [...document.querySelectorAll('main h1, main h2, main p, main li')].map(
    (each) => each.textContent,
  );

const linkOf = (name: string) => screen.getByRole('link', { name }).getAttribute('href');

describe('the page of a region', () => {
  it('lists its municipalities with the number of their places', async () => {
    const page = await pages.region();
    show(await page.default(await at('bg', 'gabrovo')));
    expect(written()).toEqual([
      'Област Габрово',
      '4 селища в 2 общини. Всяко от тях ще има свой архив: разкази, снимки, книги и родословия.',
      'Към картата на областите',
      'Общини',
      'Севлиево (0)',
      'Трявна (4)',
    ]);
    expect(linkOf('Трявна')).toBe('/oblast/gabrovo/tryavna');
    expect(linkOf('Към картата на областите')).toBe('/#Video');
  });

  it('has its name as title, in every language', async () => {
    const page = await pages.region();
    expect(await page.generateMetadata(await at('en', 'vidin'))).toMatchObject({
      title: 'Vidin region',
      alternates: { canonical: '/en/region/vidin' },
    });
  });
});

describe('the page of a land', () => {
  it('lists its municipalities by the country of today', async () => {
    const page = await pages.land();
    show(await page.default(await at('en', 'makedoniya')), 'en');
    expect(written()).toEqual([
      'Macedonia',
      expect.stringMatching(/^2 places beyond today's border, by their Bulgarian names\. /u),
      'Back to the map of the regions',
      'Today in Greece',
      'Kostur (1)',
      'Today in North Macedonia',
      'Ohrid (1)',
    ]);
    expect(linkOf('Kostur')).toBe('/en/land/makedoniya/kostur');
  });
});

describe('the page of a municipality', () => {
  it('lists its places by their kind, and last those that are no more', async () => {
    const page = await pages.regionPart();
    show(await page.default(await at('bg', 'gabrovo', 'tryavna')));
    expect(written()).toEqual([
      'Община Трявна',
      'Област Габрово',
      '4 селища. Всяко от тях ще има свой архив: разкази, снимки, книги и родословия.',
      'Град',
      'Трявна',
      'Село',
      'Белица',
      'Манастир',
      'Соколски манастир',
      'Някогашно селище',
      'Пустото',
    ]);
    expect(linkOf('Област Габрово')).toBe('/oblast/gabrovo');
  });

  it('says in its title where it is, because some names repeat', async () => {
    const page = await pages.landPart();
    const kostur = await at('bg', 'makedoniya', 'kostur');
    expect(await page.generateMetadata(kostur)).toMatchObject({
      title: 'Община Костур, Македония',
      alternates: { canonical: '/zemya/makedoniya/kostur' },
    });
  });
});

describe('the map', () => {
  it.each([
    ['region', '/map/still/region/gabrovo.svg', 'Карта: Област Габрово и селищата там', 'gabrovo'],
    // A municipality lies on the map of its region or land.
    [
      'regionPart',
      '/map/still/region/gabrovo.svg',
      'Карта: Област Габрово и селищата там',
      'gabrovo',
      'tryavna',
    ],
    ['land', '/map/still/land/makedoniya.svg', 'Карта: Македония и селищата там', 'makedoniya'],
    [
      'landPart',
      '/map/still/land/makedoniya.svg',
      'Карта: Македония и селищата там',
      'makedoniya',
      'ohrid',
    ],
  ] as const)('of the page "%s" is %s', async (kind, address, label, ...parts) => {
    const page = await pages[kind]();
    show(await page.default(await at('bg', ...parts)));
    expect(screen.getByRole('img', { name: label }).getAttribute('src')).toBe(address);
  });

  it('names everybody whose data it shows, with a link', async () => {
    const page = await pages.region();
    show(await page.default(await at('en', 'gabrovo')), 'en');
    const credits = document.querySelector('figcaption');
    expect(credits?.textContent).toMatch(/^Places and borders: .*, changed by us\. /u);
    const links = [...(credits?.querySelectorAll('a') ?? [])];
    expect(links.map((link) => [link.textContent, link.getAttribute('href')])).toEqual([
      ['National Statistical Institute', 'https://www.nsi.bg'],
      ['GeoNames', 'https://www.geonames.org'],
      ['CC BY 4.0', 'https://creativecommons.org/licenses/by/4.0/'],
      ['Wikidata', 'https://www.wikidata.org'],
      ['Natural Earth', 'https://www.naturalearthdata.com'],
    ]);
  });
});

describe('without obstacles for a visitor who can not see it', () => {
  it.each([
    ['region', 'gabrovo'],
    ['land', 'makedoniya'],
    ['regionPart', 'gabrovo', 'tryavna'],
    ['landPart', 'makedoniya', 'ohrid'],
  ] as const)('%s', async (kind, ...parts) => {
    const page = await pages[kind]();
    show(await page.default(await at('bg', ...parts)));
    document.title = 'РоднаПамет';
    document.documentElement.lang = 'bg';
    expect(await accessibilityProblems(document.documentElement)).toEqual([]);
    cleanup();
  });
});

it.each([
  ['region', 'atlantis'],
  ['region', 'makedoniya'],
  ['land', 'gabrovo'],
  ['regionPart', 'atlantis', 'tryavna'],
  ['regionPart', 'gabrovo', 'kostur'],
  ['landPart', 'gabrovo', 'tryavna'],
  ['landPart', 'makedoniya', 'tryavna'],
] as const)('there is no page of the kind "%s" for "%s"', async (kind, ...parts) => {
  const page = await pages[kind]();
  const props = await at('bg', ...parts);
  // Next shows the page "not found" when it catches this error.
  await expect(page.default(props)).rejects.toSatisfy(isHTTPAccessFallbackError);
  await expect(page.generateMetadata(props)).rejects.toSatisfy(isHTTPAccessFallbackError);
});

it('no page is made while the site is built, because there is no database then', async () => {
  for (const load of Object.values(pages)) {
    const page = await load();
    expect(page.generateStaticParams()).toEqual([]);
  }
});

describe('an address', () => {
  async function shown(path: string) {
    const { default: proxy } = await import('../proxy.ts');
    const answer = await proxy(new NextRequest(`https://example.test${path}`));
    return answer.headers.get('x-middleware-rewrite')?.replace('https://example.test', '');
  }

  it.each([
    ['/oblast/gabrovo/tryavna', '/bg/oblast/gabrovo/tryavna'],
    ['/en/land/makedoniya/ohrid', '/en/zemya/makedoniya/ohrid'],
    ['/oblast/gabrovo/kostur', '/bg/missing'],
    ['/en/land/makedoniya/tryavna', '/en/missing'],
  ])('%s shows %s', async (path, page) => {
    expect(await shown(path)).toBe(page);
  });

  it('is left to the page itself while the database does not answer', async () => {
    vi.stubEnv('APP_DATABASE_URL', 'postgresql://rodnapamet_app@127.0.0.1:1/nobody');
    expect(await shown('/oblast/gabrovo/tryavna')).toBe('/bg/oblast/gabrovo/tryavna');
  });
});

describe('the list for search engines', () => {
  const SITE = 'https://www.rodnapamet.bg';

  async function listed() {
    const { default: sitemap } = await import('../app/sitemap.ts');
    return sitemap();
  }

  it('has every page once in each language', async () => {
    const addresses = (await listed()).map(({ url }) => url);
    // The home page, eight pages of text, the one for a telephone, 28 regions with two
    // municipalities here and seven lands with two others.
    expect(addresses).toHaveLength((1 + 8 + 1 + 28 + 2 + LAND_SLUGS.length + 2) * 2);
    expect(new Set(addresses).size).toBe(addresses.length);
    for (const address of [
      '/',
      '/en',
      '/veruyu',
      '/en/privacy',
      '/pishi-ni',
      '/en/companions',
      '/oblast/vidin',
      '/en/region/ruse',
      '/zemya/besarabiya',
      '/oblast/gabrovo/tryavna',
      '/en/land/makedoniya/ohrid',
    ]) {
      expect(addresses).toContain(SITE + address);
    }
  });

  it('names the same page in the other language, and only pages that are listed', async () => {
    const entries = await listed();
    const tryavna = {
      bg: `${SITE}/oblast/gabrovo/tryavna`,
      en: `${SITE}/en/region/gabrovo/tryavna`,
    };
    expect(entries.filter(({ url }) => url === tryavna.bg || url === tryavna.en)).toEqual([
      { url: tryavna.bg, alternates: { languages: tryavna } },
      { url: tryavna.en, alternates: { languages: tryavna } },
    ]);
    const others = entries.flatMap(({ alternates }) => Object.values(alternates?.languages ?? {}));
    expect(new Set(others)).toEqual(new Set(entries.map(({ url }) => url)));
  });
});
