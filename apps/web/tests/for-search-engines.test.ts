import { expect, it } from 'vitest';
import robots from '../app/robots.ts';
import sitemap from '../app/sitemap.ts';

const pages = sitemap();
const addresses = pages.map(({ url }) => url);

it('lists every page once in each language', () => {
  // The home page, seven pages of text, the one for a telephone and 28 regions.
  expect(addresses).toHaveLength((1 + 7 + 1 + 28) * 2);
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
  ]) {
    expect(addresses).toContain(`https://www.rodnapamet.bg${address}`);
  }
});

it('names the same page in the other language, and only pages that are listed', () => {
  const vidin = {
    bg: 'https://www.rodnapamet.bg/oblast/vidin',
    en: 'https://www.rodnapamet.bg/en/region/vidin',
  };
  expect(pages.filter(({ url }) => url === vidin.bg || url === vidin.en)).toEqual([
    { url: vidin.bg, alternates: { languages: vidin } },
    { url: vidin.en, alternates: { languages: vidin } },
  ]);
  const others = pages.flatMap(({ alternates }) => Object.values(alternates?.languages ?? {}));
  expect(new Set(others)).toEqual(new Set(addresses));
});

it('lets them read everything but the interface for programs', () => {
  expect(robots()).toEqual({
    rules: { userAgent: '*', allow: '/', disallow: '/api/' },
    sitemap: 'https://www.rodnapamet.bg/sitemap.xml',
  });
});
