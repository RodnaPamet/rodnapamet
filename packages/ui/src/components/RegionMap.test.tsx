// @vitest-environment jsdom
import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import map from '../../data/regions.json' with { type: 'json' };
import { accessibilityProblems } from '../testing/accessibility.ts';
import { RegionMap, type RegionLink } from './RegionMap.tsx';

const REGIONS: RegionLink[] = [
  { slug: 'vidin', name: 'Видин', href: '/oblast/vidin', count: 3 },
  { slug: 'vratsa', name: 'Враца', href: '/oblast/vratsa' },
];

function show(regions = REGIONS) {
  const { container } = render(<RegionMap label="Карта" listLabel="Всички" regions={regions} />);
  const drawing = screen.getByRole('group', { name: 'Карта' });
  return {
    container,
    drawing,
    written: () => [...drawing.querySelectorAll('text')].map(({ textContent }) => textContent),
    outlines: () => drawing.querySelectorAll(':scope > path').length,
    region: (name: string) => within(drawing).getByRole('link', { name }),
  };
}

it('links every region, on the drawing and in a list', async () => {
  const { container, drawing } = show();
  const links = (part: Element) =>
    [...part.querySelectorAll('a')].map((link) => link.getAttribute('href'));
  const list = container.querySelector('details') as Element;
  expect(links(drawing)).toEqual(['/oblast/vidin', '/oblast/vratsa']);
  expect(links(list)).toEqual(links(drawing));
  expect(list.textContent).toBe('ВсичкиВидин (3)Враца');
  expect(await accessibilityProblems(container)).toEqual([]);
});

it('keeps a region without a drawing in the list', () => {
  const { container, drawing } = show([{ slug: 'other', name: 'Друга', href: '/other' }]);
  expect(drawing.querySelector('a')).toBeNull();
  expect(container.querySelector('details a')?.textContent).toBe('Друга');
});

it('writes the number, and the name in its place under the pointer', async () => {
  const { drawing, region, written, outlines } = show();
  expect(written()).toEqual(['3']);
  await userEvent.hover(region('Видин'));
  expect(written()).toEqual(['Видин']);
  expect(outlines()).toBe(0);
  await userEvent.hover(region('Враца'));
  expect(written()).toEqual(['3', 'Враца']);
  fireEvent.pointerLeave(drawing);
  expect(written()).toEqual(['3']);
});

it('shows with name and edge where the keyboard is', async () => {
  const { written, outlines } = show();
  await userEvent.tab();
  expect(written()).toEqual(['Видин']);
  expect(outlines()).toBe(1);
  await userEvent.tab();
  expect(written()).toEqual(['3', 'Враца']);
  await userEvent.tab();
  expect(written()).toEqual(['3']);
  expect(outlines()).toBe(0);
});

it('names in the list what lies beyond the edge of the map', async () => {
  const { container } = render(
    <RegionMap
      label="Карта"
      listLabel="Всички"
      regions={REGIONS}
      beyond={{ label: 'Отвъд', names: [{ id: 'x', name: 'Банат', href: '/zemya/banat' }] }}
    />,
  );
  expect(container.querySelector('details')?.textContent).toBe('ВсичкиВидин (3)ВрацаОтвъдБанат');
  expect(await accessibilityProblems(container)).toEqual([]);
});

it('marks one village where it lies, and none when not asked', () => {
  const { container, rerender } = render(
    <RegionMap
      label="Карта"
      listLabel="Всички"
      regions={REGIONS}
      mark={{ name: 'Примерово', at: [462, 290] }}
    />,
  );
  const circle = screen.getByRole('img', { name: 'Примерово' }).querySelector('circle');
  expect(circle?.getAttribute('cx')).toBe('462');
  expect(circle?.getAttribute('cy')).toBe('290');
  rerender(<RegionMap label="Карта" listLabel="Всички" regions={REGIONS} />);
  expect(container.querySelector('circle')).toBeNull();
});

describe('the drawing', () => {
  it('has the 28 regions, each once', () => {
    expect(new Set(map.regions.map(({ slug }) => slug)).size).toBe(28);
    expect(map.regions).toHaveLength(28);
  });

  it.each(map.regions)('$slug lies inside the map with its name on it', ({ path, centre }) => {
    const numbers = [...path.matchAll(/-?\d+(?:\.\d+)?/gu)].map(Number);
    expect(numbers.length).toBeGreaterThan(20);
    expect(path).toMatch(/^M.*Z$/iu);
    const [x = -1, y = -1] = centre;
    expect(x > 0 && x < map.width && y > 0 && y < map.height).toBe(true);
  });
});
