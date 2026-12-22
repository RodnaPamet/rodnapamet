// @vitest-environment jsdom
import { cleanup, screen, within } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { show } from '../../tests/show.tsx';
import type { Locale } from '../i18n/routing.ts';
import { Shell } from './Shell.tsx';
import { type Place, regionPage } from './site-map.ts';

afterEach(() => {
  vi.useRealTimers();
});

const frame = (locale: Locale, here: Place = regionPage('vidin')) =>
  show(
    <Shell here={here}>
      <p>Страница</p>
    </Shell>,
    locale,
  );

const links = (part: HTMLElement) =>
  within(part)
    .getAllByRole('link')
    .map((link) => [link.textContent, link.getAttribute('href')]);

it.each<[Locale, string[]]>([
  ['bg', ['English', '/en/region/vidin']],
  ['en', ['Български', '/oblast/vidin']],
])('leads from %s to the same page in the other language', (locale, other) => {
  frame(locale);
  expect(links(screen.getByRole('contentinfo')).at(-1)).toEqual(other);
  expect(links(screen.getByRole('banner'))).toContainEqual(other);
});

it('leads to the parts of the home page in the language of the reader', () => {
  frame('en');
  expect(links(screen.getByRole('contentinfo')).slice(0, 4)).toEqual([
    ['Collection', '/en#Video'],
    ['Celebration', '/en#Pedigree'],
    ['Community', '/en#Mission'],
    ['Sign in', '/en#Login'],
  ]);
});

it('leads to the creed on the home page from there, and to its own page from elsewhere', () => {
  frame('bg', '/');
  expect(links(screen.getByRole('banner'))).toContainEqual(['Верую', '/#About']);
  cleanup();
  frame('bg');
  expect(links(screen.getByRole('banner'))).toContainEqual(['Верую', '/veruyu']);
});

it.each<[Locale, string[]]>([
  ['bg', ['Лични данни', '/lichni-danni']],
  ['en', ['Personal data', '/en/privacy']],
])('says on every page in %s what happens with personal data', (locale, privacy) => {
  frame(locale);
  expect(links(screen.getByRole('contentinfo'))).toContainEqual(privacy);
});

it('lets the keyboard skip the menu', () => {
  frame('bg');
  const [first] = screen.getAllByRole('link');
  const target = first?.getAttribute('href')?.slice(1) ?? '';
  expect(document.getElementById(target)).toBe(screen.getByRole('main'));
  expect(screen.getByRole('main').textContent).toBe('Страница');
});

it('counts the years since the first site', () => {
  vi.useFakeTimers({ now: new Date('2031-05-24') });
  frame('bg');
  expect(screen.getByRole('contentinfo').textContent).toContain('© 2022-2031');
});
