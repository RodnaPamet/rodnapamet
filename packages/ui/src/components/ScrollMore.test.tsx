// @vitest-environment jsdom
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, it, vi } from 'vitest';
import { ScrollMore } from './ScrollMore.tsx';

/** A screen 1000 pixels high, and how far below its top the footer begins. */
function page({ footerAt }: { footerAt: number }) {
  vi.stubGlobal('innerHeight', 1000);
  const footer = document.querySelector('footer') ?? document.createElement('footer');
  document.body.append(footer);
  vi.spyOn(footer, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, footerAt, 400, 300));
}

afterEach(() => {
  document.querySelector('footer')?.remove();
});

it('moves the page on by most of a screen', async () => {
  page({ footerAt: 4700 });
  const scrollBy = vi.fn();
  vi.stubGlobal('scrollBy', scrollBy);
  render(<ScrollMore label="Още" />);
  await userEvent.click(screen.getByRole('button', { name: 'Още' }));
  expect(scrollBy).toHaveBeenCalledWith({ top: 800 });
});

it('does not cover the footer of a short page', () => {
  page({ footerAt: 700 });
  render(<ScrollMore label="Още" />);
  expect(screen.queryByRole('button')).toBeNull();
});

it.each(['scroll', 'resize'])('looks again after a %s, until it leaves the page', (event) => {
  page({ footerAt: 4700 });
  const { unmount } = render(<ScrollMore label="Още" />);
  expect(screen.queryByRole('button')).not.toBeNull();
  page({ footerAt: 990 });
  act(() => {
    window.dispatchEvent(new Event(event));
  });
  expect(screen.queryByRole('button')).toBeNull();

  const remove = vi.spyOn(window, 'removeEventListener');
  unmount();
  expect(remove.mock.calls.map(([name]) => name)).toContain(event);
});
