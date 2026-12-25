// @vitest-environment jsdom
import type { PlacesOnMap } from '@rodnapamet/contracts';
import type * as Ui from '@rodnapamet/ui';
import { teachDialogs } from '@rodnapamet/ui/testing';
import { render, screen } from '@testing-library/react';
import type { ComponentProps } from 'react';
import { beforeAll, beforeEach, expect, it, vi } from 'vitest';
import {
  addresses,
  alert,
  answer,
  answers,
  dialog,
  press,
  startAfresh,
} from '../../tests/answers.ts';
import { OpenMap } from './OpenMap.tsx';

type Large = ComponentProps<typeof Ui.LargeMap>;

/** What the map would be drawn from. A real browser draws it in browser/map.test.ts. */
const drawn = vi.hoisted(() => vi.fn<(map: unknown) => void>());
vi.mock('@rodnapamet/ui', async (original) => ({
  ...(await original<typeof Ui>()),
  LargeMap: (map: Large) => {
    drawn(map);
    return map.children;
  },
}));

const point = { longitude: 25, latitude: 43 };
const existing = { ...point, status: 'existing' } as const;
const GABROVO = { kind: 'region', slug: 'gabrovo' } as const;
const PLACES: PlacesOnMap = {
  municipalities: [
    {
      id: 'GAB35',
      name: 'Трявна',
      slug: 'tryavna',
      country: 'BG',
      whole: GABROVO,
      places: [
        { ...existing, id: '11', name: 'Трявна', kind: 'town' },
        { ...point, id: '13', name: 'Пустото', kind: 'village', status: 'abandoned' },
      ],
    },
    { id: 'GAB29', name: 'Севлиево', slug: 'sevlievo', country: 'BG', whole: GABROVO, places: [] },
    {
      id: 'Q1',
      name: 'Чаталджа',
      slug: 'chataldzha',
      country: 'TR',
      whole: { kind: 'land', slug: 'iztochna-trakiya' },
      places: [{ ...existing, id: '10001', name: 'Лазаркьой', kind: 'village' }],
    },
  ],
};

const FOLDERS = { region: '/oblast', land: '/zemya', town: '/grad', village: '/selo' };

const show = (municipality?: string, locale: 'bg' | 'en' = 'bg', settlement?: string) =>
  render(
    <OpenMap
      still="/map/still/region/gabrovo.svg"
      address="/api/v1/place-points?language=bg"
      folders={FOLDERS}
      locale={locale}
      view={{ whole: GABROVO, municipality, settlement }}
      title="Област Габрово"
      label="Карта на Габрово"
      credits="Граници: Институт"
      words={{ open: 'Отвори картата', opening: 'Отваря се…', failed: 'Не се отвори.' }}
    />,
  );

const openMap = async (status = 200) => {
  answer(status, PLACES);
  press('Карта на Габрово Отвори картата');
  await screen.findByRole('dialog', { name: 'Област Габрово' });
  await vi.waitFor(() => {
    expect(drawn).toHaveBeenCalled();
  });
};
const last = () => drawn.mock.lastCall?.[0] as Large;
/** React draws the choice a moment after it is made. */
const isPicked = (id: string | undefined) =>
  vi.waitFor(() => {
    expect(last().picked).toBe(id);
  });
const pick = async (id: string | undefined) => {
  last().onPick(id);
  await isPicked(id);
};

beforeAll(teachDialogs);
beforeEach(() => {
  startAfresh();
  drawn.mockClear();
});

it('asks for the places only when the map is opened', async () => {
  show();
  expect(answers).not.toHaveBeenCalled();
  await openMap();
  expect(addresses()).toEqual(['/api/v1/place-points?language=bg']);
  const { places, first, chosen } = await last().content;
  expect(places.map(({ name, isTown }) => [name, isTown])).toEqual([
    ['Трявна', true],
    ['Пустото', false],
    ['Лазаркьой', false],
  ]);
  expect(first.map(({ id }) => id)).toEqual(['11', '13']);
  expect(chosen).toEqual(['GAB35', 'GAB29']);
});

it('begins with the municipality whose page it is on', async () => {
  show('tryavna');
  await openMap();
  expect((await last().content).chosen).toEqual(['GAB35']);
});

it('begins with the settlement whose page it is on, and says what that is', async () => {
  show('tryavna', 'bg', '13');
  await openMap();
  const { places, first } = await last().content;
  expect(first.map(({ id }) => id)).toEqual(['13']);
  // The others are there as well.
  expect(places).toHaveLength(3);
  await isPicked('13');
  expect(dialog().getByRole('link', { name: 'Пустото' }).getAttribute('href')).toBe('/selo/13');
});

it('says of a place what it is, and leads to its page and its municipality', async () => {
  show();
  await openMap();
  await pick('11');
  expect(
    dialog()
      .getAllByRole('paragraph')
      .map(({ textContent }) => textContent),
  ).toEqual(['Трявна', 'Град', 'Община Трявна']);
  const links = dialog().getAllByRole('link');
  expect(links.map((link) => link.getAttribute('href'))).toEqual([
    '/grad/11',
    '/oblast/gabrovo/tryavna',
  ]);

  await pick('13');
  expect(dialog().getByText('Някогашно селище')).toBeTruthy();
  await pick(undefined);
  expect(dialog().queryByRole('link')).toBeNull();
});

it('calls the municipalities of other countries what they are', async () => {
  show(undefined, 'en');
  await openMap();
  await pick('10001');
  const link = dialog().getByRole('link', { name: 'Чаталджа district' });
  expect(link.getAttribute('href')).toBe('/zemya/iztochna-trakiya/chataldzha');
});

it('hands on that the places did not come, and asks again when it is opened again', async () => {
  show();
  await openMap(503);
  await expect(last().content).rejects.toThrow();
  press('Затвори картата');
  expect(screen.queryByRole('dialog')).toBeNull();
  await openMap();
  expect((await last().content).places).toHaveLength(3);
});

it('says so when not even the map itself could be loaded', async () => {
  vi.doMock('./MapDialog.tsx', () => {
    throw new Error('offline');
  });
  vi.resetModules();
  const { OpenMap: Fresh } = await import('./OpenMap.tsx');
  render(
    <Fresh
      still="/a.svg"
      address="/api"
      folders={FOLDERS}
      locale="bg"
      view={{ whole: GABROVO }}
      title="Област Габрово"
      label="Карта"
      credits=""
      words={{ open: 'Отвори', opening: 'Отваря се…', failed: 'Не се отвори.' }}
    />,
  );
  press('Карта Отвори');
  expect(await alert()).toBe('Не се отвори.');
});
