import { screen } from '@testing-library/react';

/** The pages that list places, and those of the places themselves. */
export const pages = {
  region: () => import('../app/[locale]/oblast/[slug]/page.tsx'),
  land: () => import('../app/[locale]/zemya/[slug]/page.tsx'),
  regionPart: () => import('../app/[locale]/oblast/[slug]/[municipality]/page.tsx'),
  landPart: () => import('../app/[locale]/zemya/[slug]/[municipality]/page.tsx'),
  town: () => import('../app/[locale]/grad/[settlement]/page.tsx'),
  village: () => import('../app/[locale]/selo/[settlement]/page.tsx'),
};

/** The parts of an address, as Next passes them on. */
export async function at(locale: string, ...parts: readonly string[]) {
  const { visit } = await import('./root-params.ts');
  visit(locale);
  const [first = '', municipality = ''] = parts;
  return {
    params: Promise.resolve({ locale, slug: first, settlement: first, municipality }),
    searchParams: Promise.resolve({}),
  };
}

/** Everything that is written below the menu, line by line. */
export const written = () =>
  [...document.querySelectorAll('main h1, main h2, main p, main li')].map(
    (each) => each.textContent,
  );

export const linkOf = (name: string) => screen.getByRole('link', { name }).getAttribute('href');
