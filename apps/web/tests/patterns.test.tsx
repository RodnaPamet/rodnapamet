// @vitest-environment jsdom
import { accessibilityProblems, teachDialogs } from '@rodnapamet/ui/testing';
import { cleanup, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import * as item from '../app/[locale]/obraztsi/arhiv/page.tsx';
import * as tree from '../app/[locale]/obraztsi/darvo/page.tsx';
import * as gallery from '../app/[locale]/obraztsi/page.tsx';
import * as empty from '../app/[locale]/obraztsi/prazno-selo/page.tsx';
import * as village from '../app/[locale]/obraztsi/selo/page.tsx';
import { routing } from '../src/i18n/routing.ts';
import { TEXTS } from '../src/patterns/texts.ts';
import { visit } from './root-params.ts';
import { show } from './show.tsx';

const PAGES = { gallery, village, empty, item, tree };

beforeAll(teachDialogs);

beforeEach(() => {
  vi.stubGlobal('matchMedia', () => ({ matches: true }));
});

const press = (name: string) => userEvent.click(screen.getByRole('button', { name }));
const heard = () => screen.getAllByRole('status').map(({ textContent }) => textContent);

describe('the samples', () => {
  it.each(Object.entries(PAGES))('%s has no obstacle and says it is made up', async (_, page) => {
    for (const locale of routing.locales) {
      show(<page.default />, locale);
      document.title = 'Образец';
      document.documentElement.lang = locale;
      expect(await accessibilityProblems(document.documentElement)).toEqual([]);
      expect(screen.getByText(TEXTS[locale].note)).toBeDefined();
      cleanup();
    }
  });

  it('have a title each, and are not for search engines', async () => {
    visit('bg');
    const about = await Promise.all(Object.values(PAGES).map((page) => page.generateMetadata()));
    expect(new Set(about.map(({ title }) => title)).size).toBe(about.length);
    for (const { robots } of about) expect(robots).toEqual({ index: false });
  });
});

describe('a village', () => {
  it('leads from its menu to parts that are there', () => {
    for (const page of [village, empty]) {
      show(<page.default />);
      const menu = screen.getByRole('navigation', { name: TEXTS.bg.villagePage.partsLabel });
      for (const link of within(menu).getAllByRole('link')) {
        expect(document.querySelector(link.getAttribute('href') ?? '')).not.toBeNull();
      }
      cleanup();
    }
  });

  it('asks for the first memory while it has none', () => {
    show(<empty.default />);
    const { title, action } = TEXTS.bg.villagePage.archiveEmpty;
    expect(screen.getByText(title)).toBeDefined();
    expect(screen.getByRole('link', { name: action }).getAttribute('href')).toBe('/obraztsi#forms');
  });
});

it('a form of a sample sends nothing and says so', async () => {
  show(<item.default />);
  expect(heard()).not.toContain(TEXTS.bg.nothingSaved);
  await press(TEXTS.bg.item.send);
  expect(heard()).toContain(TEXTS.bg.nothingSaved);
});

describe('taking something away', () => {
  const t = TEXTS.bg.index.removal;

  it('asks first, and does nothing when one goes back', async () => {
    show(<gallery.default />);
    await press(t.open);
    const question = screen.getByRole('dialog', { name: t.title });
    await userEvent.click(within(question).getByRole('button', { name: t.close }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.queryByText(t.done)).toBeNull();
  });

  it('can be taken back', async () => {
    show(<gallery.default />);
    await press(t.open);
    await press(t.confirm);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByText(t.done)).toBeDefined();
    expect(screen.getByRole('button', { name: t.open })).toHaveProperty('disabled', true);
    await press(t.undo);
    expect(screen.queryByText(t.done)).toBeNull();
    expect(screen.getByRole('button', { name: t.open })).toHaveProperty('disabled', false);
  });
});

describe('the editor of a tree', () => {
  const t = TEXTS.bg.tree;
  const side = () => screen.getByRole('region', { name: t.side });

  it('shows the nearest relatives of whoever is chosen, on the sheet or beside it', async () => {
    show(<tree.default />);
    expect(within(side()).getByRole('heading', { level: 2 }).textContent).toBe(
      t.people.kalina.name,
    );
    expect(within(side()).getByText(t.nobody)).toBeDefined();

    await userEvent.click(within(side()).getByRole('button', { name: t.people.donka.name }));
    const names = within(side()).getAllByRole('button');
    expect(names.map(({ textContent }) => textContent)).toEqual(
      ['iliya', 'mara', 'petar', 'elena', 'kalina', 'ivan'].map(
        (id) => t.people[id as keyof typeof t.people].name,
      ),
    );

    const sheet = screen.getByRole('region', { name: t.label });
    await userEvent.click(within(sheet).getByRole('button', { name: /^Асен/u }));
    expect(within(side()).getByRole('heading', { level: 2 }).textContent).toBe(t.people.asen.name);
  });

  it('draws the tree smaller and larger, up to a limit on both sides', async () => {
    show(<tree.default />);
    const isStopped = (name: string) =>
      screen.getByRole<HTMLButtonElement>('button', { name }).disabled;
    await press(t.larger);
    expect([isStopped(t.smaller), isStopped(t.larger)]).toEqual([false, true]);
    for (let step = 0; step < 3; step += 1) await press(t.smaller);
    expect([isStopped(t.smaller), isStopped(t.larger)]).toEqual([true, false]);
  });

  it('asks about a new relative, and forgets the news before the next one', async () => {
    show(<tree.default />);
    await press(t.add);
    const question = screen.getByRole('dialog', { name: t.adding.title });
    expect(
      within(question).getByRole('radio', { name: /^Да/u, checked: true }),
      'whoever is added counts as living until somebody says otherwise',
    ).toBeDefined();
    await userEvent.click(within(question).getByRole('button', { name: t.adding.send }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(heard()).toContain(TEXTS.bg.nothingSaved);

    await press(t.add);
    expect(heard()).not.toContain(TEXTS.bg.nothingSaved);
    await press(t.adding.close);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('is in the part for members: the menu leads out, and no button lies over the sheet', () => {
    const linksOut = () => screen.queryAllByRole('link', { name: 'Изход' }).length;
    const linksIn = () => screen.queryAllByRole('link', { name: 'Вход' }).length;
    const more = () => screen.queryByRole('button', { name: 'Още' });

    // Nothing has a height here, so the footer seems to be in sight. That would hide the button too.
    vi.stubGlobal('innerHeight', 0);
    show(<item.default />);
    const doors = linksIn();
    expect(doors).toBeGreaterThan(1);
    expect(linksOut()).toBe(0);
    expect(more()).not.toBeNull();
    cleanup();

    show(<tree.default />);
    expect(linksIn()).toBe(0);
    expect(linksOut()).toBe(doors);
    expect(more()).toBeNull();
  });
});
