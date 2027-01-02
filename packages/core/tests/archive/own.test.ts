import { randomUUID } from 'node:crypto';
import { ITEMS_AT_ONCE } from '@rodnapamet/contracts';
import { MOST_DRAFTS, MOST_MENTIONS, MOST_SETTLEMENTS } from '@rodnapamet/domain';
import { describe, expect, it } from 'vitest';
import {
  beginItem,
  listOwnItems,
  removeOwnItem,
  sumUpOwnItems,
  sendItem,
  takeItemBack,
  type ItemDraft,
} from '../../src/archive/index.ts';
import { archive, BELITSA, DONKA, FACTS, MERGED, PHOTO, TRYAVNA } from './tools.ts';

describe('a draft', () => {
  it('begins with nothing but its kind', async () => {
    const { ana, tools, clock, open } = await archive();

    const id = await beginItem(ana, { kind: 'audio' }, tools);

    expect(await open(id)).toEqual({
      ...{ state: 'draft', changedAt: clock.now(), mentions: [], places: [], files: [] },
      ...{ consents: [], giver: null, givers: [], decision: null, covered: null },
      interview: { form: null, story: null, chapters: [], speakers: [], homes: [], written: [] },
      facts: {
        ...{ kind: 'audio', title: null, description: null, dated: null, date: null },
        ...{ settlements: [], holder: null, institution: null, source: null, rights: null },
        ...{ rightsNote: null, language: null, showsLiving: null },
      },
    });
  });

  it('may begin with its place', async () => {
    const { ana, tools, open } = await archive();

    const id = await beginItem(ana, { kind: 'album', settlement: BELITSA }, tools);

    expect(await open(id)).toMatchObject({
      facts: { kind: 'album', settlements: [BELITSA] },
      places: [{ id: BELITSA }],
    });
  });

  it.each([
    ['is not there', '99999'],
    ['is a part of another', MERGED],
  ])('does not begin with a place that %s', async (_, settlement) => {
    const { ana, database, tools } = await archive();

    await expect(beginItem(ana, { kind: 'photo', settlement }, tools)).rejects.toMatchObject({
      ...{ code: 'bad_request', details: { fields: ['body.settlement'] } },
    });
    const { rows } = await database.admin.query('SELECT 1 FROM archive_item');
    expect(rows).toEqual([]);
  });

  it('keeps what has been told so far, however little that is', async () => {
    const { clock, begin, keep, open } = await archive();
    const id = await begin({ mentions: [DONKA] });

    expect(await open(id)).toMatchObject({ facts: FACTS, mentions: [DONKA] });

    clock.advance(1000);
    const little = { title: null, date: null, dated: null, settlements: [], showsLiving: null };
    await keep(id, little);

    expect(await open(id)).toMatchObject({
      ...{ state: 'draft', changedAt: clock.now(), mentions: [] },
      facts: { ...FACTS, ...little },
    });
  });

  it('can be found by all the days that its date may mean', async () => {
    const { ana, begin, keep, row } = await archive();
    const id = await begin();

    // Nobody knows the calendar, so the last day is that of the old one.
    expect(await row(id)).toMatchObject({
      ...{ date_edtf: '1903-07', earliest: '1903-07-01', latest: '1903-08-13' },
      ...{ calendar: 'unknown', calendar_by: ana.id },
    });

    await keep(id, { date: { edtf: '../1940', calendar: null } });
    expect(await row(id)).toMatchObject({ earliest: null, latest: '1940-12-31', calendar: null });

    await keep(id, { date: null });
    expect(await row(id)).toMatchObject({ earliest: null, latest: null, calendar_by: null });
  });

  it('belongs to the places that were named last', async () => {
    const { begin, keep, open } = await archive();
    const id = await begin({ settlements: [BELITSA] });

    await keep(id, { settlements: [BELITSA, TRYAVNA] });
    expect((await open(id)).facts.settlements).toEqual([TRYAVNA, BELITSA]);

    await keep(id, { settlements: [TRYAVNA] });
    expect((await open(id)).facts.settlements).toEqual([TRYAVNA]);
  });

  const wrong: [string, Partial<ItemDraft>, string[]][] = [
    ['a date that nobody can read', { date: { edtf: 'лято', calendar: null } }, ['date']],
    ['a day without a calendar', { date: { edtf: '1903-07-02', calendar: null } }, ['date']],
    ['a place that is not there', { settlements: [BELITSA, '99999'] }, ['settlements']],
    ['a place that is a part of another', { settlements: [MERGED] }, ['settlements']],
    ['a place named twice', { settlements: [BELITSA, BELITSA] }, ['settlements']],
    [
      'too many places',
      { settlements: Array.from({ length: MOST_SETTLEMENTS + 1 }, () => BELITSA) },
      ['settlements'],
    ],
    [
      'too many people',
      { mentions: Array.from({ length: MOST_MENTIONS + 1 }, () => DONKA) },
      ['mentions'],
    ],
    [
      'somebody who died before they were born',
      { mentions: [DONKA, { ...DONKA, bornIn: 1960 }] },
      ['mentions.1.diedIn'],
    ],
    [
      'several things at once',
      {
        ...{ date: { edtf: 'лято', calendar: null }, settlements: [MERGED] },
        mentions: [{ ...DONKA, declared: 'living' }],
      },
      ['date', 'settlements', 'mentions.0.declared'],
    ],
  ];
  it.each(wrong)('refuses %s', async (_, changes, parts) => {
    const { begin, keep, open } = await archive();
    const id = await begin();

    await expect(keep(id, { title: 'Друго име', ...changes })).rejects.toMatchObject({
      code: 'bad_request',
      details: { fields: parts.map((part) => `body.${part}`) },
    });

    expect((await open(id)).facts.title).toBe(PHOTO.title);
  });
});

describe('what a member sees of their items', () => {
  it('names the places, and tells of each file how far it is', async () => {
    const { begin, open, plantFile, keep } = await archive();
    const id = await begin({ kind: 'album' });
    await keep(id, { kind: 'album', settlements: [BELITSA, TRYAVNA] });
    const refused = await plantFile(id, 'refused', 2);

    const item = await open(id);

    expect(item.places.toSorted((one, other) => one.id.localeCompare(other.id))).toEqual([
      { id: TRYAVNA, name: 'Трявна', kind: 'town', municipality: 'Трявна' },
      { id: BELITSA, name: 'Белица', kind: 'village', municipality: 'Трявна' },
    ]);
    expect(item.files).toMatchObject([
      { state: 'arrived', views: [] },
      { id: refused, state: 'refused', fault: 'incomplete', views: [] },
    ]);
    expect(item.files[0]).not.toHaveProperty('fault');
  });

  it('lists them with the last change first, and page by page', async () => {
    const { ana, boyan, tools, clock, begin, keep } = await archive();
    const ids: string[] = [];
    for (let count = 0; count < ITEMS_AT_ONCE + 2; count += 1) {
      clock.advance(1000);
      ids.unshift(await begin());
    }
    const removed = ids[3] ?? '';
    await removeOwnItem(ana, removed, tools);
    const left = ids.filter((id) => id !== removed);

    const first = await listOwnItems(ana, {}, tools);
    expect(first.items.map(({ id }) => id)).toEqual(left.slice(0, ITEMS_AT_ONCE));
    expect(first.items[0]).toMatchObject({ kind: 'photo', title: PHOTO.title, state: 'draft' });
    expect(first.items[0]?.first).toMatchObject({ state: 'arrived', type: 'image/jpeg' });
    const rest = await listOwnItems(ana, { after: first.next ?? expect.fail() }, tools);
    expect(rest).toMatchObject({ items: [{ id: left.at(-1) }], next: null });

    clock.advance(1000);
    await keep(left.at(-1) ?? '');
    expect((await listOwnItems(ana, {}, tools)).items[0]?.id).toBe(left.at(-1));
    expect((await listOwnItems(boyan, {}, tools)).items).toEqual([]);
  });

  it('lists the drafts and what has been sent apart, and counts both and the visits', async () => {
    const { database, ana, boyan, tools, begin, published } = await archive();
    const draft = await begin();
    const shown = await published();
    await database.admin.query(
      'INSERT INTO item_views (item_id, member_id, views) VALUES ($1, $2, 7)',
      [shown, ana.id],
    );
    const list = async (only: 'drafts' | 'sent') =>
      (await listOwnItems(ana, { only }, tools)).items.map(({ id, views }) => ({ id, views }));
    expect(await list('drafts')).toEqual([{ id: draft, views: 0 }]);
    expect(await list('sent')).toEqual([{ id: shown, views: 7 }]);
    const nothing = { drafts: 0, waiting: 0, published: 0, hidden: 0, views: 0 };
    expect(await sumUpOwnItems(ana, tools)).toEqual({
      ...{ ...nothing, drafts: 1, published: 1, views: 7 },
    });
    expect(await sumUpOwnItems(boyan, tools)).toEqual(nothing);
  });
});

describe('the people in an item', () => {
  /** An item with Donka in it, whose death our team has confirmed. */
  async function confirmed() {
    const all = await archive();
    const id = await all.begin({ mentions: [DONKA] });
    const donka = (await all.open(id)).mentions[0]?.id ?? expect.fail();
    await all.database.admin.query(`UPDATE person_mention SET confirmed_by = $1`, [randomUUID()]);
    const confirmations = async () =>
      (
        await all.database.admin.query<{ name: string; is: boolean }>(
          `SELECT name, confirmed_by IS NOT NULL AS is FROM person_mention ORDER BY name`,
        )
      ).rows;
    return { ...all, id, donka, confirmations };
  }

  it('stay confirmed while only their place in the picture changes', async () => {
    const { keep, open, id, donka, confirmations } = await confirmed();
    const petko = { ...DONKA, name: 'Петко Примеров', position: null };

    const moved = { ...DONKA, id: donka, role: 'made', position: { second: 75 } } as const;
    await keep(id, { mentions: [petko, moved] });

    expect((await open(id)).mentions).toContainEqual(expect.objectContaining(moved));
    expect(await confirmations()).toEqual([
      { name: DONKA.name, is: true },
      { name: petko.name, is: false },
    ]);

    await keep(id, { mentions: [{ ...moved, position: null }] });
    const [now] = (await open(id)).mentions;
    expect(now).toMatchObject({ id: donka });
    expect(now).not.toHaveProperty('position');
  });

  it.each([
    ['their name', { name: 'Донка Друга' }, { name: 'Донка Друга' }],
    ['what is declared of them', { declared: 'unknown', diedIn: null }, { declared: 'unknown' }],
    ['the year of their birth', { bornIn: 1881 }, { bornIn: 1881 }],
    ['the year of their death', { diedIn: 1952 }, { diedIn: 1952 }],
  ] as const)('are confirmed no longer once %s changes', async (_, change, seen) => {
    const { keep, open, id, donka, confirmations } = await confirmed();

    await keep(id, { mentions: [{ ...DONKA, id: donka, ...change }] });

    const [now, ...others] = (await open(id)).mentions;
    expect(others).toEqual([]);
    expect(now).toMatchObject(seen);
    expect(now?.id).not.toBe(donka);
    expect(await confirmations()).toMatchObject([{ is: false }]);
  });

  it('are each somebody of their own, also with one number for two', async () => {
    const { keep, open, id, donka, confirmations } = await confirmed();
    const same = { ...DONKA, id: donka };

    await keep(id, { mentions: [same, same] });

    const people = (await open(id)).mentions;
    expect(people.map((person) => person.id === donka).toSorted()).toEqual([false, true]);
    expect((await confirmations()).map(({ is }) => is).toSorted()).toEqual([false, true]);
  });

  it('are gone when they are not named any more', async () => {
    const { keep, id, rest } = await confirmed();

    await keep(id);

    expect(await rest()).toEqual({ people: 0, places: 1 });
  });

  it('cannot be taken from another item by their number', async () => {
    const { keep, begin, open, id, donka } = await confirmed();
    const other = await begin();

    await keep(other, { mentions: [{ ...DONKA, id: donka }] });

    expect((await open(id)).mentions).toMatchObject([{ id: donka }]);
    expect((await open(other)).mentions[0]?.id).not.toBe(donka);
  });
});

it('keeps a hundred drafts for a member, and no more', async () => {
  const { ana, boyan, tools, database } = await archive();
  await database.admin.query(
    `INSERT INTO archive_item (id, member_id, kind, begun_at, changed_at)
       SELECT gen_random_uuid(), $1, 'photo', now(), now() FROM generate_series(2, $2)`,
    [ana.id, MOST_DRAFTS],
  );
  const last = await beginItem(ana, { kind: 'photo' }, tools);

  await expect(beginItem(ana, { kind: 'photo' }, tools)).rejects.toMatchObject({
    code: 'rate_limited',
  });
  await beginItem(boyan, { kind: 'photo' }, tools);
  await removeOwnItem(ana, last, tools);
  await beginItem(ana, { kind: 'photo' }, tools);
});

describe('sending', () => {
  it('hands a whole item over, and nobody can change it then', async () => {
    const { ana, clock, tools, begin, keep, open, row } = await archive();
    const id = await begin();
    clock.advance(5000);

    await sendItem(ana, id, tools);

    expect(await open(id)).toMatchObject({ state: 'uploaded', changedAt: clock.now() });
    expect(await row(id)).toMatchObject({ sent_at: clock.now() });
    await expect(keep(id)).rejects.toMatchObject({ code: 'conflict' });
    await expect(sendItem(ana, id, tools)).rejects.toMatchObject({ code: 'conflict' });
  });

  it('says what is still missing, and leaves the draft', async () => {
    const { ana, tools, begin, open } = await archive();
    const id = await begin({ title: null, rights: null });

    await expect(sendItem(ana, id, tools)).rejects.toMatchObject({
      code: 'bad_request',
      details: { fields: ['body.title', 'body.rights'] },
    });

    expect((await open(id)).state).toBe('draft');
  });

  it('waits for all files to arrive', async () => {
    const { ana, tools, keep, open, plantFile, database } = await archive();
    const id = await beginItem(ana, { kind: 'photo' }, tools);
    await keep(id);
    const missing = { code: 'bad_request', details: { fields: ['body.files'] } };
    await expect(sendItem(ana, id, tools)).rejects.toMatchObject(missing);

    const file = await plantFile(id, 'awaited');
    await expect(sendItem(ana, id, tools)).rejects.toMatchObject(missing);
    await database.admin.query(
      "UPDATE archive_file SET state = 'arrived', arrived_at = now() WHERE id = $1",
      [file],
    );
    await sendItem(ana, id, tools);

    expect((await open(id)).state).toBe('uploaded');
  });

  it('is undone by taking the item back', async () => {
    const { ana, tools, begin, keep, open } = await archive();
    const id = await begin();
    await sendItem(ana, id, tools);

    await takeItemBack(ana, id, tools);
    await keep(id, { title: 'Друго име' });

    expect(await open(id)).toMatchObject({ state: 'draft', facts: { title: 'Друго име' } });
    await expect(takeItemBack(ana, id, tools)).rejects.toMatchObject({ code: 'conflict' });
  });
});

describe('removing', () => {
  it('leaves nothing but the number of the item', async () => {
    const { ana, tools, published, open, keep, row, rest } = await archive();
    const id = await published({ mentions: [DONKA] });

    await removeOwnItem(ana, id, tools);

    expect(await row(id)).toMatchObject({
      ...{ state: 'removed', title: null, description: null, dated: null, date_edtf: null },
      ...{ source: null, rights_note: null, institution: null },
    });
    expect(await rest()).toEqual({ people: 0, places: 0 });
    for (const again of [
      () => open(id),
      () => keep(id),
      () => sendItem(ana, id, tools),
      () => takeItemBack(ana, id, tools),
      () => removeOwnItem(ana, id, tools),
    ])
      await expect(again()).rejects.toMatchObject({ code: 'not_found' });
  });
});

describe('an item of somebody else', () => {
  it('is not there, whatever one tries', async () => {
    const { boyan, tools, begin, published, open, keep, row } = await archive();

    for (const id of [await begin(), await published(), randomUUID()]) {
      const before = await row(id);
      for (const attempt of [
        () => open(id, boyan),
        () => keep(id, {}, boyan),
        () => sendItem(boyan, id, tools),
        () => takeItemBack(boyan, id, tools),
        () => removeOwnItem(boyan, id, tools),
      ])
        await expect(attempt()).rejects.toMatchObject({ code: 'not_found' });
      expect(await row(id)).toEqual(before);
    }
  });
});
