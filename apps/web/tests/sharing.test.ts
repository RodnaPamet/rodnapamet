import { randomUUID } from 'node:crypto';
import * as api from '@rodnapamet/contracts';
import { expect, it } from 'vitest';
import { bring, connect } from './connect.ts';
import { ANA, BOYAN, join, theDatabase } from './people.ts';

const PAGE_OF_PHOTO = `INSERT INTO archive_file (id, item_id, member_id, position, type, size, fingerprint, state,
    upload, begun_at, touched_at, arrived_at, checked_at, width, height, checksum)
  SELECT gen_random_uuid(), id, member_id, 1, 'image/jpeg', 4000000, sha256('a photograph'), 'ready',
    'an upload', now(), now(), now(), now(), 900, 600, sha256('the whole photograph')
  FROM archive_item WHERE id = $1`;

/** Ana has a draft with a title and a picture, and Boyan has an account. */
async function draft() {
  const [ana, boyan] = [await join(ANA), await join(BOYAN)];
  for (const [member, name] of [
    [ana, 'Ана Примерова'],
    [boyan, 'Боян Примеров'],
  ] as const) {
    await member.ask(api.fillInProfile, { body: { name, bornOn: '1980-05-24' } });
  }
  const params = await ana.ask(api.beginItem, { body: { kind: 'photo' } });
  await theDatabase().admin.query(
    `UPDATE archive_item SET title = 'Жътва край реката', rights = 'own_work' WHERE id = $1`,
    [params.id],
  );
  await theDatabase().admin.query(PAGE_OF_PHOTO, [params.id]);
  return { ana, boyan, params };
}

it('shows a draft to whoever opens its link, until it is taken back', async () => {
  const { ana, boyan, params } = await draft();
  const { id: link, token } = await ana.ask(api.shareItem, { params });
  expect(await boyan.ask(api.openLink, { body: { token } })).toEqual({ id: link });
  expect(await boyan.ask(api.lookThrough, { params: { link } })).toMatchObject({
    isPublic: false,
    item: { title: 'Жътва край реката', pictures: [{ width: 900, height: 600 }] },
    ...{ places: [], homes: [] },
  });
  expect((await ana.ask(api.listLinks, { params })).links).toMatchObject([
    { id: link, openedBy: 'Боян Примеров', openedAt: expect.any(String) as string },
  ]);

  const picture = () =>
    bring(
      new Request(`https://example.test/api/v1/shared-items/${link}/pages/1/views/medium`, {
        headers: { cookie: boyan.cookies() },
      }),
    );
  const { status, headers } = await picture();
  expect([status, headers.get('cache-control')]).toEqual([307, 'no-store']);

  await ana.ask(api.withdrawLink, { params: { ...params, link } });
  expect((await picture()).status).toBe(404);
  await expect(boyan.ask(api.lookThrough, { params: { link } })).rejects.toMatchObject({
    code: 'not_found',
  });
  expect(await ana.ask(api.listLinks, { params })).toEqual({ links: [] });
});

it('says no more than where the item is, once everybody can see it', async () => {
  const { ana, boyan, params } = await draft();
  const { id: link, token } = await ana.ask(api.shareItem, { params });
  await boyan.ask(api.openLink, { body: { token } });
  // The way from a draft to everybody is the matter of other tests, and the trigger knows no shorter one.
  await theDatabase().admin.query(`SET session_replication_role = replica;
    UPDATE archive_item SET state = 'published', holder = 'contributor', shows_living = false,
      sent_at = now(), published_at = now();
    SET session_replication_role = origin`);
  expect(await boyan.ask(api.lookThrough, { params: { link } })).toEqual({
    isPublic: true,
    id: params.id,
  });
});

it('leads to no sound of a photograph', async () => {
  const { ana, boyan, params } = await draft();
  const { id: link, token } = await ana.ask(api.shareItem, { params });
  await boyan.ask(api.openLink, { body: { token } });
  const sound = `https://example.test/api/v1/shared-items/${link}/parts/1/sound`;
  const answer = await bring(new Request(sound, { headers: { cookie: boyan.cookies() } }));
  expect([answer.status, answer.headers.get('location')]).toEqual([404, null]);
});

it('counts a visit without a word about it, and sums up for the contributor', async () => {
  const { ana, params } = await draft();
  const visitor = connect();
  for (const id of [params.id, randomUUID()]) {
    expect(await visitor.ask(api.visitItem, { params: { id } })).toEqual({});
  }
  expect(await ana.ask(api.sumUpOwnItems)).toEqual({
    ...{ drafts: 1, waiting: 0, published: 0, hidden: 0, views: 0 },
  });
  expect(await ana.ask(api.listOwnItems, { query: { only: 'sent' } })).toMatchObject({ items: [] });
});
