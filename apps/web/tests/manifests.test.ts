import { openManifest, type Manifest } from '@rodnapamet/contracts';
import { testDatabase, type TestDatabase } from '@rodnapamet/db/testing';
import { EXAMPLES, plantExamples } from '@rodnapamet/db/testing/examples';
import { plantAreas } from '@rodnapamet/db/testing/planters';
import { randomUUID } from 'node:crypto';
import { beforeEach, expect, it, vi } from 'vitest';
import { connect, useDatabase } from './connect.ts';

const { photo, book } = EXAMPLES;
const FREE = {
  bg: ['Авторските права са изтекли, така че може да се ползва свободно.'],
  en: ['The copyright has expired, so anybody may use it freely.'],
};
let database: TestDatabase;

beforeEach(async () => {
  vi.resetModules();
  database = await testDatabase();
  await plantAreas(database);
  await plantExamples(database.admin, '12');
  useDatabase(database);
});

const open = (id: string, caller = connect()): Promise<Manifest> =>
  caller.ask(openManifest, { params: { id } });

const change = (sql: string, ...values: readonly string[]) =>
  database.admin.query(sql, [...values]);

/** The facts in a language, line by line. */
const facts = ({ metadata }: Manifest, language: 'bg' | 'en') =>
  metadata.map(({ label, value }) => [label[language]?.[0], (value[language] ?? value.none)?.[0]]);

it('gives other libraries what stands on the page of a photograph, in both languages', async () => {
  const manifest = await open(photo);
  const here = `https://www.rodnapamet.bg/api/v1/archive/items/${photo}`;
  expect(manifest).toMatchObject({
    ...{ id: `${here}/manifest`, type: 'Manifest', label: { none: ['Сватбата на баба Донка'] } },
    rights: 'http://creativecommons.org/publicdomain/mark/1.0/',
    requiredStatement: {
      label: { bg: ['Какво може да правите'], en: ['What you may do with it'] },
      value: FREE,
    },
    homepage: [
      { id: `https://www.rodnapamet.bg/arhiv/${photo}`, language: ['bg'] },
      { id: `https://www.rodnapamet.bg/en/archive/${photo}`, language: ['en'] },
    ],
    provider: [
      { id: 'https://www.rodnapamet.bg/', label: { bg: ['РоднаПамет'], en: ['RodnaPamet'] } },
    ],
    behavior: ['individuals'],
  });
  expect(facts(manifest, 'bg')).toEqual([
    ['Кога', '3 март 1911 г. по стария календар'],
    ['Къде', 'Белица, село в община Трявна, област Габрово'],
    ['На снимката, отляво надясно', 'баба Донка (1891–1974), Стоян Примеров (род. 1889)'],
    ['Автор', 'Фотограф Примеров'],
    ['Източник', 'От албума на леля Стана'],
  ]);
  expect(facts(manifest, 'en')).toEqual([
    ['When', 'March 3, 1911 by the old calendar'],
    ['Where', 'Belitsa, village in Tryavna municipality, Gabrovo region'],
    ['In the picture, from left to right', 'баба Донка (1891–1974), Стоян Примеров (born 1889)'],
    ['Author', 'Фотограф Примеров'],
    ['Source', 'От албума на леля Стана'],
  ]);
  const [first, second, ...others] = manifest.items;
  expect(first).toMatchObject({
    label: { bg: ['Снимка 1 от 2'], en: ['Photograph 1 of 2'] },
    ...{ width: 2400, height: 1800 },
    items: [{ items: [{ body: { id: `${here}/pages/1/views/large` } }] }],
  });
  expect(second?.items[0]?.items[0]?.body.id).toBe(`${here}/pages/2/views/large`);
  expect(others).toEqual([]);
});

it('gives a book with all its pages, two beside each other', async () => {
  const { behavior, items } = await open(book);
  expect(behavior).toEqual(['paged']);
  expect(items).toHaveLength(120);
  expect(items.at(-1)?.label).toEqual({ bg: ['Страница 120 от 120'], en: ['Page 120 of 120'] });
});

it('mentions nobody who may be living, and not that there is somebody', async () => {
  await change(
    `UPDATE person_mention SET declared = 'unknown', born_in = NULL WHERE died_in IS NULL`,
  );
  // On a photograph of 1911 even a child would not be living any more.
  await change(
    `UPDATE archive_item SET dated = '1960', date_edtf = '1960', earliest = '1960-01-01',
       latest = '1960-12-31', calendar = NULL, calendar_by = NULL WHERE id = $1`,
    photo,
  );
  const manifest = await open(photo);
  expect(facts(manifest, 'bg').map(([name]) => name)).toEqual([
    'Кога',
    'Къде',
    'На снимката',
    'Източник',
  ]);
  expect(facts(manifest, 'bg')[2]).toEqual(['На снимката', 'баба Донка (1891–1974)']);
  expect(JSON.stringify(manifest)).not.toContain('Примеров');
});

it('gives nothing with living people on it: they agreed only to the archive of their village', async () => {
  await change('UPDATE archive_item SET shows_living = true WHERE id = $1', photo);
  await expect(open(photo)).rejects.toMatchObject({ code: 'not_found' });
});

it('can be asked for by the page of another site, which also hears that there is nothing', async () => {
  const caller = connect({ origin: 'https://library.example' });
  await open(photo, caller);
  const headers = () => {
    const sent = caller.last()?.headers;
    return ['access-control-allow-origin', 'content-type', 'cache-control'].map((name) =>
      sent?.get(name),
    );
  };
  const type =
    'application/ld+json;profile="http://iiif.io/api/presentation/3/context.json"' as const;
  expect(headers()).toEqual(['*', type, expect.stringContaining('max-age=60')]);

  await change(`UPDATE archive_item SET state = 'hidden' WHERE id = $1`, photo);
  const refused = { code: 'not_found' };
  await expect(open(photo, caller)).rejects.toMatchObject(refused);
  const hidden = headers();
  expect(hidden.slice(0, 2)).toEqual(['*', 'application/json']);
  await expect(open(randomUUID(), caller)).rejects.toMatchObject(refused);
  expect(headers()).toEqual(hidden);
});

it('names a place once when two that it is about are one today', async () => {
  // Горно Трявна has become a part of Трявна.
  await change(
    `INSERT INTO archive_item_settlement (item_id, member_id, settlement)
     SELECT id, member_id, unnest(ARRAY['15', '11']) FROM archive_item WHERE id = $1`,
    photo,
  );
  const where = facts(await open(photo), 'bg')[1]?.[1];
  expect(where?.split('; ').toSorted()).toEqual([
    'Белица, село в община Трявна, област Габрово',
    'Трявна, град в община Трявна, област Габрово',
  ]);
});
