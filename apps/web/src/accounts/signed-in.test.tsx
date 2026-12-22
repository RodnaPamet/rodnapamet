// @vitest-environment jsdom
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SignOut } from './SignOut.tsx';
import { rememberSignedIn } from './signed-in.ts';
import { WhenSignedIn } from './WhenSignedIn.tsx';

beforeEach(() => {
  localStorage.clear();
});

const door = <WhenSignedIn otherwise="Вход">Профил</WhenSignedIn>;

describe('the way in', () => {
  it('turns into the way to the profile and back, on the open page', () => {
    const { container } = render(door);
    expect(container.textContent).toBe('Вход');
    act(() => {
      rememberSignedIn(true);
    });
    expect(container.textContent).toBe('Профил');
    act(() => {
      rememberSignedIn(false);
    });
    expect(container.textContent).toBe('Вход');
  });

  it('follows what happens in another tab', () => {
    const { container } = render(door);
    localStorage.setItem('signed-in', 'yes');
    fireEvent(window, new StorageEvent('storage'));
    expect(container.textContent).toBe('Профил');
  });

  it('stays where the browser remembers nothing', () => {
    const refuse = () => {
      throw new DOMException('no', 'SecurityError');
    };
    vi.stubGlobal('localStorage', { getItem: refuse, setItem: refuse, removeItem: refuse });
    const { container } = render(door);
    act(() => {
      rememberSignedIn(true);
    });
    expect(container.textContent).toBe('Вход');
  });
});

describe('the way out', () => {
  const button = (
    <SignOut to="/api/current" home="/en" failed="Още си тук">
      Изход
    </SignOut>
  );
  const replace = vi.fn();
  const leave = (status: number) => {
    replace.mockReset();
    vi.stubGlobal('location', { replace });
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json({}, { status })));
    rememberSignedIn(true);
    render(button);
    fireEvent.click(screen.getByRole('button', { name: 'Изход' }));
  };

  it('can be pressed only once the page can answer, so that no press is lost', () => {
    expect(renderToStaticMarkup(button)).toContain('<button type="button" disabled="">');
  });

  it('ends the session and leads home, from where "back" does not lead here', async () => {
    leave(200);
    await waitFor(() => {
      expect(replace).toHaveBeenCalledWith('/en');
    });
    expect(fetch).toHaveBeenCalledWith(
      '/api/current',
      expect.objectContaining({ method: 'DELETE' }),
    );
    expect(localStorage.length).toBe(0);
  });

  it('says so if the session is still open', async () => {
    leave(500);
    await waitFor(() => {
      expect(screen.getByRole('status').textContent).toBe('Още си тук');
    });
    expect(replace).not.toHaveBeenCalled();
    expect(localStorage.length).toBe(1);
  });
});
