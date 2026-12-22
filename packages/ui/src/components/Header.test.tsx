// @vitest-environment jsdom
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import { accessibilityProblems } from '../testing/accessibility.ts';
import { Header } from './Header.tsx';

const leave = vi.fn();
const LINKS = (
  <>
    <a href="#Video">Сборник</a>
    <a href="#About">Верую</a>
    <button type="button" onClick={leave}>
      Изход
    </button>
  </>
);

function show() {
  const { container } = render(
    <>
      <Header
        home={{ href: '/', label: 'Към началото', mark: '/mark.webp' }}
        links={LINKS}
        menuLabel="Разбор"
        tools={<button type="button">А+</button>}
      />
      <p>Страница</p>
    </>,
  );
  const menu = container.querySelector('details');
  if (!menu) throw new Error('There is no menu for phones.');
  return { container, menu, button: within(menu).getByText('Разбор') };
}

it('leads home and to every part, on wide screens and on phones', async () => {
  const { container } = show();
  expect(screen.getByRole('link', { name: 'Към началото' }).getAttribute('href')).toBe('/');
  for (const list of container.querySelectorAll('nav')) {
    const links = [...list.querySelectorAll('a')];
    expect(links.map((link) => [link.getAttribute('href'), link.textContent])).toEqual([
      ['#Video', 'Сборник'],
      ['#About', 'Верую'],
    ]);
  }
  expect(await accessibilityProblems(container)).toEqual([]);
});

it('opens on phones, and closes once a place is chosen', async () => {
  const { menu, button } = show();
  await userEvent.click(button);
  expect(menu.open).toBe(true);
  await userEvent.click(within(menu).getByText('Верую'));
  expect(menu.open).toBe(false);
});

it('stays open while its buttons are used', async () => {
  const { menu, button } = show();
  await userEvent.click(button);
  await userEvent.click(within(menu).getByText('А+'));
  await userEvent.click(within(menu).getByText('Изход'));
  expect(leave).toHaveBeenCalledOnce();
  expect(menu.open).toBe(true);
});

it('closes when the reader turns to the page', async () => {
  const { menu, button } = show();
  await userEvent.click(screen.getByText('Страница'));
  expect(menu.open).toBe(false);
  await userEvent.click(button);
  await userEvent.click(screen.getByText('Страница'));
  expect(menu.open).toBe(false);
});

it('closes with Escape and gives the focus back, and ignores other keys', async () => {
  const { menu, button } = show();
  await userEvent.click(button);
  await userEvent.keyboard('{ArrowDown}');
  expect(menu.open).toBe(true);
  await userEvent.keyboard('{Escape}');
  expect(menu.open).toBe(false);
  expect(document.activeElement).toBe(button);
});

it('stops listening when it leaves the page', async () => {
  const { unmount } = render(
    <Header
      home={{ href: '/', label: 'Към началото', mark: '/mark.webp' }}
      links={LINKS}
      menuLabel="Разбор"
      tools={null}
    />,
  );
  unmount();
  await userEvent.keyboard('{Escape}');
  expect(document.querySelector('details')).toBeNull();
});
