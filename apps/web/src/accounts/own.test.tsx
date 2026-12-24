// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
import { expect, it, vi } from 'vitest';
import { NotThere } from './own.tsx';

const TEXTS = {
  loading: 'loading',
  notLoaded: 'not loaded',
  again: 'again',
  notYou: 'not you',
  signIn: 'sign in',
};

it('keeps what stands on the page once it works', () => {
  const page = (
    <NotThere reason="loading" home="/" onAgain={vi.fn()} texts={TEXTS}>
      <p>welcome</p>
      <p>what stands here</p>
    </NotThere>
  );
  const container = document.createElement('div');
  container.innerHTML = renderToString(page);
  document.body.append(container);
  const welcome = screen.getByText('welcome');

  render(page, { container, hydrate: true });
  expect(screen.getByRole('status').textContent).toBe('loading');
  // Drawn a second time, it would count as what the page shows last: seconds later on a slow line.
  expect(screen.getByText('welcome')).toBe(welcome);
});
