// @vitest-environment jsdom
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, expect, it, vi } from 'vitest';
import { Meadow } from './Meadow.tsx';

/** A film that starts and stops like one in a browser. The one of the test environment does nothing. */
const play = vi.fn(function (this: HTMLMediaElement) {
  this.dispatchEvent(new Event('play'));
  return Promise.resolve();
});

let lessMotion = false;

beforeEach(() => {
  lessMotion = false;
  play.mockClear();
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(play);
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(function (
    this: HTMLMediaElement,
  ) {
    this.dispatchEvent(new Event('pause'));
  });
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: query === '(prefers-reduced-motion: reduce)' && lessMotion,
  }));
});

const draw = () =>
  render(
    <Meadow film="/meadow.mp4" still="/meadow.jpg" pauseLabel="Спри" playLabel="Пусни">
      <h1>РоднаПамет</h1>
    </Meadow>,
  );

it('moves by itself, and can be stopped and started', async () => {
  draw();
  expect(play).toHaveBeenCalledOnce();
  await userEvent.click(screen.getByRole('button', { name: 'Спри' }));
  await userEvent.click(screen.getByRole('button', { name: 'Пусни' }));
  expect(play).toHaveBeenCalledTimes(2);
  expect(screen.getByRole('button').getAttribute('aria-label')).toBe('Спри');
});

it('stands still for those who asked for less motion, until they start it', async () => {
  lessMotion = true;
  draw();
  expect(play).not.toHaveBeenCalled();
  await userEvent.click(screen.getByRole('button', { name: 'Пусни' }));
  expect(play).toHaveBeenCalledOnce();
});

it('is not downloaded by those who save data', () => {
  vi.stubGlobal('navigator', { connection: { saveData: true } });
  const { container } = draw();
  expect(play).not.toHaveBeenCalled();
  const film = container.querySelector('video');
  expect(film?.preload).toBe('none');
  // What they see instead.
  expect(film?.getAttribute('poster')).toBe('/meadow.jpg');
});

it('stays a still picture when the browser refuses to play it', async () => {
  play.mockImplementationOnce(() => Promise.reject(new DOMException('No', 'NotAllowedError')));
  draw();
  await act(() => Promise.resolve());
  expect(screen.getByRole('button', { name: 'Пусни' })).toBeTruthy();
});
