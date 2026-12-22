// @vitest-environment jsdom
import { fireEvent, screen, within } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import { show } from '../../tests/show.tsx';
import { routing } from '../i18n/routing.ts';
import { Home } from './Home.tsx';

beforeEach(() => {
  vi.stubGlobal('matchMedia', () => ({ matches: true }));
});

it.each(routing.locales)('has the parts of the first site in the same order, in %s', (locale) => {
  const { container } = show(<Home />, locale);
  const stripes = [...container.querySelectorAll('[id]:has(> h2)')];
  expect(stripes.map(({ id }) => id)).toEqual(
    'Video Pedigree About Team Supporters Mission Login Register App'.split(' '),
  );
  expect(stripes.map(({ textContent }) => textContent)).toMatchSnapshot();
});

it('shows one film about what we collect', () => {
  show(<Home />);
  const film = screen.getByLabelText('Филм за РоднаПамет');
  const types = [...film.querySelectorAll('source')].map(({ type }) => type);
  expect(types).toEqual(['video/mp4', 'video/webm']);
});

it('leads to all 28 regions, in the order of the alphabet', () => {
  show(<Home />, 'en');
  const map = screen.getByRole('group', { name: 'Map of the regions of Bulgaria' });
  const links = within(map).getAllByRole('link');
  expect(links).toHaveLength(28);
  expect(links[0]?.getAttribute('href')).toBe('/en/region/blagoevgrad');
  const names = links.map((link) => link.getAttribute('aria-label') ?? '');
  expect(names).toEqual(names.toSorted((a, b) => a.localeCompare(b, 'en')));
});

it('has the ways in below their stripes, as before', () => {
  show(<Home />);
  const fields = (name: string) =>
    [...screen.getByRole('form', { name }).querySelectorAll('input')].map(({ name }) => name);
  expect(fields('Вход')).toEqual(['email', 'password']);
  expect(fields('Бъди')).toEqual(['email', 'password', 'repeat']);
});

it('leads whoever is signed in to their profile', () => {
  localStorage.setItem('signed-in', 'yes');
  show(<Home />, 'en');
  expect(screen.getByText('Open your profile').getAttribute('href')).toBe('/en/my-profile');
  localStorage.clear();
  fireEvent(window, new StorageEvent('storage'));
  expect(screen.queryByText('Open your profile')).toBeNull();
});

it('leads those who want to help to our own pages', () => {
  show(<Home />, 'en');
  const parchment = (stripe: string) =>
    within(document.getElementById(stripe)?.nextElementSibling as HTMLElement);
  const links = (stripe: string) =>
    parchment(stripe)
      .getAllByRole('link')
      .map((link) => link.getAttribute('href'));
  expect(links('Team')).toEqual(['/en/write-to-us']);
  expect(links('Supporters')).toEqual(['/en/companions']);
});

it('leads those without an e-mail to the page for a telephone', () => {
  show(<Home />, 'en');
  for (const name of ['Sign in by phone', 'Join with your phone']) {
    expect(screen.getByRole('link', { name }).getAttribute('href')).toBe('/en/sign-in-by-phone');
  }
});

it('leads those who forgot their password to the reminder', () => {
  show(<Home />, 'en');
  expect(screen.getByText('Forgotten password?').getAttribute('href')).toBe(
    '/en/forgotten-password',
  );
});
