// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import { expect, it } from 'vitest';
import { accessibilityProblems } from '../testing/accessibility.ts';
import { Names } from './Names.tsx';

it('links the names that have a page, and counts where there is something to count', async () => {
  const { container } = render(
    <Names
      names={[
        { id: '1', name: 'Трявна', href: '/tryavna', count: 134 },
        { id: '2', name: 'Севлиево', href: '/sevlievo', count: 0 },
        { id: '3', name: 'Белица' },
      ]}
    />,
  );
  const lines = screen.getAllByRole('listitem').map(({ textContent }) => textContent);
  expect(lines).toEqual(['Трявна (134)', 'Севлиево (0)', 'Белица']);
  const links = screen.getAllByRole('link').map((link) => link.getAttribute('href'));
  expect(links).toEqual(['/tryavna', '/sevlievo']);
  expect(await accessibilityProblems(container)).toEqual([]);
});
