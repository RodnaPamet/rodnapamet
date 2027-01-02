import { globSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { routing } from '../i18n/routing.ts';
import { REGION_SLUGS, isRegion } from '../regions.ts';
import { addressesFor, addressOf } from './places.ts';
import { CLOSED_PAGE, MISSING_PAGE } from './missing.ts';
import {
  PATTERNS,
  PLACES,
  allOf,
  isPage,
  isPattern,
  itemPage,
  municipalityAt,
  municipalityPage,
  settlementAt,
  settlementPage,
  wholePage,
} from './site-map.ts';

const VIDIN = wholePage({ kind: 'region', slug: 'vidin' });
const VRATSA = municipalityPage({ whole: { kind: 'region', slug: 'vratsa' }, slug: 'vratsa' });
const MACEDONIA = { kind: 'land', slug: 'makedoniya' } as const;
const KUKUSH = municipalityPage({ whole: MACEDONIA, slug: 'kukush' });
const TRYAVNA = settlementPage({ id: '11', kind: 'town', nameLatin: 'Tryavna' });
const PHOTO = itemPage('0197a3c4-5b6d-7e8f-9a0b-1c2d3e4f5a80');
const RILA = settlementPage({ id: '3991', kind: 'monastery', nameLatin: 'Rilski manastir' });

describe('addresses', () => {
  it.each([
    ['/', 'bg', '/'],
    ['/', 'en', '/en'],
    [VIDIN, 'bg', '/oblast/vidin'],
    [VIDIN, 'en', '/en/region/vidin'],
    [KUKUSH, 'bg', '/zemya/makedoniya/kukush'],
    [KUKUSH, 'en', '/en/land/makedoniya/kukush'],
    [TRYAVNA, 'bg', '/grad/tryavna-11'],
    [TRYAVNA, 'en', '/en/town/tryavna-11'],
    // Whatever is not a town lies here, so that nobody has to know what a place is officially.
    [RILA, 'bg', '/selo/rilski-manastir-3991'],
    [RILA, 'en', '/en/village/rilski-manastir-3991'],
    [allOf('region'), 'bg', '/oblast'],
    [allOf('land'), 'en', '/en/land'],
  ] as const)('%j in %s is %s', (place, locale, address) => {
    expect(addressOf(place, locale)).toBe(address);
  });

  it('tell search engines about the other language', () => {
    const languages = { bg: '/oblast/vidin', en: '/en/region/vidin', 'x-default': '/oblast/vidin' };
    expect(addressesFor(VIDIN, 'bg')).toEqual({ canonical: '/oblast/vidin', languages });
    expect(addressesFor(VIDIN, 'en')).toEqual({ canonical: '/en/region/vidin', languages });
  });
});

describe('the lists of pages', () => {
  const listed = new Set(
    [...PLACES, VRATSA, KUKUSH, TRYAVNA, RILA, PHOTO, ...PATTERNS].map((place) =>
      typeof place === 'string' ? place : place.pathname,
    ),
  );

  it('have everything that has an address', () => {
    expect([...listed].toSorted()).toEqual(Object.keys(routing.pathnames).toSorted());
  });

  // proxy.ts answers for any other address, so a page that is not listed can not be opened.
  it('have everything that lies in the folder "app"', () => {
    const cwd = path.join(import.meta.dirname, '../../app/[locale]');
    const pages = globSync('**/page.tsx', { cwd }).map((file) => `/${path.dirname(file)}`);
    expect(pages.map((page) => page.replace('/.', '/')).toSorted()).toEqual(
      [...listed, MISSING_PAGE, CLOSED_PAGE].toSorted(),
    );
  });
});

describe('the page of a municipality', () => {
  it('is recognised by its folder', () => {
    expect(municipalityAt('/bg/zemya/makedoniya/kukush')).toEqual({
      whole: MACEDONIA,
      slug: 'kukush',
    });
    expect(municipalityAt('/en/oblast/vratsa/vratsa')?.whole).toEqual({
      kind: 'region',
      slug: 'vratsa',
    });
  });

  it.each([
    '/bg/oblast/makedoniya/kukush',
    '/bg/zemya/atlantis/kukush',
    '/bg/zemya/makedoniya',
    '/bg/zemya/makedoniya/kukush/selo',
    '/bg/veruyu',
  ])('does not lie in %s', (folder) => {
    expect(municipalityAt(folder)).toBeUndefined();
  });
});

describe('the page of a settlement', () => {
  it.each([
    ['/bg/selo/belitsa-12', '12'],
    ['/en/grad/tryavna-11', '11'],
    // Only the number counts, because names change.
    ['/bg/selo/kak-se-kazvashe-10001', '10001'],
    ['/bg/selo/-12', '12'],
    ['/bg/selo/12', '12'],
  ])('in %s has the number %s', (folder, id) => {
    expect(settlementAt(folder)).toBe(id);
  });

  it.each([
    '/bg/selo/belitsa',
    '/bg/selo/belitsa-12/arhiv',
    '/bg/selo',
    '/bg/oblast/belitsa-12',
    '/bg/selo/belitsa-12a',
  ])('does not lie in %s', (folder) => {
    expect(settlementAt(folder)).toBeUndefined();
  });
});

describe('the samples for new sections', () => {
  it('are not among the pages for visitors', () => {
    expect(PATTERNS.map((sample) => [isPage(`/bg${sample}`), isPattern(`/bg${sample}`)])).toEqual(
      PATTERNS.map(() => [false, true]),
    );
  });
});

describe('regions', () => {
  it('are 28, with names that fit in an address', () => {
    expect(REGION_SLUGS).toHaveLength(28);
    expect(REGION_SLUGS.filter((slug) => !/^[a-z-]+$/u.test(slug))).toEqual([]);
  });

  it('are told apart from everything else', () => {
    expect(['vidin', 'atlantis', 'toString'].map(isRegion)).toEqual([true, false, false]);
  });
});
