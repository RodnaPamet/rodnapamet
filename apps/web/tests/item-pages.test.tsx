// @vitest-environment jsdom
import { testDatabase, type TestDatabase } from '@rodnapamet/db/testing';
import { EXAMPLES, plantExamples } from '@rodnapamet/db/testing/examples';
import { plantAreas } from '@rodnapamet/db/testing/planters';
import { accessibilityProblems, teachDialogs } from '@rodnapamet/ui/testing';
import { cleanup, screen } from '@testing-library/react';
import { randomUUID } from 'node:crypto';
import { isHTTPAccessFallbackError } from 'next/dist/client/components/http-access-fallback/http-access-fallback';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { linkOf } from './area-pages.ts';
import { useDatabase } from './connect.ts';
import { show } from './show.tsx';

const { photo, book } = EXAMPLES;
const FREE = 'Авторските права са изтекли, така че може да се ползва свободно.';
let database: TestDatabase;

beforeAll(teachDialogs);

beforeEach(async () => {
  vi.resetModules();
  database = await testDatabase();
  await plantAreas(database);
  await plantExamples(database.admin, '12');
  useDatabase(database);
});

type Locale = 'bg' | 'en';

const load = () => import('../app/[locale]/arhiv/[item]/page.tsx');
const at = async (locale: Locale, item: string) => {
  const { visit } = await import('./root-params.ts');
  visit(locale);
  return { params: Promise.resolve({ locale, item }), searchParams: Promise.resolve({}) };
};

/** Opens the page of an item in place of the one before. */
async function open(item: string, locale: Locale = 'bg') {
  cleanup();
  const page = await load();
  show(await page.default(await at(locale, item)), locale);
}

const about = async (item: string, locale: Locale = 'bg') =>
  (await load()).generateMetadata(await at(locale, item));

const change = (sql: string, ...values: readonly string[]) =>
  database.admin.query(sql, [...values]);

/** What is written on the page, without the reader, which is closed. */
const written = () =>
  [...document.querySelectorAll('main :is(h1, p):not(dialog *)')].map((each) => each.textContent);

const pictures = () =>
  screen
    .getAllByRole('button', { name: /^Разгледайте/u })
    .map((button) => button.getAttribute('aria-label'));

/** What is known about the item, line by line. */
const facts = () =>
  [...document.querySelectorAll('main dt')].map((name) => [
    name.textContent,
    name.nextElementSibling?.textContent,
  ]);

it('shows a photograph with everything that is known about it', async () => {
  await open(photo);
  expect(written()).toEqual([
    'Сватбата на баба Донка',
    'Снимка от Белица',
    'Натиснете снимката, за да я видите на цял екран.',
    'Пред къщата в долната махала, след венчавката.',
    'На гърба пише кой е дошъл от другите села.',
    'Съобщете за грешка или нередност',
  ]);
  expect(facts()).toEqual([
    ['Кога', '3 март 1911 г. по стария календар'],
    ['Къде', 'Белица, село в община Трявна, област Габрово'],
    ['На снимката, отляво надясно', 'баба Донка (1891–1974), Стоян Примеров (род. 1889)'],
    ['Автор', 'Фотограф Примеров'],
    ['Източник', 'От албума на леля Стана'],
    ['Какво може да правите', FREE],
  ]);
  expect(linkOf('Белица')).toBe('/selo/belitsa-12#archive');
  expect(pictures()).toEqual(['Разгледайте: Снимка 1 от 2', 'Разгледайте: Снимка 2 от 2']);
  expect(screen.queryByRole('search')).toBeNull();
});

it('shows only the cover of a book, and says how many pages there are', async () => {
  await open(book);
  expect(pictures()).toEqual(['Разгледайте: Песни от нашия край']);
  expect(written()).toContain('Натиснете корицата, за да разлистите книгата. Има 120 страници.');
  expect(screen.getByRole('search').textContent).toBe('Търсене в текстаТърсете');
  expect(facts()).toEqual([
    ['Кога', '1903 г.'],
    ['Къде', 'Белица, село в община Трявна, област Габрово'],
    ['Оригинал', 'Читалището в селото'],
    ['Източник', 'Печатница „Примерна“, 1903'],
    ['Език', 'български'],
    ['Какво може да правите', FREE],
  ]);
});

it('says all of this in English as well', async () => {
  await open(photo, 'en');
  expect(facts().slice(0, 3)).toEqual([
    ['When', 'March 3, 1911 by the old calendar'],
    ['Where', 'Belitsa, village in Tryavna municipality, Gabrovo region'],
    ['In the picture, from left to right', 'баба Донка (1891–1974), Стоян Примеров (born 1889)'],
  ]);
  expect(linkOf('Belitsa')).toBe('/en/village/belitsa-12#archive');
});

it.each(['bg', 'en'] as const)('puts no obstacle in anybody’s way (%s)', async (locale) => {
  document.title = 'РоднаПамет';
  document.documentElement.lang = locale;
  for (const item of [photo, book]) {
    await open(item, locale);
    expect(await accessibilityProblems(document.documentElement)).toEqual([]);
  }
});

describe('what is not known', () => {
  it('is left out', async () => {
    await change('DELETE FROM person_mention');
    await change('DELETE FROM archive_item_settlement');
    await change(`UPDATE archive_item SET dated = NULL, date_edtf = NULL, earliest = NULL, latest = NULL,
      calendar = NULL, calendar_by = NULL, source = NULL, description = NULL`);
    await open(photo);
    expect(written()).toHaveLength(4);
    expect(facts()).toEqual([['Какво може да правите', FREE]]);
  });
});

describe('what other sites and search engines are told', () => {
  it('is the title with where it comes from', async () => {
    expect(await about(photo)).toEqual({
      title: 'Сватбата на баба Донка, снимка от Белица',
      alternates: expect.objectContaining({ canonical: `/arhiv/${photo}` }) as unknown,
      robots: { index: false },
    });
    expect((await about(book, 'en')).title).toBe('Песни от нашия край, book about Belitsa');
  });

  it('is also where the programs of libraries find it, unless there are living people on it', async () => {
    const forLibraries = async () => (await about(photo)).alternates?.types;
    expect(Object.values((await forLibraries()) ?? {})).toEqual([
      `/api/v1/archive/items/${photo}/manifest`,
    ]);
    await change('UPDATE archive_item SET shows_living = true WHERE id = $1', photo);
    expect(await forLibraries()).toBeUndefined();
  });
});

describe('there is no page', () => {
  const isMissing = (error: unknown) => isHTTPAccessFallbackError(error);

  it('of an item that is not published any more, or never was there', async () => {
    await change(`UPDATE archive_item SET state = 'hidden' WHERE id = $1`, photo);
    for (const item of [photo, randomUUID()]) {
      await expect(open(item)).rejects.toSatisfy(isMissing);
      await expect(about(item)).rejects.toSatisfy(isMissing);
    }
  });
});
