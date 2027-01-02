import { randomUUID } from 'node:crypto';
import { termsAsked, termsIn, VISITOR } from '@rodnapamet/domain';
import { describe, expect, it } from 'vitest';
import type { PrismaClient } from '../src/generated/client.ts';
import {
  anyEntry,
  countEntries,
  askForEntries,
  askForOldEntries,
  ENTRIES_ON_PAGE,
  entriesInTime,
  findEntries,
  forgetEntry,
  foundToShow,
  keepEntry,
  MOST_ENTRIES,
  surroundingsOf,
  textsToFind,
  type EntryToKeep,
  type ViewerTransaction,
} from '../src/index.ts';
import { PLANTERS, plantAreas, plantNames } from './planters.ts';
import { newMember, testDatabase } from './setup/database.ts';

async function world() {
  const db = await testDatabase();
  const ana = newMember();
  await PLANTERS['member']?.(db, ana);

  const item = async (state = 'published', title = 'Жътва', at = 'now()') => {
    const id = randomUUID();
    await db.admin.query(
      `INSERT INTO archive_item (id, member_id, state, kind, title, holder, rights, shows_living, begun_at, changed_at,
         sent_at, published_at)
       VALUES ($1, $2, $3, 'photo', $4, 'relative', 'own_work', false, now(), now(), now(), ${at})`,
      [id, ana.id, state, title],
    );
    return id;
  };
  const file = async (itemId: string, more: { position?: number; isRead?: boolean } = {}) => {
    const id = randomUUID();
    await db.admin.query(
      `INSERT INTO archive_file (id, item_id, member_id, position, type, size, fingerprint, state, begun_at, touched_at,
         arrived_at, checked_at, width, height, pages, reading)
       VALUES ('${id}', $1, $2, $3, 'image/jpeg', 1000, sha256(uuid_send('${id}')), 'ready', now(), now(), now(), now(),
         900, 600, 1, $4)`,
      [itemId, ana.id, more.position ?? 1, more.isRead ? 'done' : null],
    );
    return id;
  };
  const text = (fileId: string, body: string) =>
    db.admin.query(
      'INSERT INTO archive_text (file_id, page, body, hides_number) VALUES ($1, 1, $2, false)',
      [fileId, body],
    );
  const version = (fileId: string, number: number, body: string, isChecked: boolean) =>
    db.admin.query(
      `INSERT INTO text_version (file_id, page, number, body, is_checked, made_at) VALUES ($1, 1, $2, $3, $4, now())`,
      [fileId, number, body, isChecked],
    );
  const mention = (itemId: string) =>
    db.admin.query(
      `INSERT INTO person_mention (id, item_id, member_id, role, name, declared, declared_by)
       VALUES (gen_random_uuid(), $1, $2, 'shown', 'Донка Примерова', 'deceased', $2)`,
      [itemId, ana.id],
    );
  const keep = (id: string, words: Partial<EntryToKeep['words']> = {}, facets = ['kind:photo']) =>
    db.withSystem('Keep an entry in a test', (tx) => {
      const none = { title: [], people: [], about: [], texts: [] };
      return keepEntry(tx, { item: id, facets, words: { ...none, ...words } }, new Date());
    });
  const look = <Found>(ask: (tx: ViewerTransaction) => Promise<Found>) =>
    db.withViewer(VISITOR, ask);
  const find = (typed = '', more: Partial<Parameters<typeof findEntries>[1]> = {}) =>
    look((tx) => {
      const asked = { words: termsAsked(typed), family: [], all: [], some: [], page: 1 };
      return findEntries(tx, { ...asked, ...more });
    });
  /** The items of which the worker hears, each as often as it does. */
  const told = async () => {
    const { rows } = await db.admin.query<{ about: string }>(
      `DELETE FROM outbox WHERE name = 'archive_item.to_index' RETURNING aggregate_id AS about`,
    );
    return rows.map(({ about }) => about);
  };
  const entries = async () => {
    const { rows } = await db.admin.query<{ id: string }>(
      'SELECT item_id AS id FROM archive_entry',
    );
    return rows.map(({ id }) => id);
  };
  const change = (sql: string, id: string) => db.admin.query(sql, [id]);
  return { db, item, file, text, version, mention, keep, look, find, told, entries, change };
}

describe('the entry of an item', () => {
  it('is asked for when the item is published, and goes at once when it is not any more', async () => {
    const { item, keep, told, entries, change } = await world();
    const id = await item('in_review');
    await keep(id);
    expect(await entries()).toEqual([]);

    await change("UPDATE archive_item SET state = 'published' WHERE id = $1", id);
    expect(await told()).toEqual([id]);
    await keep(id);
    await keep(id, { title: ['жътв'] });
    expect(await entries()).toEqual([id]);

    await change("UPDATE archive_item SET state = 'hidden' WHERE id = $1", id);
    expect(await entries()).toEqual([]);
    expect(await told()).toEqual([]);
  });

  it('is written anew when a name changes, and is gone until then if it is doubtful again', async () => {
    const { item, mention, keep, told, entries, change } = await world();
    const id = await item();
    await mention(id);
    await keep(id);
    await change(
      'UPDATE person_mention SET confirmed_by = gen_random_uuid() WHERE item_id = $1',
      id,
    );
    expect(await told()).toEqual([id]);
    expect(await entries()).toEqual([id]);

    await change('UPDATE person_mention SET confirmed_by = NULL WHERE item_id = $1', id);
    expect(await told()).toEqual([id]);
    expect(await entries()).toEqual([]);

    await keep(id);
    await change('DELETE FROM person_mention WHERE item_id = $1', id);
    expect(await told()).toEqual([id]);
    expect(await entries()).toEqual([id]);
  });

  it('is asked for again for everything that is published', async () => {
    const { db, item, told } = await world();
    const id = await item();
    await item('in_review');
    expect(await told()).toEqual([]);
    expect(await db.withSystem('Ask in a test', askForEntries)).toBe(1);
    expect(await told()).toEqual([id]);
  });

  it('is asked for again when it is old, and not twice', async () => {
    const { db, item, keep, told } = await world();
    const [old, older, young] = [await item(), await item(), await item()];
    await Promise.all([old, older, young].map((id) => keep(id)));
    const daysAgo = (days: number, id: string) =>
      db.admin.query(
        `UPDATE archive_entry SET asked_at = now() - $1 * interval '1 day' WHERE item_id = $2`,
        [days, id],
      );
    await daysAgo(31, old);
    await daysAgo(40, older);
    await daysAgo(29, young);
    const now = new Date();
    const before = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
    const ask = () =>
      db.withSystem('Ask in a test', (tx) => askForOldEntries(tx, { before, now, most: 1 }));
    expect([await ask(), await told()]).toEqual([1, [older]]);
    expect([await ask(), await told()]).toEqual([1, [old]]);
    expect([await ask(), await told()]).toEqual([0, []]);
  });

  it('can be taken out, and takes no more words than the database can hold', async () => {
    const { db, item, keep, find, entries } = await world();
    const id = await item();
    const many = Array.from({ length: 60_000 }, (_, at) => `дума${String(at)}`);
    await keep(id, { title: [String.raw`o'neil\ `], texts: many });
    expect((await find('дума1')).items).toEqual([id]);
    expect((await find('дума59999')).items).toEqual([]);
    await db.withSystem('Take it out in a test', (tx) => forgetEntry(tx, id));
    expect(await entries()).toEqual([]);
  });

  it('is for the worker to write, and for nobody else', async () => {
    const { db, item, keep } = await world();
    await keep(await item());
    for (const sql of [
      'DELETE FROM archive_entry',
      "UPDATE archive_entry SET facets = '{all}'",
      "INSERT INTO archive_entry (item_id, published_at, facets, words, asked_at) VALUES (gen_random_uuid(), now(), '{a}', '', now())",
    ]) {
      const attempt = db.as('rodnapamet_app', undefined, sql);
      await expect(attempt, sql).rejects.toMatchObject({ code: '42501' });
    }
  });
});

describe('the texts that can be found', () => {
  it('are those that a person has typed or checked, each in its latest version', async () => {
    const { item, file, text, version, look, told } = await world();
    const id = await item();
    const texts = async (most?: number) => {
      const found = await look((tx) => textsToFind(tx, [id], most));
      return found.map(({ body }) => body);
    };

    const typed = await file(id);
    await text(typed, 'Писмо от фронта');
    const read = await file(id, { position: 2, isRead: true });
    await text(read, 'Прпчетено от програма');
    expect(await texts()).toEqual(['Писмо от фронта']);

    await version(read, 2, 'Прочетено от програма', false);
    expect(await texts()).toEqual(['Писмо от фронта']);
    await version(read, 3, 'Прочетено от човек', true);
    await version(typed, 2, 'Писмо от фронта, 1916', false);
    expect(await texts()).toEqual(['Писмо от фронта, 1916', 'Прочетено от човек']);
    expect(await texts(1)).toEqual(['Писмо от фронта, 1916']);
    expect(await told()).toEqual([id, id, id]);
  });

  it('can be asked for of several items at once, so many of each', async () => {
    const { item, file, text, look } = await world();
    const [first, second, hidden] = [await item(), await item(), await item('in_review')];
    for (const id of [first, second, hidden])
      for (const position of [1, 2, 3])
        await text(await file(id, { position }), `Страница ${String(position)}`);
    const found = await look((tx) => textsToFind(tx, [second, hidden, first], 2));
    const pages = ['Страница 1', 'Страница 2'];
    const of = (id: string) => found.filter((each) => each.item === id).map(({ body }) => body);
    expect([of(first), of(second), of(hidden)]).toEqual([pages, pages, []]);
    expect(await look((tx) => textsToFind(tx, []))).toEqual([]);
  });

  it('are of nobody while the item is not published', async () => {
    const { item, file, text, look } = await world();
    const id = await item('in_review');
    await text(await file(id), 'Писмо от фронта');
    expect(await look((tx) => textsToFind(tx, [id]))).toEqual([]);
  });
});

describe('looking for items', () => {
  it('finds all the words, also one that is only begun, and puts the best first', async () => {
    const { item, keep, find } = await world();
    const inText = await item();
    await keep(inText, { title: termsIn('Писмо'), texts: termsIn('жътвата на нивата') });
    const inTitle = await item();
    await keep(inTitle, { title: termsIn('Жътва на нивата') });
    expect(await find('жътва')).toEqual({ items: [inTitle, inText], count: 2, isMore: false });
    expect((await find('жътви писма')).items).toEqual([inText]);
    expect((await find('нив')).items).toEqual([inTitle, inText]);
    expect((await find('сватба')).items).toEqual([]);
  });

  it('looks for a family only among the people', async () => {
    const { item, keep, find } = await world();
    const named = await item();
    await keep(named, { people: termsIn('Донка Примерова') });
    const street = await item();
    await keep(street, { title: termsIn('Улица Примерова') });
    const family = termsAsked('Примеров');
    expect((await find('', { family })).items).toEqual([named]);
    expect((await find('улица', { family })).items).toEqual([]);
    expect((await find('Примерова')).count).toBe(2);
  });

  it('takes only what has all the facets, and one of the decades', async () => {
    const { item, keep, find } = await world();
    const old = await item();
    await keep(old, {}, ['kind:photo', 'place:1', 'decade:1910']);
    const newer = await item();
    await keep(newer, {}, ['kind:photo', 'place:2', 'decade:1930', 'decade:1940']);
    expect((await find('', { all: ['kind:photo', 'place:1'] })).items).toEqual([old]);
    expect((await find('', { some: ['decade:1920', 'decade:1930'] })).items).toEqual([newer]);
    expect((await find('', { all: ['place:1'], some: ['decade:1930'] })).items).toEqual([]);
  });

  it('gives the newest first, page after page, and does not count further than a thousand', async () => {
    const { db, keep, item, find, look } = await world();
    const newest = await item('published', 'Сватба', "now() + interval '1 day'");
    await keep(newest);
    await db.admin.query(
      `WITH new AS (
         INSERT INTO archive_item (id, member_id, state, kind, title, holder, rights, shows_living, begun_at, changed_at,
           sent_at, published_at)
         SELECT gen_random_uuid(), member_id, state, kind, title, holder, rights, shows_living, now(), now(), now(),
           now() - n * interval '1 minute' FROM archive_item, generate_series(1, $1::int) AS n
         RETURNING id, published_at
       )
       INSERT INTO archive_entry (item_id, published_at, facets, words, asked_at)
       SELECT id, published_at, '{kind:photo}', '', now() FROM new`,
      [MOST_ENTRIES],
    );
    const first = await find();
    expect(first).toMatchObject({ count: MOST_ENTRIES, isMore: true });
    expect(first.items[0]).toBe(newest);
    const second = await find('', { page: 2 });
    expect(new Set([...first.items, ...second.items]).size).toBe(2 * ENTRIES_ON_PAGE);
    const last = MOST_ENTRIES / ENTRIES_ON_PAGE;
    expect((await find('', { page: last })).items).toHaveLength(ENTRIES_ON_PAGE);
    expect((await find('', { page: last + 1 })).items).toEqual([]);
    const counted = await look((tx) => countEntries(tx, ['kind:book', 'kind:photo']));
    expect([...counted]).toEqual([['kind:photo', { count: MOST_ENTRIES, isMore: true }]]);
  });

  it('gives any one of a kind, if there is one', async () => {
    const { item, keep, look } = await world();
    const any = (facet: string) => look((tx) => anyEntry(tx, facet));
    expect(await any('kind:photo')).toBeUndefined();
    const both = [await item(), await item()];
    await Promise.all(both.map((id) => keep(id)));
    expect(both).toContain(await any('kind:photo'));
    expect(await any('kind:audio')).toBeUndefined();
  });
});

describe('the items of a settlement', () => {
  it('stand once each in their time, the oldest first, and what nobody can date at the end', async () => {
    const { item, keep, look } = await world();
    const add = async (...decades: readonly number[]) => {
      const id = await item();
      await keep(
        id,
        {},
        ['place:1', 'kind:photo', ...decades.map((year) => `decade:${year}`)].toSorted(),
      );
      return id;
    };
    const unknown = await add();
    const century = await add(1900, 1910, 1920, 1930);
    const aboutTheThirties = await add(1920, 1930, 1940);
    const about1939 = await add(1930, 1940);
    const oldest = await add(1880);
    await keep(await item(), {}, ['place:2', 'decade:1880']);

    const found = await look((tx) => entriesInTime(tx, { facets: ['place:1'], most: 8 }));
    expect(new Set(found.map(({ ofAll }) => ofAll))).toEqual(new Set([5]));
    const times = Map.groupBy(found, ({ decade }) => decade);
    expect([...times.keys()]).toEqual(['decade:1880', 'decade:1930', null]);
    const at = (decade: string | null) => new Set(times.get(decade)?.map((each) => each.item));
    expect(at('decade:1880')).toEqual(new Set([oldest]));
    expect(at('decade:1930')).toEqual(new Set([aboutTheThirties, about1939]));
    expect(at(null)).toEqual(new Set([unknown, century]));
  });

  it('are the newest few of each time, with the number of all', async () => {
    const { item, keep, look } = await world();
    const ids: string[] = [];
    for (const minutes of [1, 2, 3]) {
      const id = await item('published', 'Жътва', `now() - ${minutes} * interval '1 minute'`);
      await keep(id, {}, ['place:1', 'decade:1930']);
      ids.push(id);
    }
    const few = await look((tx) => entriesInTime(tx, { facets: ['place:1'], most: 2 }));
    expect(few.map((each) => each.item)).toEqual(ids.slice(0, 2));
    expect(few[0]).toMatchObject({ decade: 'decade:1930', ofDecade: 3, ofAll: 3 });
    expect(await look((tx) => entriesInTime(tx, { facets: ['place:2'], most: 2 }))).toEqual([]);
  });
});

describe('the list of what was found', () => {
  it('shows only what is published at this moment, in the order of the search', async () => {
    const { item, file, look } = await world();
    const first = await item();
    const hidden = await item('hidden');
    const last = await item('published', 'Сватба');
    await file(last, { position: 2 });
    const shown = await look((tx) => foundToShow(tx, [last, hidden, randomUUID(), first]));
    const nothing = {
      ...{ kind: 'photo', description: null, dated: null, edtf: null, calendar: null },
      ...{ settlements: [], width: null, height: null, seconds: null },
    };
    expect(shown).toEqual([
      { ...nothing, id: last, title: 'Сватба', width: 900, height: 600 },
      { ...nothing, id: first, title: 'Жътва' },
    ]);
    expect(await look((tx) => foundToShow(tx, []))).toEqual([]);
  });
});

describe('what is around a settlement', () => {
  it('is all its names and areas, also those of the settlement to which it belongs now', async () => {
    const { db, look } = await world();
    await plantAreas(db);
    await plantNames(db);
    const { settlements, areas, names } = await look((tx) => surroundingsOf(tx, ['15']));
    expect(settlements).toEqual(['11', '15']);
    expect(areas).toEqual(['GAB', 'GAB35']);
    expect(names).toEqual(
      expect.arrayContaining(['Горно Трявна', 'Трявна', 'Tryavna', 'Габрово', 'Gabrovo']),
    );
    expect(names).not.toContain('Севлиево');
    const nothing = { settlements: [], areas: [], names: [] };
    expect(await look((tx) => surroundingsOf(tx, []))).toEqual(nothing);
  });
});

describe('with many items', () => {
  it('no question reads the whole table', async () => {
    const { db } = await world();
    await db.admin.query('ALTER TABLE archive_entry DROP CONSTRAINT archive_entry_item_id_fkey');
    await db.admin.query(
      `INSERT INTO archive_entry (item_id, published_at, facets, words, asked_at)
       SELECT gen_random_uuid(), now() - n * interval '1 minute',
         ARRAY['kind:' || (ARRAY['photo', 'book', 'audio'])[1 + n % 3], 'place:' || n % 500, 'decade:' || 1880 + 10 * (n % 9)],
         array_to_tsvector(ARRAY['дума' || n % 900, 'село' || n % 700]), now()
       FROM generate_series(1, 30000) AS n`,
    );
    await db.admin.query('ANALYZE archive_entry');
    const planOf = (rest: string) =>
      db.withViewer(VISITOR, async (tx) => {
        const raw = tx as unknown as Pick<PrismaClient, '$queryRawUnsafe'>;
        const lines = await raw.$queryRawUnsafe<{ 'QUERY PLAN': string }[]>(
          `EXPLAIN SELECT item_id FROM archive_entry ${rest}`,
        );
        return lines.map((line) => line['QUERY PLAN']).join('\n');
      });
    for (const where of [
      "words @@ '''дума7'''",
      "facets @> '{kind:audio,place:12}'",
      "facets @> '{place:12}' AND facets && '{decade:1880,decade:1890}' AND words @@ '''дума7'':*'",
    ]) {
      expect(await planOf(`WHERE ${where}`), where).toContain(
        'Bitmap Index Scan on archive_entry_',
      );
    }
    const newest = await planOf('ORDER BY published_at DESC, item_id DESC LIMIT 20');
    expect(newest).toContain('archive_entry_published_at_item_id_idx');
  });
});
