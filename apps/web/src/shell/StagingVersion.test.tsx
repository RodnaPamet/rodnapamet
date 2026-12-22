// @vitest-environment jsdom
import { accessibilityProblems } from '@rodnapamet/ui/testing';
import { cleanup, render, screen } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
import { afterEach, expect, it } from 'vitest';
import { VERSION_COOKIE } from '../version-cookie.ts';
import { StagingVersion } from './StagingVersion.tsx';

afterEach(() => {
  document.cookie = `${VERSION_COOKIE}=; max-age=0`;
});

const page = (
  <p>
    <StagingVersion label="Пробен сайт, версия" />
  </p>
);

it('shows the version that the server names', async () => {
  document.cookie = 'another=1';
  document.cookie = `${VERSION_COOKIE}=2026-12-22.0120.8fc1f4c`;
  const { container } = render(page);
  expect(screen.getByText('Пробен сайт, версия 2026-12-22.0120.8fc1f4c')).toBeTruthy();
  expect(await accessibilityProblems(container)).toEqual([]);
});

it('is not there on the site for everyone', () => {
  const { container } = render(page);
  expect(container.textContent).toBe('');
  cleanup();
  expect(renderToString(page)).toBe('<p></p>');
});
