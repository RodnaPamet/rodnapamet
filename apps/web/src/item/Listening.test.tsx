// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { Listening } from './Listening.tsx';

const WORDS = {
  ...{ play: 'Пусни', pause: 'Спри', back: 'Назад', on: 'Напред', place: 'Къде сте', of: 'от' },
  ...{ failed: 'Записът не тръгна.', chapters: 'Какво има в записа', choose: 'Изберете.' },
  ...{ silent: 'На места е тихо.', part: 'Част' },
};
const PARTS = [
  { name: 'Част 1', src: '/1', seconds: 600, wave: [1, 2] },
  { name: 'Част 2', src: '/2', seconds: 245, wave: [3] },
] as const;
const CHAPTERS = [
  { ...{ part: 0, second: 30, name: 'Билки' }, at: 'Част 1, 0:30' },
  { ...{ part: 0, second: 125, name: 'Мащерка' }, at: 'Част 1, 2:05' },
  { ...{ part: 1, second: 0, name: 'Песен' }, at: 'Част 2, 0:00' },
];

beforeEach(() => {
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue();
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockReturnValue();
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const listen = (isMuted = false) =>
  render(
    <Listening
      {...{ title: 'Билки и песни', parts: PARTS, chapters: CHAPTERS, words: WORDS, isMuted }}
    />,
  );
const sound = () => {
  const found = document.querySelector('audio');
  if (!found) throw new Error('There is no sound.');
  return found;
};
const chapter = (name: RegExp) => screen.getByRole('button', { name });
/** The player has come to a second. */
const comesTo = (second: number) => {
  sound().currentTime = second;
  fireEvent.timeUpdate(sound());
};
const heard = () =>
  screen
    .getAllByRole('button')
    .filter((button) => button.getAttribute('aria-current') === 'true')
    .map((button) => button.textContent);

it('marks the chapter that is heard, and none before the first one', () => {
  listen();
  expect(heard()).toEqual([]);
  comesTo(12);
  expect(heard()).toEqual([]);
  comesTo(29.6);
  expect(heard()).toEqual(['Билки Част 1, 0:30']);
  comesTo(124.4);
  expect(heard()).toEqual(['Билки Част 1, 0:30']);
  comesTo(300);
  expect(heard()).toEqual(['Мащерка Част 1, 2:05']);
});

it('plays from the chapter that somebody chooses, also in another part', () => {
  listen();
  fireEvent.click(chapter(/^Песен/));
  expect(sound().getAttribute('src')).toBe('/2');
  comesTo(0);
  expect(heard()).toEqual(['Песен Част 2, 0:00']);
});

it('says why it is silent in places, only when it is', () => {
  listen();
  expect(screen.queryByText('На места е тихо.')).toBeNull();
  cleanup();
  listen(true);
  expect(screen.getByText('На места е тихо.')).toBeTruthy();
});
