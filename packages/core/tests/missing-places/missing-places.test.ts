import type { MissingPlaceWish } from '@rodnapamet/contracts';
import { plantAreas, plantNames } from '@rodnapamet/db/testing/planters';
import { MOST_WAITING_MISSING } from '@rodnapamet/domain';
import { describe, expect, it } from 'vitest';
import { listVersions, openPage } from '../../src/corrections/index.ts';
import {
  decideMissingPlace,
  listMissingPlaces,
  listOwnMissingPlaces,
  tellOfMissingPlace,
} from '../../src/missing-places/index.ts';
import { searchPlaces } from '../../src/places.ts';
import { team } from '../console/tools.ts';
import { happened } from '../notifications/happened.ts';

const [TRYAVNA, BELITSA, MERGED] = ['11', '12', '15'];
const REASON = 'Това е Белица, която вече има страница.';
const WISH: MissingPlaceWish = {
  ...{ name: 'Долна махала', kind: 'hamlet', status: 'abandoned', near: BELITSA },
  ...{ point: null, history: null, source: 'Разказ на баба ми, родена там.' },
};
const POINT = { latitude: 42.91, longitude: 25.52 };
const NEAR = { id: BELITSA, name: 'Белица', kind: 'village', municipality: 'Трявна' };

/** Our team with Ana, an admin, and Iva, a moderator, and Boyan, whose village is not on the site. */
async function village() {
  const all = await team();
  const { tools, database, clock } = all;
  await plantAreas(database);
  await plantNames(database);
  type Somebody = typeof all.ana;

  const waiting = async (who: Somebody, wish: Parameters<typeof listMissingPlaces>[1] = {}) =>
    listMissingPlaces(await who.now(), wish, tools);
  const own = async (who: Somebody) =>
    (await listOwnMissingPlaces((await who.now()).member, tools)).places;
  /** Tells of a place, and answers with the number of what was told. */
  const tell = async (who: Somebody, wish: Partial<MissingPlaceWish> = {}) => {
    clock.advance(1000);
    await tellOfMissingPlace((await who.now()).member, { ...WISH, ...wish }, tools);
    return (await own(who))[0]?.id ?? '';
  };
  const accept = async (who: Somebody, id: string) =>
    (await decideMissingPlace(await who.now(), id, { decision: 'accept' }, tools)).became;
  const decline = async (who: Somebody, id: string) =>
    decideMissingPlace(await who.now(), id, { decision: 'decline', reason: REASON }, tools);
  const acts = async () => {
    const { rows } = await database.admin.query<{ action: string; settlement: string }>(
      `SELECT action, settlement FROM audit_log WHERE action LIKE 'place%' ORDER BY action`,
    );
    return rows;
  };
  return { ...all, waiting, own, tell, accept, decline, acts };
}

describe('a member', () => {
  it('tells of a place that is missing, and reads that it has a page now', async () => {
    const { boyan, iva, tell, own, accept, clock } = await village();
    const id = await tell(boyan);
    const told = {
      ...{ id, name: 'Долна махала', kind: 'hamlet', status: 'abandoned', near: NEAR },
      ...{ sentAt: clock.now().toISOString(), state: 'waiting', decidedAt: null },
      ...{ reason: null, became: null },
    };
    expect(await own(boyan)).toEqual([told]);
    expect(await own(iva)).toEqual([]);

    clock.advance(1000);
    const became = await accept(iva, id);
    expect(became).toEqual({
      ...{ id: '30000', name: 'Долна махала', kind: 'hamlet', municipality: 'Трявна' },
    });
    const decidedAt = clock.now().toISOString();
    expect(await own(boyan)).toEqual([{ ...told, state: 'accepted', decidedAt, became }]);
  });

  it('reads why a place was not added', async () => {
    const { boyan, iva, tell, own, decline } = await village();
    expect(await decline(iva, await tell(boyan))).toEqual({ became: null });
    expect(await own(boyan)).toMatchObject([{ state: 'declined', reason: REASON, became: null }]);
  });

  it('has to name a place that the site has as the nearest', async () => {
    const { boyan, tell } = await village();
    for (const near of [MERGED, '999']) {
      await expect(tell(boyan, { near })).rejects.toMatchObject({
        ...{ code: 'bad_request', details: { fields: ['body.near'] } },
      });
    }
  });

  it('hears what cannot be right', async () => {
    const { boyan, tell } = await village();
    const wrong = { name: 'Lower Hamlet', status: 'existing' } as const;
    await expect(tell(boyan, wrong)).rejects.toMatchObject({
      ...{ code: 'bad_request', details: { fields: ['body.name', 'body.point'] } },
    });
    const far = { latitude: 41.5, longitude: 23.2 };
    await expect(tell(boyan, { point: far })).rejects.toMatchObject({
      ...{ code: 'bad_request', details: { fields: ['body.point'] } },
    });
  });

  it('has only so many waiting at the same time', async () => {
    const { boyan, iva, tell, decline } = await village();
    const first = await tell(boyan);
    for (let told = 1; told < MOST_WAITING_MISSING; told += 1) await tell(boyan);
    await expect(tell(boyan)).rejects.toMatchObject({ code: 'rate_limited' });
    await tell(iva);
    await decline(iva, first);
    await expect(tell(boyan)).resolves.toBeTruthy();
  });
});

describe('our team', () => {
  it('reads what members told of, the oldest first, beside places with a similar name', async () => {
    const { boyan, iva, tell, waiting } = await village();
    const history = 'Двайсет къщи край реката, напуснати около 1960 година.';
    const first = await tell(boyan, { name: 'Белица', history, point: POINT });
    const second = await tell(iva, { status: 'existing', point: POINT });
    const { places, next } = await waiting(iva);
    expect(next).toBeNull();
    expect(places).toMatchObject([
      {
        ...{ id: first, member: boyan.id, near: NEAR, history, point: POINT },
        ...{ source: WISH.source, alike: [{ ...NEAR, status: 'existing' }] },
      },
      { id: second, member: iva.id, status: 'existing', history: null },
    ]);
  });

  it('reads them in parts', async () => {
    const { boyan, iva, tell, waiting } = await village();
    const told: string[] = [];
    for (const who of [boyan, iva]) {
      for (let place = 0; place < 11; place += 1) told.push(await tell(who));
    }
    const first = await waiting(iva);
    expect(first.places.map(({ id }) => id)).toEqual(told.slice(0, 20));
    expect(first.next).toBe(told[19]);
    const rest = await waiting(iva, { after: told[19] });
    expect(rest).toMatchObject({ places: [{ id: told[20] }, { id: told[21] }], next: null });
  });

  it('gives the place a page that everybody finds, with the source in its first version', async () => {
    const { boyan, iva, tell, accept, tools, acts } = await village();
    const became = await accept(iva, await tell(boyan, { status: 'existing', point: POINT }));
    const id = became?.id ?? '';
    const { places } = await searchPlaces(tools.database, 'долна мах');
    expect(places).toMatchObject([{ id, name: 'Долна махала', nameLatin: 'Dolna mahala' }]);

    const { member, standing } = await boyan.now();
    const page = await openPage({ member, standing }, id, tools);
    expect(page).toMatchObject({ version: 1, facts: { ours: 'Долна махала', point: POINT } });
    const { versions } = await listVersions(await iva.now(), id, {}, tools);
    expect(versions).toMatchObject([{ number: 1, source: WISH.source, restored: null }]);
    expect(await acts()).toEqual([{ action: 'place_added', settlement: id }]);
    expect(await happened(tools.database)).toEqual([`place_added ${boyan.id} ${id}`]);
  });

  it('writes down near which place it declined one', async () => {
    const { boyan, iva, tell, decline, acts, waiting, database } = await village();
    await decline(iva, await tell(boyan, { near: TRYAVNA }));
    expect(await acts()).toEqual([{ action: 'place_declined', settlement: TRYAVNA }]);
    expect(await happened(database)).toEqual([`place_declined ${boyan.id} ${TRYAVNA}`]);
    expect((await waiting(iva)).places).toEqual([]);
  });

  it('hears nothing of what it has told of itself', async () => {
    const { iva, tell, accept, decline, database } = await village();
    await accept(iva, await tell(iva));
    await decline(iva, await tell(iva, { name: 'Горна махала' }));
    expect(await happened(database)).toEqual([]);
  });

  it('decides about each place once, also when two do so in the same moment', async () => {
    const { ana, boyan, iva, tell, accept, decline, database, acts } = await village();
    const id = await tell(boyan);
    const both = await Promise.allSettled([accept(ana, id), decline(iva, id)]);
    expect(both.map(({ status }) => status).sort()).toEqual(['fulfilled', 'rejected']);
    expect(both.find(({ status }) => status === 'rejected')).toMatchObject({
      reason: { code: 'conflict' },
    });
    await expect(accept(iva, id)).rejects.toMatchObject({ code: 'conflict' });

    const { rows } = await database.admin.query<{ added: number; accepted: number }>(
      `SELECT (SELECT count(*)::int FROM settlement WHERE id::int >= 30000) AS added,
              (SELECT count(*)::int FROM missing_place WHERE state = 'accepted') AS accepted`,
    );
    expect(rows[0]?.added).toBe(rows[0]?.accepted);
    expect(await acts()).toHaveLength(1);
    expect(await happened(database)).toHaveLength(1);
  });

  it('alone decides, and nobody else learns what there is', async () => {
    const { boyan, tell, accept, waiting, iva } = await village();
    const id = await tell(boyan);
    const nothing = '00000000-0000-4000-8000-000000000000';
    for (const asked of [id, nothing]) {
      await expect(accept(boyan, asked)).rejects.toMatchObject({ code: 'forbidden' });
    }
    await expect(waiting(boyan)).rejects.toMatchObject({ code: 'forbidden' });
    await expect(accept(iva, nothing)).rejects.toMatchObject({ code: 'not_found' });
  });
});
