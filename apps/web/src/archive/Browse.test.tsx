// @vitest-environment jsdom
import type { ArchiveTotals } from '@rodnapamet/contracts';
import { accessibilityProblems } from '@rodnapamet/ui/testing';
import { render, screen } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import { addresses, answer, answers, startAfresh, unfold } from '../../tests/answers.ts';
import { rememberSignedIn } from '../accounts/signed-in.ts';
import { Browse } from './Browse.tsx';
import { searchWords } from './words.ts';

const words = searchWords('bg');
const { browse } = words;
const TOTALS = '/api/v1/archive/totals';

const show = () =>
  render(
    <Browse
      words={words}
      areas={[
        { id: 'gabrovo', name: 'Област Габрово' },
        { id: 'vidin', name: 'Област Видин' },
      ]}
      decades={[1900, 1910]}
      from={TOTALS}
    />,
  );
const few = (count: number) => ({ count, isMore: false });
const counted = (more: Partial<ArchiveTotals> = {}) =>
  answer(200, {
    ...{ areas: [], decades: [], kinds: [], forms: [] },
    ...more,
  } satisfies ArchiveTotals);
/** Each link with what stands beside it, and where it leads. */
const links = () =>
  screen
    .queryAllByRole('link')
    .map((link) => [link.closest('li')?.textContent, link.getAttribute('href')]);

beforeEach(startAfresh);

it('counts only once somebody wants to look around, and shows what there is', async () => {
  counted({
    areas: [{ id: 'GAB', slug: 'gabrovo', ...few(3) }],
    decades: [
      { from: 1700, ...few(1) },
      { from: 1910, count: 1000, isMore: true },
    ],
    kinds: [{ kind: 'photo', ...few(12) }],
    forms: [{ form: 'story', ...few(2) }],
  });
  const { container } = show();
  expect(addresses()).toEqual([]);
  expect(links()).toEqual([]);

  unfold(browse.areas);
  await screen.findByRole('link', { name: 'Област Габрово' });
  expect(links()).toEqual([
    ['Област Габрово (3)', '?area=gabrovo#results'],
    // Older than the years that the form offers.
    ['1700–1709 (1)', '?from=1700&to=1709#results'],
    ['1910–1919 (над 1000)', '?from=1910&to=1919#results'],
    ['Снимки (12)', '?kind=photo#results'],
    [`${words.forms.story} (2)`, '?form=story#results'],
  ]);
  unfold(browse.decades);
  expect(addresses()).toEqual([TOTALS]);
  expect(screen.queryByRole('status')).toBeNull();
  expect(await accessibilityProblems(container)).toEqual([]);
});

it('says so while our server counts', async () => {
  answers.mockReturnValueOnce(new Promise(() => undefined));
  show();
  unfold(browse.areas);
  expect((await screen.findAllByRole('status'))[0]?.textContent).toBe(words.loading);
  expect(links()).toEqual([]);
});

it('says so when there is nothing yet', async () => {
  counted({ kinds: [{ kind: 'map', ...few(1) }] });
  show();
  unfold(browse.decades);
  await screen.findByRole('link', { name: browse.kinds.map });
  // For the regions and for the decades.
  expect(screen.getAllByText(browse.nothing)).toHaveLength(2);
});

it('leads everywhere, but without numbers, when our server did not answer', async () => {
  answers.mockRejectedValueOnce(new Error('offline'));
  show();
  unfold(browse.areas);
  await screen.findByRole('link', { name: 'Област Видин' });
  expect(links()[1]).toEqual(['Област Видин', '?area=vidin#results']);
  const collections = Object.keys(browse.kinds).length + Object.keys(words.forms).length;
  expect(links()).toHaveLength(2 + 2 + collections);

  counted({ areas: [{ id: 'GAB', slug: 'gabrovo', ...few(3) }] });
  unfold(browse.collections);
  expect(await screen.findByText(/\(3\)/u)).toBeTruthy();
  expect(links()).toHaveLength(1);
});

it('notices that somebody is no longer signed in', async () => {
  rememberSignedIn(true);
  answer(401);
  show();
  unfold(browse.areas);
  await vi.waitFor(() => {
    expect(localStorage.length).toBe(0);
  });
});
