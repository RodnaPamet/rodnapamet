// @vitest-environment jsdom
import { TEXT_SIZE_KEY } from '@rodnapamet/ui';
import { accessibilityProblems } from '@rodnapamet/ui/testing';
import { screen } from '@testing-library/react';
import { isHTTPAccessFallbackError } from 'next/dist/client/components/http-access-fallback/http-access-fallback';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as rest from '../app/[locale]/[...rest]/page.tsx';
import * as layout from '../app/[locale]/layout.tsx';
import NotFound from '../app/[locale]/not-found.tsx';
import * as region from '../app/[locale]/oblast/[slug]/page.tsx';
import * as home from '../app/[locale]/page.tsx';
import { routing } from '../src/i18n/routing.ts';
import { visit } from './root-params.ts';
import { show } from './show.tsx';

/** The address of a region, as Next passes it on. */
const at = (locale: string, slug: string) => ({
  params: Promise.resolve({ locale, slug }),
  searchParams: Promise.resolve({}),
});

/** The frame does not look at these: it asks for the language another way. */
const never = Promise.resolve({ locale: '' });

/** Next shows the page "not found" when it catches this error. */
const missing = (error: unknown) => isHTTPAccessFallbackError(error);

beforeEach(() => {
  vi.stubGlobal('matchMedia', () => ({ matches: true }));
});

describe('a visitor who can not see the page finds no obstacle', () => {
  it.each(routing.locales)('at home, in %s', async (locale) => {
    show(home.default(), locale);
    document.title = 'РоднаПамет';
    document.documentElement.lang = 'bg';
    expect(await accessibilityProblems(document.documentElement)).toEqual([]);
  });
});

describe('the frame of all pages', () => {
  it('is made in advance for every language', () => {
    expect(layout.generateStaticParams()).toEqual([{ locale: 'bg' }, { locale: 'en' }]);
  });

  it('names the language, and sets the size of the text before anything is drawn', async () => {
    visit('bg');
    const page = await layout.default({ params: never, children: 'Страница' });
    const html = renderToStaticMarkup(page);
    expect(html).toMatch(/^<html lang="bg">/u);
    expect(html.indexOf(TEXT_SIZE_KEY)).toBeGreaterThan(0);
    expect(html.indexOf(TEXT_SIZE_KEY)).toBeLessThan(html.indexOf('<body>Страница'));
  });

  it('describes the site to search engines', async () => {
    visit('en');
    const about = await layout.generateMetadata();
    expect(about.title).toEqual({ default: 'RodnaPamet', template: '%s | RodnaPamet' });
    expect(about.description).toMatch(/Bulgaria/u);
  });

  it('does not exist in a language that we do not have', async () => {
    visit('de');
    await expect(layout.default({ params: never, children: null })).rejects.toSatisfy(missing);
  });
});

it('home has the title of the first site', async () => {
  visit('bg');
  expect(await home.generateMetadata()).toMatchObject({
    title: { absolute: 'РоднаПамет - добре дошли!' },
    alternates: { canonical: '/' },
  });
});

describe('the page of a region', () => {
  it('is made in advance for all 28', () => {
    expect(region.generateStaticParams()).toHaveLength(28);
  });

  it('has its name as title and leads back to the map', async () => {
    visit('en');
    const vidin = at('en', 'vidin');
    expect(await region.generateMetadata(vidin)).toMatchObject({
      title: 'Vidin region',
      alternates: { canonical: '/en/region/vidin' },
    });
    show(await region.default(vidin), 'en');
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Vidin region');
    expect(screen.getByText('Back to the map').getAttribute('href')).toBe('/en#Video');
  });

  it('does not exist for other names', async () => {
    visit('bg');
    const other = at('bg', 'atlantis');
    await expect(region.default(other)).rejects.toSatisfy(missing);
    await expect(region.generateMetadata(other)).rejects.toSatisfy(missing);
  });
});

it('an unknown address gets our own page, which leads home', () => {
  expect(rest.default).toThrow(expect.toSatisfy(missing));
  show(<NotFound />);
  expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Няма такава страница');
  expect(screen.getByText('Към началото').getAttribute('href')).toBe('/');
});
