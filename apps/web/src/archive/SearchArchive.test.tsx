// @vitest-environment jsdom
import type { ArchiveFound, FoundInArchive } from '@rodnapamet/contracts';
import { accessibilityProblems, teachDialogs } from '@rodnapamet/ui/testing';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
import { beforeAll, beforeEach, expect, it, vi } from 'vitest';
import {
  addresses,
  alert,
  answer,
  answers,
  fill,
  press,
  startAfresh,
} from '../../tests/answers.ts';
import { pageAfterSignIn } from '../accounts/came-from.ts';
import { rememberSignedIn } from '../accounts/signed-in.ts';
import { pickerWords } from '../places/picker-words.ts';
import { SearchArchive } from './SearchArchive.tsx';
import { searchWords } from './words.ts';

const words = searchWords('bg');
const ITEMS = '/api/v1/archive/items';
const TOTALS = '/api/v1/archive/totals';
const WEDDING: FoundInArchive = {
  ...{ id: '0197a3c4-5b6d-7e8f-9a0b-1c2d3e4f5a80', kind: 'photo' },
  ...{ title: 'Сватбата на баба Донка', dated: '3 март 1911' },
  date: { edtf: '1911-03-03', calendar: 'julian' },
  settlements: [{ id: '12', name: 'Белица', nameLatin: 'Belitsa' }],
  ...{ picture: { width: 2400, height: 1800 }, seconds: null, extract: null },
};
const TALK: FoundInArchive = {
  ...{ id: '0197a3c4-5b6d-7e8f-9a0b-1c2d3e4f5a90', kind: 'audio' },
  ...{ title: 'Как се гради мост', dated: 'някога преди войната', date: null, settlements: [] },
  ...{ picture: null, seconds: 754 },
  extract: {
    where: 'texts',
    parts: [
      { text: 'Мостът се гради от ', isFound: false },
      { text: 'камък', isFound: true },
    ],
  },
};

const BELITSA = {
  ...{ id: '12', name: 'Белица', nameLatin: 'Belitsa', kind: 'village', status: 'existing' },
  ...{ municipality: null, region: null, country: 'BG', foundBy: null },
};

const found = (items: FoundInArchive[], more: Partial<ArchiveFound> = {}) =>
  answer(200, {
    ...{ count: items.length, isMore: false, next: null, place: null, area: null, items },
    ...more,
  } satisfies ArchiveFound);

const page = (
  <SearchArchive
    locale="bg"
    words={words}
    kinds={[
      { id: 'photo', name: 'Снимка' },
      { id: 'audio', name: 'Запис' },
    ]}
    areas={[
      { id: 'gabrovo', name: 'Област Габрово' },
      { id: 'makedoniya', name: 'Македония' },
    ]}
    today={1927}
    picker={pickerWords('bg')}
    addresses={{
      ...{ items: ITEMS, random: '/random', places: '/places', totals: TOTALS },
      ...{ item: '/arhiv', add: '/prinos', settlements: '/mesta' },
      ...{ signIn: '/#Login', signUp: '/#Register' },
    }}
  >
    <p>Архивът</p>
  </SearchArchive>
);
const show = (query = '') => {
  history.replaceState(null, '', `/arhiv${query}`);
  return render(page);
};
/** Above what was found. The one before it leads to looking around. */
const heading = () => screen.getAllByRole('heading', { level: 2 }).at(-1)?.textContent;
const cards = () =>
  within(screen.getByRole('list', { name: words.found })).getAllByRole('listitem');
/** To whoever listens to the page. The box for a place has such a line too. */
const said = () =>
  screen
    .getAllByRole('status')
    .map(({ textContent }) => textContent)
    .filter(Boolean);
const query = () => Object.fromEntries(new URLSearchParams(location.search));
const box = () => screen.getByRole<HTMLInputElement>('combobox', { name: 'Село или град' });
const write = (value: string) => fireEvent.change(box(), { target: { value } });
const scrolled = vi.fn();

beforeAll(teachDialogs);
beforeEach(() => {
  startAfresh();
  rememberSignedIn(true);
  scrolled.mockReset();
  Element.prototype.scrollIntoView = scrolled;
});

it('shows the newest before anybody looks for something', async () => {
  found([WEDDING, TALK]);
  const { container } = show('?fbclid=abc');
  expect(screen.getByText(words.loading)).toBeTruthy();
  await screen.findByRole('link', { name: WEDDING.title });
  expect(addresses()).toEqual([`${ITEMS}?`]);
  expect(heading()).toBe(words.newest);
  // A count of everything is nothing that somebody has asked for.
  expect(said()).toEqual([]);
  const [wedding, talk] = cards();
  expect(wedding?.textContent).toMatch(/Снимка.*Сватбата на баба Донка.*Белица, 3 март 1911/u);
  expect(talk?.textContent).toMatch(/Запис 12:34.*Как се гради мост.*някога преди войната/u);
  const picture = container.querySelector('img');
  expect(picture?.getAttribute('src')).toBe(`${ITEMS}/${WEDDING.id}/pages/1/views/small`);
  expect(picture?.getAttribute('srcset')).toMatch(/views\/small \d+w, .*views\/medium \d+w$/u);
  expect(screen.getByRole('link', { name: TALK.title }).getAttribute('href')).toBe(
    `/arhiv/${TALK.id}`,
  );
  expect(scrolled).not.toHaveBeenCalled();
  expect(await accessibilityProblems(container)).toEqual([]);
});

it('looks for what somebody typed, and the address of the page remembers it', async () => {
  found([]);
  show();
  await screen.findByText(words.empty.title);
  found([TALK], { count: 1000, isMore: true });
  fill(words.typed, ' камък ');
  press(words.action);
  expect(await screen.findByText('Намерихме повече от 1000.')).toBeTruthy();
  expect(said()).toEqual(['Намерихме повече от 1000.']);
  expect(heading()).toBe(words.found);
  expect(query()).toEqual({ typed: 'камък' });
  expect(addresses().at(-1)).toBe(`${ITEMS}?${new URLSearchParams({ typed: 'камък' }).toString()}`);
  expect(scrolled).toHaveBeenCalledOnce();
  expect(screen.getByText('камък').tagName).toBe('MARK');
  expect(screen.getByLabelText<HTMLInputElement>(words.typed).value).toBe('камък');

  found([]);
  fill(words.typed, 'параход');
  press(words.action);
  expect(await screen.findByText(words.none)).toBeTruthy();
  expect(screen.queryByText(words.empty.title)).toBeNull();
});

it('"Back" leads to what somebody looked for before, in the form as well', async () => {
  found([WEDDING]);
  show('?typed=сватба&kind=photo');
  await screen.findByText('Намерихме 1.');
  expect(screen.getByLabelText<HTMLSelectElement>(words.kind).value).toBe('photo');
  found([TALK]);
  fill(words.typed, 'мост');
  fill(words.kind, '');
  press(words.action);
  await screen.findByRole('link', { name: TALK.title });
  scrolled.mockReset();
  found([WEDDING]);
  act(() => {
    history.replaceState(null, '', '/arhiv?typed=сватба&kind=photo');
    window.dispatchEvent(new PopStateEvent('popstate'));
  });
  await screen.findByRole('link', { name: WEDDING.title });
  expect(screen.getByLabelText<HTMLInputElement>(words.typed).value).toBe('сватба');
  expect(screen.getByLabelText<HTMLSelectElement>(words.kind).value).toBe('photo');
  // The browser brings back the place on the page by itself.
  expect(scrolled).not.toHaveBeenCalled();
});

it('can be limited, says so in words, and leads back to everything', async () => {
  found([]);
  show();
  await screen.findByText(words.empty.title);
  fill(words.typed, 'мост');
  fill(words.family, 'Колева');
  fill(words.kind, 'audio');
  fill(words.area, 'gabrovo');
  fill(words.from, '1900');
  fill(words.to, '1919');
  answer(200, { places: [BELITSA], hasMore: false });
  write('Бел');
  fireEvent.click(await screen.findByRole('option', { name: /Белица/u }));
  found([TALK], {
    place: { id: '12', kind: 'village', name: 'Белица', nameLatin: 'Belitsa' },
    area: { id: 'GAB', kind: 'region', name: 'Габрово', nameLatin: 'Gabrovo' },
  });
  press(words.action);
  const limits = 'Само: Колева; Запис; Белица; Област Габрово; от 1900; до 1919.';
  expect(await screen.findByText(limits, { exact: false })).toBeTruthy();
  expect(box().value).toBe('Белица');
  const wish = { family: 'Колева', kind: 'audio', area: 'gabrovo', from: '1900', to: '1919' };
  expect(query()).toEqual({ typed: 'мост', ...wish, place: '12' });

  found([TALK]);
  press(words.unlimited);
  await vi.waitFor(() => {
    expect(query()).toEqual({ typed: 'мост' });
  });
  expect(await screen.findByText('Намерихме 1.')).toBeTruthy();
  expect(screen.queryByText(words.unlimited)).toBeNull();
  expect(screen.getByLabelText<HTMLInputElement>(words.family).value).toBe('');
  expect(box().value).toBe('');
});

it('asks for a place from the list, because several places can have the same name', async () => {
  found([]);
  show('?place=11');
  await screen.findByText(words.browse.nothing);
  answer(200, { places: [BELITSA], hasMore: false });
  write('Бел');
  await screen.findByRole('option', { name: /Белица/u });
  press(words.action);
  expect(await screen.findByText(words.choosePlace)).toBeTruthy();
  expect(query()).toEqual({ place: '11' });
  expect(document.activeElement).toBe(box());
  // Whoever has closed the fold again sees at once where something is missing.
  expect(box().closest('details')?.open).toBe(true);
  fireEvent.click(screen.getByRole('option', { name: /Белица/u }));
  expect(screen.queryByText(words.choosePlace)).toBeNull();
  found([WEDDING]);
  press(words.action);
  await screen.findByRole('link', { name: WEDDING.title });
  expect(query()).toEqual({ place: '12' });
});

it('understands limits that no field offers, because other pages lead here with them', async () => {
  const municipality = { kind: 'municipality', name: 'Трявна', nameLatin: 'Tryavna' } as const;
  found([WEDDING], { area: { id: 'GAB35', ...municipality } });
  show('?area=GAB35&from=1907&form=story');
  expect(
    await screen.findByText(`Само: ${words.forms.story}; Трявна; от 1907.`, { exact: false }),
  ).toBeTruthy();
  expect(screen.getByLabelText<HTMLSelectElement>(words.from).value).toBe('1907');
  found([WEDDING]);
  press(words.unlimited);
  await screen.findByText(words.newest);
});

it('a limit that means nothing can be taken away', async () => {
  found([]);
  show('?place=999999');
  expect(await screen.findByText(words.browse.nothing)).toBeTruthy();
  // No word was wrong, so there is no other to try, but perhaps somebody has something.
  expect(screen.queryByText(words.none)).toBeNull();
  expect(screen.getByText(words.browse.invitation)).toBeTruthy();
  expect(screen.queryByText(/Само/u)).toBeNull();
  expect(screen.getByRole('button', { name: words.unlimited })).toBeTruthy();
});

it('shows more on request, and tries again when our server did not answer', async () => {
  answers.mockRejectedValueOnce(new Error('offline'));
  show('?typed=б');
  expect(await alert()).toBe(words.notLoaded);
  found([WEDDING], { count: 2, next: 2 });
  press(words.again);
  await screen.findByRole('link', { name: WEDDING.title });
  found([TALK], { count: 2 });
  press(words.more);
  await screen.findByRole('link', { name: TALK.title });
  expect(cards()).toHaveLength(2);
  expect(addresses().at(-1)).toMatch(/&page=2$/u);
});

it('whoever comes for what was found sees it, although it stands below the form', async () => {
  found([WEDDING]);
  show('?place=12#results');
  await screen.findByRole('link', { name: WEDDING.title });
  expect(scrolled).toHaveBeenCalledTimes(1);
});

it('invites a visitor, and brings them back to what they wanted to look for', async () => {
  rememberSignedIn(false);
  const { container } = show('?typed=мост');
  expect(screen.getByText(words.visitor.title)).toBeTruthy();
  expect(screen.queryByRole('search')).toBeNull();
  const ways = [
    [words.visitor.signIn, '/#Login'],
    [words.visitor.signUp, '/#Register'],
    [words.visitor.find, '/mesta'],
  ] as const;
  for (const [name, to] of ways)
    expect(screen.getByRole('link', { name }).getAttribute('href')).toBe(to);
  expect(await accessibilityProblems(container)).toEqual([]);
  // Nothing was asked of our server, which would refuse it.
  expect(answers).not.toHaveBeenCalled();

  for (const name of [words.visitor.signIn, words.visitor.signUp]) {
    fireEvent.click(screen.getByRole('link', { name }));
    expect(decodeURI(pageAfterSignIn('/'))).toBe('/arhiv?typed=мост');
  }
  found([TALK]);
  act(() => {
    rememberSignedIn(true);
  });
  await screen.findByRole('link', { name: TALK.title });
});

it('invites whoever is no longer signed in', async () => {
  answer(401);
  show();
  expect(await screen.findByText(words.visitor.title)).toBeTruthy();
  expect(screen.queryByRole('search')).toBeNull();
});

it('leads visitors as well to a recording that chance has chosen', async () => {
  const go = vi.fn();
  rememberSignedIn(false);
  show();
  vi.stubGlobal('location', { ...location, assign: go });
  answer(200, { id: TALK.id });
  press(words.random);
  await vi.waitFor(() => {
    expect(go).toHaveBeenCalledWith(`/arhiv/${TALK.id}`);
  });
  vi.unstubAllGlobals();
});

it('says so when there is no recording, or when our server did not answer', async () => {
  found([]);
  show();
  await screen.findByText(words.empty.title);
  answer(200, { id: null });
  press(words.random);
  expect(await screen.findByText(words.noRecording)).toBeTruthy();
  answer(500);
  press(words.random);
  expect(await alert()).toBe(words.notLoaded);
});

it('our server sends the same page to everybody, whatever stands in the address', () => {
  history.replaceState(null, '', '/arhiv?typed=мост');
  const html = renderToString(page);
  expect(html).toContain('Архивът');
  expect(html).not.toContain('мост');
  expect(html).toContain(words.visitor.title);
  expect(html).not.toContain(words.found);
  expect(answers).not.toHaveBeenCalled();
});
