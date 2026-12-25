import { randomUUID } from 'node:crypto';
import type { Member, MissingPlace, PlaceFacts } from '@rodnapamet/domain';
import { describe, expect, it } from 'vitest';
import { lockPage, pageOf, rewritePage } from '../src/corrections.ts';
import { addPlace } from '../src/missing.ts';
import { findPlaces } from '../src/place-search.ts';
import { bringPlaces } from '../src/places.ts';
import { abroadOf, listOf, listsOf, OHRID, TOWN, VILLAGE } from './lists-of-places.ts';
import { PLANTERS } from './planters.ts';
import { newMember, testDatabase, type TestDatabase } from './setup/database.ts';

const NOW = new Date('2027-03-01T08:00:00Z');
const LISTS = listsOf(listOf(TOWN, VILLAGE), { abroad: abroadOf(OHRID) });
const QUARTER: MissingPlace = {
  ...{ name: 'Долна махала', kind: 'quarter', status: 'existing' },
  point: { latitude: 42.87, longitude: 25.5 },
  ...{ history: 'Къщите са строени след пожара.', source: 'Баба ми' },
};
const [IN_BULGARIA, ABROAD] = [String(VILLAGE.id), String(OHRID.id)];

async function world() {
  const db = await testDatabase();
  await bringPlaces(db, LISTS);
  const add = (place: Partial<MissingPlace> = {}, near = IN_BULGARIA) =>
    db.withSystem('test', (tx) => addPlace(tx, { ...QUARTER, ...place }, { near, now: NOW }));
  const page = (id: string) => db.withSystem('test', (tx) => pageOf(tx, id));
  const found = async (typed: string) => {
    const { places } = await db.withViewer({ kind: 'visitor' }, (tx) => findPlaces(tx, typed, 5));
    return places;
  };
  return { db, add, page, found };
}

describe('a place that a member told us of', () => {
  it('gets a number after those of our lists, and each one its own', async () => {
    const { add } = await world();

    expect(await add()).toBe('30000');
    expect(await add()).toBe('30001');
    expect(await Promise.all([add(), add(), add()])).toHaveLength(3);
    expect(await add()).toBe('30005');
  });

  it('has a page that tells what the member wrote, and where it is known from', async () => {
    const { db, add, page } = await world();

    const id = await add();

    const facts = {
      ...{ ours: 'Долна махала', point: QUARTER.point, names: [] },
      history: { text: QUARTER.history, source: 'Баба ми' },
    };
    expect(await page(id)).toMatchObject({
      ...{ name: 'Долна махала', status: 'existing', version: 1, isNamedByUs: true, facts },
    });
    const { rows } = await db.admin.query(
      `SELECT number, content, source, restored, made_at FROM settlement_version WHERE settlement = $1`,
      [id],
    );
    expect(rows).toEqual([
      { number: 1, content: facts, source: 'Баба ми', restored: null, made_at: NOW },
    ]);
  });

  it('needs neither a point nor a story if nobody lives there any more', async () => {
    const { add, page } = await world();

    const id = await add({ status: 'abandoned', point: null, history: null });

    expect(await page(id)).toMatchObject({
      status: 'abandoned',
      facts: { point: null, history: null },
    });
  });

  it('belongs to the municipality of its neighbour, and a search finds it there', async () => {
    const { add, found } = await world();
    const [neighbour] = await found(VILLAGE.name);

    const [here, there] = [await add(), await add({ name: 'Рибарска махала' }, ABROAD)];

    expect(await found('долна махала')).toEqual([
      expect.objectContaining({
        ...{ id: here, kind: 'quarter', nameLatin: 'Dolna mahala', country: 'BG' },
        ...{ municipality: neighbour?.municipality, region: neighbour?.region },
      }),
    ]);
    expect(await found('рибарска махала')).toMatchObject([{ id: there, country: 'MK' }]);
  });

  it('can be corrected like any other, and its first version stays as the member wrote it', async () => {
    const { db, add, page, found } = await world();
    const id = await add();

    await db.withSystem('test', async (tx) => {
      await lockPage(tx, id);
      const from = (await pageOf(tx, id)) ?? expect.fail();
      const to: PlaceFacts = { ...from.facts, ours: 'Долната махала' };
      await rewritePage(tx, id, { from, to, reason: { source: 'Книга' }, now: NOW });
    });

    expect(await page(id)).toMatchObject({ name: 'Долната махала', version: 2 });
    const { rows } = await db.admin.query(
      'SELECT number, source FROM settlement_version WHERE settlement = $1 ORDER BY number',
      [id],
    );
    expect(rows).toEqual([
      { number: 1, source: 'Баба ми' },
      { number: 2, source: 'Книга' },
    ]);
    expect((await found('долна махала')).map((place) => place.id)).toContain(id);
    const names = await db.admin.query(
      'SELECT name, kind, source FROM settlement_name WHERE settlement = $1 ORDER BY kind',
      [id],
    );
    expect(names.rows).toEqual([
      { name: 'Долната махала', kind: 'present', source: 'members' },
      { name: 'Долна махала', kind: 'spelling', source: 'members' },
    ]);
  });

  it('stays as it is when newer lists come', async () => {
    const { db, add, page, found } = await world();
    const id = await add();
    const before = await page(id);

    await bringPlaces(db, listsOf(listOf(TOWN, { ...VILLAGE, name: 'Белица' }), LISTS));

    expect(await page(id)).toEqual(before);
    expect(await found('долна махала')).toMatchObject([{ id }]);
  });
});

describe('what members tell us of', () => {
  const tell = (db: TestDatabase, { id }: Member, by: string = id, state = 'waiting') =>
    db.as(
      'rodnapamet_app',
      by,
      `INSERT INTO missing_place (id, member_id, name, kind, status, near, source, sent_at, state)
       VALUES ('${randomUUID()}', '${id}', 'Мандрите', 'huts', 'abandoned', '${IN_BULGARIA}',
         'Баба ми', now(), '${state}')`,
    );

  it('is seen by nobody else, and nobody tells it in the name of another member', async () => {
    const { db } = await world();
    const [ana, boyan] = [await joined(db), await joined(db)];
    await tell(db, ana);
    await expect(tell(db, ana, boyan.id)).rejects.toThrow(/row-level security/u);
    const seen = async (by: string) =>
      (await db.as('rodnapamet_app', by, 'SELECT id FROM missing_place')).rows.length;
    expect([await seen(ana.id), await seen(boyan.id), await seen('')]).toEqual([1, 0, 0]);
  });

  it('is decided by the site alone, which tells nobody who decided', async () => {
    const { db } = await world();
    const ana = await joined(db);
    await tell(db, ana);
    await expect(tell(db, ana, ana.id, 'accepted')).rejects.toThrow(/row-level security|check/u);
    for (const sql of [
      "UPDATE missing_place SET state = 'accepted'",
      'DELETE FROM missing_place',
      'SELECT decided_by FROM missing_place',
    ]) {
      await expect(db.as('rodnapamet_app', ana.id, sql), sql).rejects.toThrow(/permission denied/u);
    }
  });

  it('gets a reason when it is declined, and a page when it is accepted', async () => {
    const { db } = await world();
    await tell(db, await joined(db));
    const decide = (state: string, reason: string | null, became: string | null) =>
      db.admin.query(
        `UPDATE missing_place SET state = $1::correction_state, reason = $2, became = $3,
           decided_at = now(), decided_by = gen_random_uuid()`,
        [state, reason, became],
      );
    await expect(decide('declined', null, null)).rejects.toThrow(/with_a_reason/u);
    await expect(decide('accepted', null, null)).rejects.toThrow(/became_one/u);
    await decide('accepted', null, IN_BULGARIA);
  });
});

async function joined(db: TestDatabase): Promise<Member> {
  const member = newMember();
  await PLANTERS['member']?.(db, member);
  return member;
}
