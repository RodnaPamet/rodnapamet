import { randomUUID } from 'node:crypto';
import type { Member, NameFact, PlaceFacts } from '@rodnapamet/domain';
import { describe, expect, it } from 'vitest';
import { lockPage, pageOf, rewritePage, type ReasonOfVersion } from '../src/corrections.ts';
import { findPlaces } from '../src/place-search.ts';
import { bringPlaces } from '../src/places.ts';
import {
  abroadOf,
  FORMER,
  listOf,
  listsOf,
  OHRI,
  OHRID,
  TOWN,
  VILLAGE,
} from './lists-of-places.ts';
import { PLANTERS } from './planters.ts';
import { newMember, testDatabase, type TestDatabase } from './setup/database.ts';

const NOW = new Date('2027-03-01T08:00:00Z');
const LISTS = listsOf(listOf(TOWN, VILLAGE), {
  ...{ names: [FORMER], abroad: abroadOf(OHRID), namesAbroad: [OHRI] },
});
const LOCAL: NameFact = {
  ...{ language: 'bg', name: 'Солниците', kind: 'local', since: null, until: null },
  source: 'members',
};

/** Two settlements in Bulgaria and one beyond it. */
async function world() {
  const db = await testDatabase();
  await bringPlaces(db, LISTS);
  const page = (id: string) => db.withSystem('test', (tx) => pageOf(tx, id));
  const rewrite = (id: string, change: Partial<PlaceFacts>, reason?: ReasonOfVersion) =>
    db.withSystem('test', async (tx) => {
      await lockPage(tx, id);
      const from = await pageOf(tx, id);
      if (from === undefined) throw new Error(`There is no page for ${id}.`);
      const to = { ...from.facts, ...change };
      return rewritePage(tx, id, { from, to, reason: reason ?? { source: 'A book' }, now: NOW });
    });
  const versions = async (id: string) => {
    const { rows } = await db.admin.query<{ number: number; content: PlaceFacts }>(
      'SELECT number, content, source, restored FROM settlement_version WHERE settlement = $1 ORDER BY number',
      [id],
    );
    return rows;
  };
  const found = async (typed: string) => {
    const { places } = await db.withViewer({ kind: 'visitor' }, (tx) => findPlaces(tx, typed, 5));
    return places.map(({ id }) => id);
  };
  return { db, page, rewrite, versions, found };
}

async function joined(db: TestDatabase): Promise<Member> {
  const member = newMember();
  await PLANTERS['member']?.(db, member);
  return member;
}

describe('the page of a settlement', () => {
  it('tells what our lists say until somebody corrects it', async () => {
    const { page, versions } = await world();
    expect(await page('1')).toEqual({
      ...{ name: 'Поморие', status: 'existing', version: 1, isNamedByUs: false },
      facts: {
        ours: null,
        point: { latitude: 42.5, longitude: 27.6 },
        names: [{ ...LOCAL, name: 'Анхиало', kind: 'former', until: 1934, source: 'wikidata' }],
        history: null,
      },
    });
    expect(await page('10000')).toMatchObject({ language: 'mk', facts: { ours: 'Охрид' } });
    expect(await versions('1')).toEqual([]);
  });

  it('is not there for a number without a settlement or for a part of another one', async () => {
    const { db, page } = await world();
    await db.admin.query(
      "UPDATE settlement SET status = 'merged', merged_into = '1' WHERE id = '2'",
    );
    expect(await page('2')).toBeUndefined();
    expect(await page('3')).toBeUndefined();
  });

  it('keeps every version, the first one with the first change', async () => {
    const { page, rewrite, versions, found } = await world();
    const before = await page('1');
    const history = { text: 'Солници от хиляди години.', source: 'A book' };
    const point = { latitude: 42.6, longitude: 27.7 };
    expect(await rewrite('1', { names: [LOCAL], history, point })).toBe(2);
    const after = await page('1');
    expect(after).toMatchObject({ version: 2, facts: { names: [LOCAL], history, point } });
    expect(await found('Солниците')).toEqual(['1']);
    expect(await found('Анхиало')).toEqual([]);

    // One action brings any of them back, as a new one, so that nothing gets lost.
    expect(await rewrite('1', { ...before?.facts }, { restored: 1 })).toBe(3);
    expect(await page('1')).toEqual({ ...before, version: 3 });
    expect(await found('Анхиало')).toEqual(['1']);
    expect(await versions('1')).toEqual([
      { number: 1, content: before?.facts, source: null, restored: null },
      { number: 2, content: after?.facts, source: 'A book', restored: null },
      { number: 3, content: before?.facts, source: null, restored: 1 },
    ]);
  });

  it('leaves the neighbouring pages as they are', async () => {
    const { page, rewrite } = await world();
    const others = await Promise.all([page('2'), page('10000')]);
    await rewrite('1', { names: [LOCAL] });
    expect(await Promise.all([page('2'), page('10000')])).toEqual(others);
  });

  it('gives a place beyond the borders another name of ours, and the old one still finds it', async () => {
    const { db, page, rewrite, found } = await world();
    await rewrite('10000', { ours: 'Лихнида' });
    await rewrite('10000', { ours: 'Белият град' });
    expect(await page('10000')).toMatchObject({ name: 'Белият град', version: 3 });
    expect(await found('Белият град')).toEqual(['10000']);
    expect(await found('Охрид')).toEqual(['10000']);
    expect(await found('Лихнида')).toEqual([]);
    const { rows } = await db.admin.query("SELECT name_latin FROM settlement WHERE id = '10000'");
    expect(rows).toEqual([{ name_latin: 'Beliyat grad' }]);

    await rewrite('10000', { ours: 'Охрид' }, { restored: 1 });
    expect(await page('10000')).toMatchObject({
      name: 'Охрид',
      facts: { names: [{ name: 'Ohri' }] },
    });
    const { rows: names } = await db.admin.query(
      "SELECT name, kind, source FROM settlement_name WHERE settlement = '10000' ORDER BY name",
    );
    expect(names).toEqual([
      { name: 'Ohri', kind: 'foreign', source: 'wikidata' },
      { name: 'Охрид', kind: 'present', source: 'wikidata' },
    ]);
  });

  it('never has the name of today among the other names', async () => {
    const { page, rewrite, versions } = await world();
    await rewrite('1', { names: [LOCAL, { ...LOCAL, name: 'Поморие' }] });
    expect((await page('1'))?.facts.names).toEqual([LOCAL]);
    expect((await versions('1')).at(-1)?.content.names).toEqual([LOCAL]);
  });
});

describe('newer lists', () => {
  it('leave what members have corrected', async () => {
    const { db, page, rewrite, found } = await world();
    await rewrite('1', { names: [LOCAL], point: { latitude: 42.6, longitude: 27.7 } });
    await rewrite('10000', { ours: 'Белият град', names: [] });
    const corrected = await Promise.all([page('1'), page('10000')]);
    expect(await bringPlaces(db, LISTS)).toEqual({ areas: 0, settlements: 0, names: 0 });

    const newer = { ...LISTS, names: [FORMER, { ...FORMER, name: 'Анхиало стар', until: 1900 }] };
    await bringPlaces(db, newer);
    expect(await Promise.all([page('1'), page('10000')])).toEqual(corrected);
    expect(await found('Солниците')).toEqual(['1']);
  });

  it('still bring what only the state decides', async () => {
    const { db, page, rewrite } = await world();
    await rewrite('1', { names: [LOCAL] });
    const renamed = listOf({ ...TOWN, name: 'Морен', nameLatin: 'Moren' }, VILLAGE);
    await bringPlaces(db, { ...LISTS, places: renamed });
    expect(await page('1')).toMatchObject({ name: 'Морен', facts: { names: [LOCAL] } });
  });
});

describe('what members suggest', () => {
  const suggest = (db: TestDatabase, { id }: Member, by: string = id, state = 'waiting') =>
    db.as(
      'rodnapamet_app',
      by,
      `INSERT INTO correction (id, member_id, settlement, changes, source, sent_at, state)
       VALUES ('${randomUUID()}', '${id}', '1', '{"point": {"before": null, "after": null}}',
         'A book', now(), '${state}')`,
    );

  it('is seen by nobody else, and nobody suggests in the name of another member', async () => {
    const { db } = await world();
    const [ana, boyan] = [await joined(db), await joined(db)];
    await suggest(db, ana);
    await expect(suggest(db, ana, boyan.id)).rejects.toThrow(/row-level security/u);
    const seen = async (by: string) =>
      (await db.as('rodnapamet_app', by, 'SELECT id FROM correction')).rows.length;
    expect([await seen(ana.id), await seen(boyan.id), await seen('')]).toEqual([1, 0, 0]);
  });

  it('is decided by the site alone, which tells nobody who decided', async () => {
    const { db } = await world();
    const ana = await joined(db);
    await suggest(db, ana);
    await expect(suggest(db, ana, ana.id, 'accepted')).rejects.toThrow(/row-level security/u);
    for (const sql of ["UPDATE correction SET state = 'accepted'", 'DELETE FROM correction']) {
      await expect(db.as('rodnapamet_app', ana.id, sql), sql).rejects.toThrow(/permission denied/u);
    }
    await expect(
      db.as('rodnapamet_app', ana.id, 'SELECT decided_by FROM correction'),
    ).rejects.toThrow(/permission denied/u);
  });

  it('gets a reason when it is declined, and only then', async () => {
    const { db } = await world();
    await suggest(db, await joined(db));
    const decide = (state: string, reason: string | null) =>
      db.admin.query(
        `UPDATE correction SET state = $1::correction_state, reason = $2, decided_at = now(),
           decided_by = gen_random_uuid()`,
        [state, reason],
      );
    await expect(decide('declined', null)).rejects.toThrow(/correction_/u);
    await expect(decide('accepted', 'Because it is right.')).rejects.toThrow(/correction_/u);
    await decide('declined', 'The book says something else.');
  });
});

describe('the versions of a page', () => {
  it('are for those who decide, not for everybody', async () => {
    const { db, rewrite } = await world();
    await rewrite('1', { names: [] });
    const ana = await joined(db);
    await expect(
      db.as('rodnapamet_app', ana.id, 'SELECT * FROM settlement_version'),
    ).rejects.toThrow(/permission denied/u);
  });
});
