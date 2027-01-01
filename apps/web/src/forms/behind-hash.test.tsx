// @vitest-environment jsdom
import { renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { rememberPage } from '../accounts/came-from.ts';
import { behindHash } from './behind-hash.ts';
import { useBehindHash } from './hooks.ts';

const PAGE = 'http://localhost:3000/prinos#11';

/** What a browser tells about the steps of this tab; the last one is where it is now. */
function steps(
  ...entries: readonly { readonly url: string | null; readonly sameDocument: boolean }[]
) {
  vi.stubGlobal('navigation', {
    currentEntry: { index: entries.length - 1 },
    entries: () => entries,
  });
}

const now = { url: 'http://localhost:3000/prinos#content', sameDocument: true };

beforeEach(() => {
  history.replaceState({ kept: 1 }, '', '/prinos#content');
});

afterEach(() => {
  vi.unstubAllGlobals();
  sessionStorage.clear();
});

describe('whoever has gone past the menu before our code came', () => {
  beforeEach(() => {
    steps({ url: PAGE, sameDocument: true }, now);
  });

  it('still has what stood behind the #', () => {
    expect(behindHash()).toBe('#11');
    expect(location.href).toBe(PAGE);
    // What Next.js keeps with the address stays.
    expect(history.state).toEqual({ kept: 1 });
  });

  it('sees the right page', () => {
    expect(renderHook(useBehindHash).result.current).toBe('11');
  });

  it('comes back to the right page after signing in', () => {
    rememberPage();
    expect(sessionStorage.getItem('came-from')).toBe('/prinos#11');
  });
});

describe('the address stays as it is', () => {
  it.each([
    ['has come from another page', [{ url: PAGE, sameDocument: false }, now]],
    ['has come from a page that stays secret', [{ url: null, sameDocument: true }, now]],
    ['has opened it like this', [now]],
  ])('for somebody who %s', (_, entries) => {
    steps(...entries);
    expect(behindHash()).toBe('#content');
  });

  it('in a browser that tells nothing about its steps', () => {
    expect(behindHash()).toBe('#content');
  });

  it('where it leads to something on the page', () => {
    steps({ url: PAGE, sameDocument: true }, now);
    history.replaceState(null, '', '#12');
    expect(behindHash()).toBe('#12');
  });
});
