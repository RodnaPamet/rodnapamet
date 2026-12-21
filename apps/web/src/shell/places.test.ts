import { describe, expect, it } from 'vitest';
import { REGION_SLUGS, isRegion } from '../regions.ts';
import { addressesFor, addressOf, type Place } from './places.ts';

const VIDIN: Place = { pathname: '/oblast/[slug]', params: { slug: 'vidin' } };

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

describe('regions', () => {
  it('are 28, with names that fit in an address', () => {
    expect(REGION_SLUGS).toHaveLength(28);
    expect(REGION_SLUGS.filter((slug) => !/^[a-z-]+$/u.test(slug))).toEqual([]);
  });

  it('are told apart from everything else', () => {
    expect(['vidin', 'atlantis', 'toString'].map(isRegion)).toEqual([true, false, false]);
  });
});
