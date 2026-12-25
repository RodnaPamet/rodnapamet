// @vitest-environment jsdom
import { act, fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import type { DrawnMap, drawMap, MapContent } from '../map/draw.ts';
import { accessibilityProblems } from '../testing/accessibility.ts';
import { LargeMap } from './LargeMap.tsx';

const draw = vi.hoisted(() => vi.fn<typeof drawMap>());
vi.mock(import('../map/draw.ts'), async (original) => ({ ...(await original()), drawMap: draw }));

const drawn = {
  closer: vi.fn(),
  farther: vi.fn(),
  pick: vi.fn(),
  remove: vi.fn(),
} satisfies DrawnMap;

const WORDS = {
  label: 'Карта на Видин',
  opening: 'Картата се отваря…',
  failed: 'Картата не се отвори.',
  closer: 'По-близо',
  farther: 'По-далеч',
};
const CONTENT = Promise.resolve<MapContent>({ places: [], first: [], chosen: [] });
const onPick = vi.fn();

const map = (picked?: string) => (
  <LargeMap
    tiles="/map/{z}/{x}/{y}.pbf"
    content={CONTENT}
    words={WORDS}
    picked={picked}
    onPick={onPick}
    credits="Граници: Институт"
  >
    {picked && <p>Видин</p>}
  </LargeMap>
);

const status = () => screen.getByRole('status').textContent;
const button = (name: string) => screen.getByRole<HTMLButtonElement>('button', { name });

beforeEach(() => {
  vi.clearAllMocks();
});

it('says that it opens, then can be brought closer and farther', async () => {
  const ready = Promise.withResolvers<DrawnMap>();
  draw.mockReturnValue(ready.promise);
  const { container } = render(map());
  expect(status()).toBe('Картата се отваря…');
  expect(button('По-близо').disabled).toBe(true);
  expect(screen.getByText('Граници: Институт')).toBeTruthy();

  await act(async () => {
    ready.resolve(drawn);
    await ready.promise;
  });
  expect(status()).toBe('');
  fireEvent.click(button('По-близо'));
  fireEvent.click(button('По-далеч'));
  expect(drawn.closer).toHaveBeenCalledOnce();
  expect(drawn.farther).toHaveBeenCalledOnce();
  expect(await accessibilityProblems(container)).toEqual([]);
});

it('is drawn once, and gives the ring to the place that was picked', async () => {
  draw.mockResolvedValue(drawn);
  const { rerender, unmount } = render(map());
  await vi.waitFor(() => {
    expect(drawn.pick).toHaveBeenLastCalledWith(undefined);
  });
  rerender(map('1'));
  expect(drawn.pick).toHaveBeenLastCalledWith('1');
  expect(screen.getByText('Видин')).toBeTruthy();
  expect(draw).toHaveBeenCalledOnce();
  unmount();
  expect(drawn.remove).toHaveBeenCalledOnce();
});

it('cleans up a map that is ready only after it was closed', async () => {
  const ready = Promise.withResolvers<DrawnMap>();
  draw.mockReturnValue(ready.promise);
  render(map()).unmount();
  expect(drawn.remove).not.toHaveBeenCalled();
  ready.resolve(drawn);
  await vi.waitFor(() => {
    expect(drawn.remove).toHaveBeenCalledOnce();
  });
});

it('says so when it can not be drawn', async () => {
  draw.mockRejectedValue(new Error('no WebGL'));
  render(map());
  await vi.waitFor(() => {
    expect(status()).toBe('Картата не се отвори.');
  });
  expect(button('По-близо').disabled).toBe(true);
});
