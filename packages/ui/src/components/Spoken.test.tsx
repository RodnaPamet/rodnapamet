// @vitest-environment jsdom
import { createEvent, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { accessibilityProblems } from '../testing/accessibility.ts';
import { type LineToRead, Spoken } from './Spoken.tsx';

const LINES: readonly LineToRead[] = [
  { text: 'Баба разказва.' },
  { text: 'Мащерка бера.', way: { href: '#1-18', at: '0:18', name: 'Пуснете от 0:18' } },
  { text: 'За чая.', way: { href: '#1-25', at: '0:25', name: 'Пуснете от 0:25' } },
];

const chosen = vi.fn<(place: number) => void>();
const moved = vi.fn<() => void>();
const text = (now?: number, follows = true) => (
  <Spoken
    {...{ label: 'Какво се казва', language: 'bg', lines: LINES, now, follows }}
    onMove={moved}
    onChoose={chosen}
  />
);
const box = () => screen.getByRole('region', { name: 'Какво се казва' });
const link = (name: string) => screen.getByRole('link', { name });

/** jsdom draws nothing, so the sizes have to be told: every line is 40 high, and one sees 100 of them. */
function draw() {
  vi.spyOn(HTMLElement.prototype, 'offsetTop', 'get').mockImplementation(function (
    this: HTMLElement,
  ) {
    return [...(this.parentElement?.children ?? [])].indexOf(this) * 40;
  });
  vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(40);
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(100);
}

afterEach(() => {
  vi.restoreAllMocks();
  chosen.mockReset();
  moved.mockReset();
});

it('marks the line that is heard and keeps it in the middle, until somebody reads on their own', async () => {
  draw();
  const { container, rerender } = render(text());
  expect(container.querySelector('[aria-current]')).toBeNull();
  expect(box().scrollTop).toBe(0);

  rerender(text(2));
  expect(container.querySelector('[aria-current="true"]')?.textContent).toBe('0:25За чая.');
  expect(box().scrollTop).toBe(50);

  rerender(text(1, false));
  expect(container.querySelector('[aria-current="true"]')?.textContent).toBe('0:18Мащерка бера.');
  expect(box().scrollTop).toBe(50);
  expect(await accessibilityProblems(container)).toEqual([]);
});

it('tells when a hand moves the text, and only then', () => {
  render(text());
  fireEvent.pointerDown(screen.getByText('За чая.'));
  fireEvent.keyDown(box(), { key: 'Tab' });
  fireEvent.keyDown(link('Пуснете от 0:18'), { key: 'Enter' });
  expect(moved).not.toHaveBeenCalled();

  fireEvent.wheel(screen.getByText('За чая.'));
  fireEvent.touchMove(screen.getByText('За чая.'));
  fireEvent.pointerDown(box());
  // Whoever goes through the lines with the keyboard would lose theirs if the text moved on.
  fireEvent.focus(link('Пуснете от 0:25'));
  for (const key of ['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End', ' ']) {
    fireEvent.keyDown(box(), { key });
  }
  expect(moved).toHaveBeenCalledTimes(11);
});

it('goes to the line that somebody chooses, and leaves a real link for another window', () => {
  render(text());
  expect(link('Пуснете от 0:25').getAttribute('href')).toBe('#1-25');
  fireEvent.click(link('Пуснете от 0:25'));
  expect(chosen.mock.calls).toEqual([[2]]);

  for (const key of ['ctrlKey', 'metaKey', 'shiftKey']) {
    const click = createEvent.click(link('Пуснете от 0:18'), { [key]: true });
    fireEvent(link('Пуснете от 0:18'), click);
    expect(click.defaultPrevented).toBe(false);
  }
  expect(chosen).toHaveBeenCalledTimes(1);
});
