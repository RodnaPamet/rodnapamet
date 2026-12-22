import { globSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { routing } from '../i18n/routing.ts';
import { REGION_SLUGS, isRegion } from '../regions.ts';
import { addressesFor, addressOf } from './places.ts';
import { MISSING_PAGE } from './missing.ts';
import { PLACES, regionPage } from './site-map.ts';

const VIDIN = regionPage('vidin');

describe('addresses', () => {
  it.each([
    ['/', 'bg', '/'],
    ['/', 'en', '/en'],
    [VIDIN, 'bg', '/oblast/vidin'],
    [VIDIN, 'en', '/en/region/vidin'],
  ] as const)('%j in %s is %s', (place, locale, address) => {
    expect(addressOf(place, locale)).toBe(address);
  });

  it('tell search engines about the other language', () => {
    const languages = { bg: '/oblast/vidin', en: '/en/region/vidin', 'x-default': '/oblast/vidin' };
    expect(addressesFor(VIDIN, 'bg')).toEqual({ canonical: '/oblast/vidin', languages });
    expect(addressesFor(VIDIN, 'en')).toEqual({ canonical: '/en/region/vidin', languages });
  });
});

describe('the list of pages', () => {
  const listed = new Set(
    PLACES.map((place) => (typeof place === 'string' ? place : place.pathname)),
  );

  it('has everything that has an address', () => {
    expect([...listed].toSorted()).toEqual(Object.keys(routing.pathnames).toSorted());
  });

  // proxy.ts answers for any other address, so a page that is not listed can not be opened.
  it('has everything that lies in the folder "app"', () => {
    const cwd = path.join(import.meta.dirname, '../../app/[locale]');
    const pages = globSync('**/page.tsx', { cwd }).map((file) => `/${path.dirname(file)}`);
    expect(pages.map((page) => page.replace('/.', '/')).toSorted()).toEqual(
      [...listed, MISSING_PAGE].toSorted(),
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
