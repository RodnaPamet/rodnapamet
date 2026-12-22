// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderToString } from 'react-dom/server';
import { beforeEach, expect, it, vi } from 'vitest';
import { TEXT_SIZE_KEY, TEXT_SIZE_SCRIPT } from '../text-size.ts';
import { LargeTextSwitch } from './ReadingTools.tsx';

const root = document.documentElement;
const button = <LargeTextSwitch label="Голям текст" sign="А+" />;
const pressed = () =>
  screen.getAllByRole('button').map((element) => element.getAttribute('aria-pressed'));

/** What the browser does with the script in the head of the page. */
const loadPage = () => {
  delete root.dataset['text'];
  const script = document.createElement('script');
  script.textContent = TEXT_SIZE_SCRIPT;
  document.head.append(script);
};

beforeEach(() => {
  localStorage.clear();
  delete root.dataset['text'];
});

it('switches large text on and off, in every place it is shown', async () => {
  render(
    <>
      {button}
      {button}
    </>,
  );
  expect(pressed()).toEqual(['false', 'false']);
  const [first, second] = screen.getAllByRole('button', { name: 'А+, Голям текст' });
  if (!first || !second) throw new Error('There should be two.');
  await userEvent.click(first);
  expect(pressed()).toEqual(['true', 'true']);
  expect(root.dataset['text']).toBe('large');
  await userEvent.click(second);
  expect(pressed()).toEqual(['false', 'false']);
  expect(root.dataset['text']).toBeUndefined();
});

it('remembers the choice for the next page', async () => {
  render(button);
  loadPage();
  expect(root.dataset['text']).toBeUndefined();
  await userEvent.click(screen.getByRole('button'));
  expect(localStorage.getItem(TEXT_SIZE_KEY)).toBe('large');
  loadPage();
  expect(root.dataset['text']).toBe('large');
});

it('still works where nothing may be stored', async () => {
  const refuse = () => {
    throw new DOMException('Refused', 'SecurityError');
  };
  vi.spyOn(Storage.prototype, 'getItem').mockImplementation(refuse);
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(refuse);
  loadPage();
  render(button);
  await userEvent.click(screen.getByRole('button'));
  expect(pressed()).toEqual(['true']);
});

it('is off in the page that the server sends', () => {
  expect(renderToString(button)).toContain('aria-pressed="false"');
});
