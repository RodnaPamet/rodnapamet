// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import { expect, it } from 'vitest';
import { accessibilityProblems } from '../testing/accessibility.ts';
import { PlaceMap } from './PlaceMap.tsx';

it('says in words what it shows, and names the sources below it', async () => {
  const credits = (
    <>
      Граници: <a href="https://example.org">Институт</a>
    </>
  );
  const { container } = render(
    <PlaceMap still="/map/still/region/vidin.svg" label="Карта на Видин" credits={credits} />,
  );
  const picture = screen.getByRole('img', { name: 'Карта на Видин' });
  expect(picture.getAttribute('src')).toBe('/map/still/region/vidin.svg');
  // The browser knows the shape before the picture arrives, so nothing below it jumps.
  expect([picture.getAttribute('width'), picture.getAttribute('height')]).toEqual(['1200', '800']);
  expect(screen.getByRole('figure').textContent).toBe('Граници: Институт');
  expect(await accessibilityProblems(container)).toEqual([]);
});
