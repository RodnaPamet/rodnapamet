// @vitest-environment jsdom
import { act, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createRef } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { accessibilityProblems } from '../testing/accessibility.ts';
import { Player, type Moment, type PlayerControl, type PlayerPart } from './Player.tsx';

const WORDS = {
  ...{ play: 'Пусни', pause: 'Спри', back: '15 секунди назад', on: '15 секунди напред' },
  ...{ place: 'Място в записа', of: 'от', failed: 'Записът не тръгна.' },
};
const FIRST: PlayerPart = { name: 'Част 1', src: '/1', seconds: 600, wave: [0, 255, 40] };
const SECOND: PlayerPart = { name: 'Част 2', src: '/2', seconds: 4000, wave: [9] };

/** jsdom plays nothing. This does what a browser does as soon as a file is there. */
const played = vi.fn<(source: string, from: number) => void>();
const reload = vi.fn<() => void>();
let isReady = true;

function sound(): HTMLAudioElement {
  const found = document.querySelector('audio');
  if (!found) throw new Error('There is no sound');
  return found;
}

const become = (name: 'error' | 'paused' | 'readyState', value: unknown) =>
  Object.defineProperty(sound(), name, { value, configurable: true });

beforeEach(() => {
  isReady = true;
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(function play(
    this: HTMLMediaElement,
  ) {
    if (!isReady) return Promise.reject(new Error('It is not there'));
    become('paused', false);
    fireEvent.play(this);
    if (this.readyState === 0) ready();
    played(this.getAttribute('src') ?? '', this.currentTime);
    return Promise.resolve();
  });
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(function pause(
    this: HTMLMediaElement,
  ) {
    become('paused', true);
    fireEvent.pause(this);
  });
  vi.spyOn(HTMLMediaElement.prototype, 'load').mockImplementation(() => {
    become('readyState', 0);
    become('error', null);
    become('paused', true);
    reload();
  });
});

afterEach(() => {
  vi.restoreAllMocks();
  played.mockReset();
  reload.mockReset();
});

function ready() {
  become('readyState', 1);
  fireEvent.loadedMetadata(sound());
}

function comesTo(second: number) {
  sound().currentTime = second;
  fireEvent.timeUpdate(sound());
}

function fails() {
  become('error', { code: 2 });
  fireEvent.error(sound());
}

const button = (name: string) => screen.getByRole('button', { name });
const press = (name: string) => userEvent.click(button(name));
const line = () => screen.getByRole<HTMLInputElement>('slider');

describe('Player', () => {
  it('can be used without seeing it', async () => {
    const { container } = render(
      <Player label="Разговор" parts={[FIRST, SECOND]} words={WORDS} marks={[]} />,
    );
    expect(await accessibilityProblems(container)).toEqual([]);
    expect(screen.getByRole('group', { name: 'Разговор' })).toBeDefined();
    expect(line().getAttribute('aria-valuetext')).toBe('0:00 от 10:00');
  });

  it('plays, tells where it is, and stops', async () => {
    const onMove = vi.fn<(moment: Moment) => void>();
    render(<Player label="Разговор" parts={[FIRST]} words={WORDS} onMove={onMove} />);
    await press('Пусни');
    comesTo(75.4);
    expect(onMove).toHaveBeenLastCalledWith({ part: 0, second: 75.4 });
    expect(screen.getByText('1:15 от 10:00')).toBeDefined();
    expect(line().value).toBe('75');
    await press('Спри');
    expect(button('Пусни')).toBeDefined();
    expect(screen.queryByRole('button', { name: 'Част 1' })).toBeNull();
  });

  it('jumps, but never out of the recording', async () => {
    render(<Player label="Разговор" parts={[FIRST]} words={WORDS} />);
    await press('Пусни');
    await press('15 секунди назад');
    expect(sound().currentTime).toBe(0);
    await press('15 секунди напред');
    expect(sound().currentTime).toBe(15);
    fireEvent.change(line(), { target: { value: '590' } });
    expect(sound().currentTime).toBe(590);
    await press('15 секунди напред');
    expect(sound().currentTime).toBe(600);
    expect(played).toHaveBeenCalledTimes(1);
  });

  it('remembers a place that was chosen before the file is there', async () => {
    render(<Player label="Разговор" parts={[FIRST]} words={WORDS} />);
    fireEvent.change(line(), { target: { value: '120' } });
    // What the browser says before it knows the file does not count.
    fireEvent.timeUpdate(sound());
    expect(line().value).toBe('120');
    await press('Пусни');
    expect(played).toHaveBeenCalledExactlyOnceWith('/1', 120);
  });

  it('can begin later than at the beginning', async () => {
    render(<Player label="Разговор" parts={[FIRST]} from={300} words={WORDS} />);
    expect(screen.getByText('5:00 от 10:00')).toBeDefined();
    await press('Пусни');
    expect(played).toHaveBeenCalledExactlyOnceWith('/1', 300);
  });

  it('goes on with the next part, and stops after the last', async () => {
    render(<Player label="Разговор" parts={[FIRST, SECOND]} words={WORDS} />);
    await press('Пусни');
    become('readyState', 0);
    fireEvent.ended(sound());
    expect(played).toHaveBeenLastCalledWith('/2', 0);
    expect(button('Част 2').getAttribute('aria-pressed')).toBe('true');
    expect(line().max).toBe('4000');
    comesTo(4000);
    expect(screen.getByText('1:06:40 от 1:06:40')).toBeDefined();
    fireEvent.ended(sound());
    expect(played).toHaveBeenCalledTimes(2);
  });

  it('lets somebody choose a part, and plays it only if it was playing', async () => {
    render(<Player label="Разговор" parts={[FIRST, SECOND]} words={WORDS} />);
    await press('Част 2');
    expect(sound().getAttribute('src')).toBe('/2');
    expect(played).not.toHaveBeenCalled();
    await press('Пусни');
    await press('Част 1');
    expect(played).toHaveBeenLastCalledWith('/1', expect.anything());
  });

  it('draws where the chapters of a part begin, and how much has been played', () => {
    const marks = [
      { part: 0, second: 0 },
      { part: 0, second: 300 },
      { part: 1, second: 5 },
    ];
    const { container } = render(
      <Player label="Разговор" parts={[FIRST, SECOND]} words={WORDS} marks={marks} />,
    );
    const [upper, lower, ...drawn] = container.querySelectorAll('[class*=line] path');
    expect(upper?.getAttribute('d')).toBe('M0 0v-1l0 0 1 -47 1 40V0z');
    expect(lower?.getAttribute('d')).toBe(upper?.getAttribute('d'));
    expect(lower?.getAttribute('transform')).toBe('scale(1 -1)');
    expect(drawn.map((mark) => mark.getAttribute('d'))).toEqual(['M0 0v100', 'M50 0v100']);
    comesTo(150);
    expect(container.querySelector('stop')?.getAttribute('offset')).toBe('0.25');
  });

  it('is told from outside where to play', () => {
    const control = createRef<PlayerControl>();
    render(<Player label="Разговор" parts={[FIRST, SECOND]} words={WORDS} control={control} />);
    act(() => control.current?.playFrom({ part: 1, second: 33 }));
    expect(played).toHaveBeenLastCalledWith('/2', 33);
    act(() => control.current?.playFrom({ part: 7, second: 1 }));
    expect(played).toHaveBeenCalledTimes(1);
  });

  it('shows nothing strange for a recording without length', () => {
    const empty = { ...FIRST, seconds: 0, wave: [] };
    const { container } = render(
      <Player label="Разговор" parts={[empty]} words={WORDS} marks={[{ part: 0, second: 0 }]} />,
    );
    expect(container.innerHTML).not.toMatch(/NaN|Infinity/);
  });
});

describe('Player, when the link to the storage is too old', () => {
  it('asks for it again and goes on at the same second', async () => {
    render(<Player label="Разговор" parts={[FIRST]} words={WORDS} />);
    await press('Пусни');
    comesTo(301);
    fails();
    expect(reload).toHaveBeenCalledTimes(1);
    expect(played).toHaveBeenLastCalledWith('/1', 301);
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('does not begin to play by itself', () => {
    render(<Player label="Разговор" parts={[FIRST]} words={WORDS} />);
    fireEvent.change(line(), { target: { value: '30' } });
    fails();
    ready();
    expect(sound().currentTime).toBe(30);
    expect(played).not.toHaveBeenCalled();
  });

  it('says so if that does not help, and tries once more when asked', async () => {
    render(<Player label="Разговор" parts={[FIRST]} words={WORDS} />);
    await press('Пусни');
    comesTo(301);
    isReady = false;
    fails();
    fails();
    expect(screen.getByRole('alert').textContent).toBe('Записът не тръгна.');
    expect(reload).toHaveBeenCalledTimes(1);
    isReady = true;
    await press('Пусни');
    expect(reload).toHaveBeenCalledTimes(2);
    expect(played).toHaveBeenLastCalledWith('/1', 301);
    expect(screen.queryByRole('alert')).toBeNull();
  });
});
