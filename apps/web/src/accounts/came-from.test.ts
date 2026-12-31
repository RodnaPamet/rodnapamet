// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { pageAfterSignIn, rememberPage } from './came-from.ts';

const PROFILE = '/moyat-profil';

afterEach(() => {
  vi.restoreAllMocks();
  sessionStorage.clear();
});

it('brings somebody who has signed in back to the page that asked for it, and only once', () => {
  history.replaceState(null, '', '/prinos#12');
  rememberPage();
  history.replaceState(null, '', '/');

  expect(pageAfterSignIn(PROFILE)).toBe('/prinos#12');
  expect(pageAfterSignIn(PROFILE)).toBe(PROFILE);
});

it('brings everybody else to their profile', () => {
  expect(pageAfterSignIn(PROFILE)).toBe(PROFILE);
});

it('brings them to their profile where the browser keeps nothing', () => {
  const refuse = () => {
    throw new DOMException('no', 'SecurityError');
  };
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(refuse);
  rememberPage();
  vi.restoreAllMocks();
  vi.spyOn(Storage.prototype, 'getItem').mockImplementation(refuse);

  expect(pageAfterSignIn(PROFILE)).toBe(PROFILE);
});
