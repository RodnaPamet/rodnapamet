// @vitest-environment jsdom
import { testDatabase, type TestDatabase } from '@rodnapamet/db/testing';
import { EXAMPLES, plantExamples } from '@rodnapamet/db/testing/examples';
import { plantAreas } from '@rodnapamet/db/testing/planters';
import { accessibilityProblems, teachDialogs } from '@rodnapamet/ui/testing';
import { act, cleanup, screen, within } from '@testing-library/react';
import { randomUUID } from 'node:crypto';
import { isHTTPAccessFallbackError } from 'next/dist/client/components/http-access-fallback/http-access-fallback';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { linkOf } from './area-pages.ts';
import { useDatabase } from './connect.ts';
import { show } from './show.tsx';

const { photo, book, talk } = EXAMPLES;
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

const PARTS = [
  () => import('../src/item/Listening.tsx'),
  () => import('../src/item/Pictures.tsx'),
  () => import('../src/item/FindWords.tsx'),
];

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
  // What only some items need comes in files of its own, one after the other.
  await act(() => Promise.all(PARTS.map((part) => part())));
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
    'Познавате ли някого на снимката?',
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

describe('a recording', () => {
  const heard = () =>
    within(screen.getByRole('list', { name: 'Какво има в записа' }))
      .getAllByRole('button')
      .map((button) => button.textContent);
  const speaks = async () => {
    await open(talk);
    return facts()[0];
  };

  it('can be listened to, from the beginning or from a question', async () => {
    await open(talk);
    expect(written()).toEqual([
      'Билки и песни от село',
      'Запис от Белица',
      'На места в записа нарочно е тихо, за да не се чуват хора, които не са дали съгласие. Устройството ви е наред.',
      'Прочетете какво се казва',
      'Изберете от списъка, за да слушате оттам.',
      'Записано на двора, под асмата.',
      'Съобщете за грешка или нередност',
    ]);
    expect(heard()).toEqual([
      'Тайната на здравото семейство е… Част 1, 0:00',
      'Любимата ми билка е… Част 1, 2:05',
      'Как се бере мащерка Част 1, 6:50',
      'Песен от седянката Част 2, 0:00',
    ]);
    expect(document.querySelector('audio')?.getAttribute('src')).toBe(
      `/api/v1/archive/items/${talk}/parts/1/sound`,
    );
  });

  it('can be read and searched once somebody has written down what is said', async () => {
    await open(talk);
    expect(screen.getByLabelText('Търсене в казаното')).toBeTruthy();
    await change(`DELETE FROM archive_text`);
    await open(talk);
    expect(screen.queryByText('Прочетете какво се казва')).toBeNull();
    expect(screen.queryByLabelText('Търсене в казаното')).toBeNull();
    expect(screen.getByText('На места в записа', { exact: false })).toBeTruthy();
  });

  it('says who speaks as far as they have agreed to it', async () => {
    await open(talk);
    expect(facts()).toEqual([
      ['Говорят', 'Ганка Примерова, на 82 години, от Белица; Човек на 79 години от област Габрово'],
      ['Вид', 'Отговори на въпросите на РоднаПамет'],
      ['Кога', '12 юни 2021 г.'],
      ['Къде', 'Белица, село в община Трявна, област Габрово'],
      ['Език', 'български'],
      ['Какво може да правите', expect.any(String)],
    ]);
  });

  it('has one line of names less for each that somebody takes back', async () => {
    await change(
      `INSERT INTO consent_withdrawal (consent_id, withdrawn_at, way)
       SELECT id, now(), 'code' FROM consent WHERE purpose = 'named'`,
    );
    expect(await speaks()).toEqual(['Говорят', 'Г. П.; Човек на 79 години от област Габрово']);
    await change(`UPDATE speaker SET age = NULL, home = NULL`);
    expect(await speaks()).toEqual(['Говорят', 'Г. П.; Човек, чието име не показваме']);
  });

  it('tells of one person, and of those who have died, in full', async () => {
    await change(`DELETE FROM speaker WHERE position = 2`);
    await change(`DELETE FROM person_mention WHERE role = 'speaks' AND name = 'Стоян Тайнев'`);
    await change(
      `INSERT INTO person_mention (id, item_id, member_id, role, name, declared, declared_by, born_in, died_in)
       SELECT gen_random_uuid(), id, member_id, 'made', 'Учителят Примеров', 'deceased', member_id, 1880, 1950
       FROM archive_item WHERE kind = 'audio'`,
    );
    await open(talk);
    expect(facts()[0]).toEqual(['Говори', 'Ганка Примерова, на 82 години, от Белица']);
    expect(facts()).toContainEqual(['Оператор', 'Учителят Примеров (1880–1950)']);
  });

  it.each([
    [`interview = 'story', story = 'legend'`, 'Легенда'],
    [`interview = 'story', story = 'other'`, 'Разказ'],
    [`interview = 'talk'`, 'Разговор'],
    [`interview = NULL`, undefined],
  ])('says what kind it is: %s', async (told, form) => {
    await change(`UPDATE archive_item SET ${told} WHERE kind = 'audio'`);
    await open(talk);
    expect(facts().find(([name]) => name === 'Вид')?.[1]).toBe(form);
  });

  it('has neither a list nor the name of a part when there is only one thing to hear', async () => {
    await change(`DELETE FROM recording_chapter WHERE second = 0 OR question IS NULL`);
    await change(`UPDATE archive_file SET item_id = $1 WHERE id::text LIKE '%5a92'`, photo);
    await open(talk);
    expect(heard()).toEqual(['Любимата ми билка е… 2:05']);
    await change(`DELETE FROM recording_chapter`);
    await open(talk);
    expect(screen.queryByRole('list', { name: 'Какво има в записа' })).toBeNull();
  });

  it('is offered to no other library', async () => {
    expect(JSON.stringify(await about(talk))).not.toContain('manifest');
  });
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
  for (const item of [photo, book, talk]) {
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
    expect(written()).toHaveLength(5);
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
