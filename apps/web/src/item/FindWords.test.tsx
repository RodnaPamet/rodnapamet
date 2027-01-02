// @vitest-environment jsdom
import { render, screen, waitFor, within } from '@testing-library/react';
import { teachDialogs } from '@rodnapamet/ui/testing';
import { beforeAll, beforeEach, expect, it } from 'vitest';
import messages from '../../messages/bg.json' with { type: 'json' };
import { addresses, answer, fill, press, startAfresh } from '../../tests/answers.ts';
import { FindWords } from './FindWords.tsx';
import { Pictures } from './Pictures.tsx';

const { reader, share, find: words } = messages.item;
const ITEM = '0197a3c4-5b6d-7e8f-9a0b-1c2d3e4f5a81';
const ADDRESS = `/api/v1/archive/items/${ITEM}`;

beforeAll(teachDialogs);

beforeEach(() => {
  history.replaceState(null, '', `/arhiv/${ITEM}`);
  startAfresh();
});

const show = () =>
  render(<FindWords address={ADDRESS} language="bg" words={words} again={reader.again} />);

const field = () => screen.getByLabelText<HTMLInputElement>(words.label);
const look = (typed: string) => {
  fill(words.label, typed);
  press(words.action);
};

/** What our server answers when the words stand on these pages. */
const pages = (numbers: readonly number[], more: object = {}) => ({
  ...{ count: numbers.length, next: null, isAwaited: false },
  pages: numbers.map((number) => ({
    number,
    extract: [
      { text: 'Мама ', isFound: false },
      { text: 'Нѣда', isFound: true },
      { text: ' на Стоянъ думаше…', isFound: false },
    ],
  })),
  ...more,
});
const links = () =>
  within(screen.getByRole('list', { name: words.found }))
    .queryAllByRole('link')
    .map((link) => [link.textContent, link.getAttribute('href')]);

it('leads to the pages on which the words stand, and shows how they stand there', async () => {
  show();
  answer(200, pages([3, 57]));
  look(' Неда & Стоян ');
  expect(screen.getByText(words.loading)).toBeTruthy();
  expect(await screen.findByText('Страници с тези думи: 2')).toBeTruthy();
  expect(addresses()).toEqual([`${ADDRESS}/search?typed=${encodeURIComponent('Неда & Стоян')}`]);
  expect(links()).toEqual([
    ['Страница 3', '#p3'],
    ['Страница 57', '#p57'],
  ]);
  const [extract] = screen.getAllByText('Нѣда');
  expect(extract?.tagName).toBe('MARK');
  expect(extract?.parentElement?.textContent).toBe('Мама Нѣда на Стоянъ думаше…');
  expect(extract?.parentElement?.lang).toBe('bg');
  expect(screen.getByText(words.readBy)).toBeTruthy();
});

it('leads to the moments of a recording at which the words are said', async () => {
  const places = { ...messages.item.spoken.find, page: messages.item.spoken.find.inPart };
  render(<FindWords address={ADDRESS} language="bg" words={places} again={reader.again} />);
  const [first] = pages([1]).pages;
  answer(200, {
    ...pages([1, 8]),
    pages: [
      { ...first, moment: { part: 1, second: 18 } },
      { ...first, number: 8, moment: { part: 2, second: 3725 } },
    ],
  });
  fill(places.label, 'Неда');
  press(places.action);
  expect(await screen.findByText('Места с тези думи: 2')).toBeTruthy();
  expect(
    screen.getAllByRole('link').map((link) => [link.textContent, link.getAttribute('href')]),
  ).toEqual([
    ['Част 1, 0:18', '#1-18'],
    ['Част 2, 1:02:05', '#2-3725'],
  ]);
});

it('shows ten at a time', async () => {
  show();
  answer(200, pages([3, 57], { count: 3, next: 57 }));
  look('Неда');
  await screen.findByText('Страници с тези думи: 3');
  answer(200, pages([61], { count: 3 }));
  press(words.more);
  await screen.findByText('Страница 61');
  expect(addresses().at(-1)).toBe(`${ADDRESS}/search?typed=${encodeURIComponent('Неда')}&after=57`);
  expect(links()).toHaveLength(3);
  expect(screen.queryByText(words.more)).toBeNull();
});

it.each([
  [false, words.readBy, words.awaited],
  [true, words.awaited, words.readBy],
])('says why it may have found nothing, still being read: %s', async (isAwaited, why, other) => {
  show();
  answer(200, pages([], { isAwaited }));
  look('Неда');
  expect(await screen.findByText(words.none)).toBeTruthy();
  expect(screen.getByText(why)).toBeTruthy();
  expect(screen.queryByText(other)).toBeNull();
  expect(links()).toEqual([]);
});

it('asks for a word when there is none', async () => {
  show();
  look('  ');
  expect(screen.getByText(words.missing)).toBeTruthy();
  expect(document.activeElement).toBe(field());
  expect(addresses()).toEqual([]);
  answer(200, pages([1]));
  look('Неда');
  await screen.findByText('Страница 1');
  expect(screen.queryByText(words.missing)).toBeNull();
});

it('tries again when nothing came', async () => {
  show();
  answer(500);
  look('Неда');
  await screen.findByText(words.notLoaded);
  answer(200, pages([1]));
  press(reader.again);
  expect(await screen.findByText('Страница 1')).toBeTruthy();
  expect(screen.queryByText(words.notLoaded)).toBeNull();
});

it('is where the reader leads to, and then back to the page that was found', async () => {
  render(
    <>
      <Pictures
        {...{
          address: ADDRESS,
          title: 'Песни',
          isBook: true,
          language: 'bg',
          words: reader,
          share,
        }}
        toCorrect={`/popravka/tekst#${ITEM}`}
        pictures={[{ first: 1, pages: 40, width: 800, height: 1200 }]}
      />
      <FindWords address={ADDRESS} language="bg" words={words} again={reader.again} />
    </>,
  );
  press('Разгледайте: Песни');
  const dialog = await screen.findByRole('dialog');
  within(dialog).getByRole('link', { name: reader.find }).click();
  await waitFor(() => {
    expect(document.activeElement).toBe(field());
  });
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(location.href).toBe(`${location.origin}/arhiv/${ITEM}`);

  answer(200, pages([12]));
  look('Неда');
  (await screen.findByRole('link', { name: 'Страница 12' })).click();
  await within(await screen.findByRole('dialog')).findByAltText('Страница 12 от 40');
  press(reader.close);
  await waitFor(() => {
    expect(location.href).toBe(`${location.origin}/arhiv/${ITEM}`);
  });
  expect(links()).toEqual([['Страница 12', '#p12']]);
});
