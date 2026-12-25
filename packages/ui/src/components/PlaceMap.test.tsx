// @vitest-environment jsdom
import { fireEvent, render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { accessibilityProblems } from '../testing/accessibility.ts';
import { PlaceMap } from './PlaceMap.tsx';

const map = (more: Partial<Parameters<typeof PlaceMap>[0]> = {}) => (
  <PlaceMap
    still="/map/still/region/vidin.svg"
    label="Карта на Видин"
    open="Отвори картата"
    onOpen={undefined}
    credits={
      <>
        Граници: <a href="https://example.org">Институт</a>
      </>
    }
    {...more}
  />
);

it('says in words what it shows, and names the sources below it', async () => {
  const { container } = render(map());
  const picture = screen.getByRole('img', { name: 'Карта на Видин' });
  expect(picture.getAttribute('src')).toBe('/map/still/region/vidin.svg');
  // The browser knows the shape before the picture arrives, so nothing below it jumps.
  expect([picture.getAttribute('width'), picture.getAttribute('height')]).toEqual(['1200', '800']);
  expect(container.querySelector('figcaption')?.textContent).toBe('Граници: Институт');
  expect(await accessibilityProblems(container)).toEqual([]);
});

it('is a button that waits until it can open the large map', () => {
  const { rerender } = render(map());
  const button = screen.getByRole<HTMLButtonElement>('button', {
    name: 'Карта на Видин Отвори картата',
  });
  expect(button.disabled).toBe(true);
  const onOpen = vi.fn();
  rerender(map({ onOpen }));
  fireEvent.click(button);
  expect(onOpen).toHaveBeenCalledOnce();
});

it('puts a mark where it is told to', () => {
  const { container } = render(map({ mark: { x: 0.25, y: 0.5 } }));
  expect(container.querySelector('button span')?.getAttribute('style')).toBe(
    '--x: 0.25; --y: 0.5;',
  );
  expect(screen.getByRole('button', { name: 'Карта на Видин Отвори картата' })).toBeTruthy();
});

it('says what went wrong', () => {
  render(map({ problem: 'Картата не се отвори.' }));
  expect(screen.getByRole('alert').textContent).toBe('Картата не се отвори.');
});
