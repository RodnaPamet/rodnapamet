// @vitest-environment jsdom
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import { ScrollMore } from './ScrollMore.tsx';

function page({ height, scrolled = 0 }: { height: number; scrolled?: number }) {
  vi.spyOn(document.documentElement, 'scrollHeight', 'get').mockReturnValue(height);
  vi.stubGlobal('innerHeight', 1000);
  vi.stubGlobal('scrollY', scrolled);
}

it('moves the page on by most of a screen', async () => {
  page({ height: 5000 });
  const scrollBy = vi.fn();
  vi.stubGlobal('scrollBy', scrollBy);
  render(<ScrollMore label="Още" />);
  await userEvent.click(screen.getByRole('button', { name: 'Още' }));
  expect(scrollBy).toHaveBeenCalledWith({ top: 800 });
});

it('is not shown on a page that fits the screen', () => {
  page({ height: 1000 });
  render(<ScrollMore label="Още" />);
  expect(screen.queryByRole('button')).toBeNull();
});

it.each(['scroll', 'resize'])('looks again after a %s, until it leaves the page', (event) => {
  page({ height: 5000 });
  const { unmount } = render(<ScrollMore label="Още" />);
  expect(screen.queryByRole('button')).not.toBeNull();
  page({ height: 5000, scrolled: 3800 });
  act(() => {
    window.dispatchEvent(new Event(event));
  });
  expect(screen.queryByRole('button')).toBeNull();

  const remove = vi.spyOn(window, 'removeEventListener');
  unmount();
  expect(remove.mock.calls.map(([name]) => name)).toContain(event);
});
