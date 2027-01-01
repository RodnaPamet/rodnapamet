// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import messages from '../../messages/bg.json' with { type: 'json' };
import { addresses, answer, press, startAfresh } from '../../tests/answers.ts';
import { Listening } from './Listening.tsx';
import { momentBehind } from './moment.ts';

const { listen, reader, spoken } = messages.item;
const ADDRESS = '/api/v1/archive/items/1';
/** Three pages of text, and a fourth for the second part. */
const PARTS = [
  { name: 'Част 1', src: '/1', seconds: 1300, wave: [1, 2] },
  { name: 'Част 2', src: '/2', seconds: 245, wave: [3] },
] as const;

const played = vi.fn<() => Promise<void>>();

beforeEach(() => {
  history.replaceState(null, '', '/arhiv/1');
  startAfresh();
  played.mockResolvedValue();
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(played);
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockReturnValue();
});
afterEach(() => {
  cleanup();
  played.mockReset();
  vi.restoreAllMocks();
});

const show = (parts: Parameters<typeof Listening>[0]['parts'] = PARTS) =>
  render(
    <Listening
      {...{ title: 'Билки и песни', parts, chapters: [], isMuted: false, words: listen }}
      text={{
        ...{ address: ADDRESS, toCorrect: '/popravka/tekst#1', language: 'bg' },
        words: { ...spoken, loading: reader.loading, failed: reader.failed, again: reader.again },
      }}
    />,
  );
const page = (text: string | null, by: { isChecked?: true; isByProgram?: true } = {}) => {
  answer(200, { text, isAwaited: false, isChecked: false, isByProgram: false, ...by });
};
const read1 = '0:01 Баба ме учеше.\nНа билки.\n0:18 Мащерка бера.\n9:58 После […] ми каза.';
const sound = () => {
  const found = document.querySelector('audio');
  if (!found) throw new Error('There is no sound.');
  return found;
};
const comesTo = (second: number) => {
  sound().currentTime = second;
  fireEvent.timeUpdate(sound());
};
const marked = () => document.querySelector('[aria-current]')?.textContent;
const button = (name: string) => screen.queryByRole('button', { name });
const line = (time: string) => screen.findByRole('link', { name: `Слушайте от ${time}` });
const correct = () => screen.getByRole('link', { name: spoken.correct }).getAttribute('href');
/** An address that leads to a moment, as a page that was found does. */
const goTo = (hash: string) => {
  act(() => {
    history.replaceState(null, '', hash);
    window.dispatchEvent(new HashChangeEvent('hashchange'));
  });
};

it('shows what is said only when somebody wants it, and marks the line that is heard', async () => {
  show();
  expect(addresses()).toEqual([]);
  page(read1);
  press(spoken.show);
  expect(screen.getByText(reader.loading)).toBeTruthy();
  expect(await screen.findByText('Част 1, от 0:00 до 10:00')).toBeTruthy();
  expect(addresses()).toEqual([`${ADDRESS}/pages/1/text`]);
  await line('0:18');
  expect(screen.getByText(/Вярно е това, което чувате\. Където пише \[…\]/)).toBeTruthy();
  expect(correct()).toBe('/popravka/tekst#1/1');
  expect(screen.getByText('Мащерка бера.').getAttribute('lang')).toBe('bg');

  expect(marked()).toBeUndefined();
  comesTo(0.6);
  expect(marked()).toBe('0:01Баба ме учеше.');
  comesTo(30);
  expect(marked()).toBe('0:18Мащерка бера.');

  press(spoken.hide);
  expect(screen.queryByRole('region', { name: spoken.label })).toBeNull();
  expect(button(spoken.show)?.getAttribute('aria-expanded')).toBe('false');
});

it('turns the page by itself while somebody listens, also to the next part', async () => {
  show();
  page(read1);
  press(spoken.show);
  await line('0:18');
  expect(button(spoken.before)).toBeNull();
  expect(button(spoken.follow)).toBeNull();

  page('10:03 Втора страница.', { isChecked: true });
  comesTo(604);
  expect(await screen.findByText('Част 1, от 10:00 до 20:00')).toBeTruthy();
  await line('10:03');
  expect(marked()).toBe('10:03Втора страница.');
  expect(screen.getByText(new RegExp(spoken.checkedBy))).toBeTruthy();

  page('');
  comesTo(1201);
  expect(await screen.findByText('Част 1, от 20:00 до 21:40')).toBeTruthy();
  expect(await screen.findByText(new RegExp(spoken.empty))).toBeTruthy();
  expect(correct()).toBe('/popravka/tekst#1/3');

  page(null);
  fireEvent.ended(sound());
  expect(await screen.findByText('Част 2, от 0:00 до 4:05')).toBeTruthy();
  expect(await screen.findByText(spoken.empty)).toBeTruthy();
  expect(screen.queryByRole('link', { name: spoken.correct })).toBeNull();
  expect(button(spoken.after)).toBeNull();
});

it('says when a program has written it', async () => {
  show();
  page(read1, { isByProgram: true });
  press(spoken.show);
  expect(await screen.findByText(new RegExp(spoken.programBy))).toBeTruthy();
  expect(screen.queryByText(new RegExp(spoken.writtenBy))).toBeNull();
});

it('lets somebody read on their own, and takes them back to what is heard', async () => {
  show();
  page(read1);
  press(spoken.show);
  await line('0:18');
  page('10:03 Втора страница.');
  press(spoken.after);
  await line('10:03');
  // It has been heard up to 0:30, so no line of the next page is.
  comesTo(30);
  expect(marked()).toBeUndefined();
  expect(screen.getByText('Част 1, от 10:00 до 20:00')).toBeTruthy();

  page(read1);
  press(spoken.follow);
  await line('0:18');
  expect(marked()).toBe('0:18Мащерка бера.');

  // Whoever moves the text by hand stays where they are, until they want to follow again.
  fireEvent.wheel(screen.getByText('Мащерка бера.'));
  comesTo(700);
  expect(screen.getByText('Част 1, от 0:00 до 10:00')).toBeTruthy();
  page('10:03 Втора страница.');
  press(spoken.follow);
  await line('10:03');
  page(read1);
  press(spoken.before);
  await line('0:18');
});

it('plays from the line that somebody chooses, and follows from there', async () => {
  show();
  page('10:03 Втора страница.');
  page(read1);
  comesTo(604);
  press(spoken.show);
  await line('10:03');
  press(spoken.before);
  const wanted = await line('9:58');
  expect(wanted.getAttribute('href')).toBe('#1-598');
  fireEvent.click(wanted);
  expect(played).toHaveBeenCalledTimes(1);
  fireEvent.loadedMetadata(sound());
  expect(sound().currentTime).toBe(598);
  expect(marked()).toBe('9:58После […] ми каза.');
  expect(button(spoken.follow)).toBeNull();
});

it('asks again for a text that did not arrive', async () => {
  show([PARTS[0]]);
  answer(500, {});
  press(spoken.show);
  expect(await screen.findByText(reader.failed)).toBeTruthy();
  expect(screen.getByText('От 0:00 до 10:00')).toBeTruthy();
  page(read1);
  press(reader.again);
  await line('0:18');
});

it('starts at the moment to which an address leads, and can be led there again', async () => {
  history.replaceState(null, '', '/arhiv/1?a=b#2-20');
  page('0:18 Мащерка.');
  show();
  await line('0:18');
  expect(sound().getAttribute('src')).toBe('/2');
  expect(played).toHaveBeenCalledTimes(1);
  expect(document.activeElement?.getAttribute('aria-label')).toBe('Билки и песни');
  expect(location.pathname + location.search + location.hash).toBe('/arhiv/1?a=b');

  goTo('#2-20');
  await waitFor(() => {
    expect(played).toHaveBeenCalledTimes(2);
  });
  for (const nowhere of ['#3-20', '#0-20', '#tarsene']) goTo(nowhere);
  expect(played).toHaveBeenCalledTimes(2);
});

it('reads a moment out of an address, and nothing out of any other', () => {
  expect(momentBehind('2-125')).toEqual({ part: 1, second: 125 });
  for (const other of ['', 'p3', '2', '2-', '-5', '2-1x', 'a2-1', '123-1', '1-123456']) {
    expect(momentBehind(other)).toBeUndefined();
  }
});
