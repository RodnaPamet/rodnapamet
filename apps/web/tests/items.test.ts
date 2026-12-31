import { randomUUID } from 'node:crypto';
import * as api from '@rodnapamet/contracts';
import { beforeEach, expect, it } from 'vitest';
import { ANA, BOYAN, join, theDatabase } from './people.ts';

let boyan: Awaited<ReturnType<typeof join>>;

beforeEach(async () => {
  boyan = await join(BOYAN);
  await boyan.ask(api.fillInProfile, { body: { name: 'Боян Примеров', bornOn: '1980-05-24' } });
});

/** Nothing has been told yet. */
const EMPTY: api.DraftWish = {
  ...{ kind: 'photo', title: null, description: null, dated: null, date: null, settlements: [] },
  ...{ holder: null, institution: null, source: null, rights: null, rightsNote: null },
  ...{ language: null, showsLiving: null, mentions: [] },
};

const TOLD: api.DraftWish = {
  ...EMPTY,
  ...{ title: 'Жътва край реката', dated: 'около 1935', date: { edtf: '1935~', calendar: null } },
  ...{ holder: 'contributor', rights: 'own_work', showsLiving: false },
  mentions: [
    {
      ...{ role: 'shown', name: 'Донка Примерова', declared: 'deceased' },
      ...{ bornIn: 1880, diedIn: 1951, position: { x: 500, y: 300 } },
    },
  ],
};

const begin = async () => ({
  params: await boyan.ask(api.beginItem, { body: { kind: 'photo' } }),
});

it('keeps a draft from the first word to the last, and shows it in the list', async () => {
  const { params } = await begin();
  expect(await boyan.ask(api.openOwnItem, { params })).toMatchObject({
    ...{ state: 'draft', files: [], places: [], mentions: [], facts: { title: null } },
  });

  await boyan.ask(api.keepDraft, { params, body: TOLD });

  const { mentions, ...facts } = TOLD;
  const item = await boyan.ask(api.openOwnItem, { params });
  expect(item).toMatchObject({ facts, mentions });
  const id = item.mentions[0]?.id ?? '';
  await boyan.ask(api.keepDraft, {
    params,
    body: { ...TOLD, mentions: mentions.map((mention) => ({ ...mention, id })) },
  });
  expect((await boyan.ask(api.openOwnItem, { params })).mentions[0]?.id).toBe(id);
  expect(await boyan.ask(api.listOwnItems, { query: {} })).toMatchObject({
    items: [{ id: params.id, title: TOLD.title, state: 'draft', first: null }],
    next: null,
  });
});

it('names what is wrong or missing, in the words of the form', async () => {
  const { params } = await begin();
  const wrong = { ...TOLD, date: { edtf: '3035', calendar: null }, settlements: ['999999'] };
  await expect(boyan.ask(api.keepDraft, { params, body: wrong })).rejects.toMatchObject({
    ...{ code: 'bad_request', details: { fields: ['body.date', 'body.settlements'] } },
  });
  await boyan.ask(api.keepDraft, { params, body: { ...TOLD, title: null } });
  await expect(boyan.ask(api.sendItem, { params })).rejects.toMatchObject({
    ...{ code: 'bad_request', details: { fields: ['body.title', 'body.files'] } },
  });
});

it('is sent, taken back and removed', async () => {
  const { params } = await begin();
  await boyan.ask(api.keepDraft, { params, body: TOLD });
  await theDatabase().admin.query(
    `INSERT INTO archive_file (id, item_id, member_id, position, type, size, fingerprint, state,
       begun_at, touched_at, arrived_at, checked_at, width, height)
     SELECT gen_random_uuid(), id, member_id, 1, 'image/jpeg', 9, sha256('a'), 'ready', now(), now(),
       now(), now(), 900, 600 FROM archive_item`,
  );
  const stateOf = async () => (await boyan.ask(api.openOwnItem, { params })).state;

  await expect(boyan.ask(api.sendItem, { params })).resolves.toEqual({});
  expect(await stateOf()).toBe('uploaded');
  await expect(boyan.ask(api.keepDraft, { params, body: TOLD })).rejects.toMatchObject({
    code: 'conflict',
  });
  const { items } = await boyan.ask(api.listOwnItems, { query: {} });
  expect(items[0]?.first?.views).toEqual(['small', 'medium', 'original']);

  await boyan.ask(api.takeItemBack, { params });
  expect(await stateOf()).toBe('draft');
  await boyan.ask(api.removeItem, { params });
  await expect(stateOf()).rejects.toMatchObject({ code: 'not_found' });
  expect((await boyan.ask(api.listOwnItems, { query: {} })).items).toEqual([]);
});

it('writes down who agrees to be seen, by a tap or with a slip', async () => {
  const { params } = await begin();
  await boyan.ask(api.keepDraft, { params, body: { ...TOLD, showsLiving: true } });
  const says = (way: 'spoken' | 'tap', member = boyan) => {
    const body = { id: randomUUID(), way, textVersion: 1, language: 'bg' } as const;
    return member.ask(api.agreeToPicture, { params, body });
  };

  expect(await says('tap')).toEqual({ code: null });
  const { code } = await says('spoken');

  const { consents } = await boyan.ask(api.openSlip, { body: { code: code ?? '' } });
  expect(consents).toMatchObject([{ purpose: 'photo', way: 'spoken' }]);
  expect((await boyan.ask(api.openOwnItem, { params })).consents).toMatchObject(
    ['tap', 'spoken'].map((way) => ({ way, worth: 'stands' })),
  );
  const child = await join(ANA);
  await expect(says('tap', child)).rejects.toMatchObject({ code: 'forbidden' });
});

it('can be brought for somebody who has no account, once they agree', async () => {
  const { params } = await begin();
  const add = (member = boyan, id: string = randomUUID()) =>
    member.ask(api.addGiver, { body: { id, way: 'spoken', textVersion: 1, language: 'bg' } });

  const giver = randomUUID();
  const { code } = await add(boyan, giver);
  await boyan.ask(api.keepDraft, { params, body: { ...TOLD, giver } });
  expect(await boyan.ask(api.openOwnItem, { params })).toMatchObject({
    ...{ giver, givers: [{ id: giver, way: 'spoken', givenAt: expect.any(String) as string }] },
  });
  const { consents } = await boyan.ask(api.openSlip, { body: { code } });
  expect(consents).toMatchObject([{ way: 'spoken' }]);

  const wrong = { params, body: { ...TOLD, giver: randomUUID() } };
  await expect(boyan.ask(api.keepDraft, wrong)).rejects.toMatchObject({
    ...{ code: 'bad_request', details: { fields: ['body.giver'] } },
  });
  await expect(add(await join(ANA))).rejects.toMatchObject({ code: 'forbidden' });
});

it('can be begun only by those who have told us their age, and seen by nobody else', async () => {
  const { params } = await begin();
  const ana = await join(ANA);
  await expect(ana.ask(api.beginItem, { body: { kind: 'photo' } })).rejects.toMatchObject({
    code: 'forbidden',
  });
  expect(await ana.ask(api.listOwnItems, { query: {} })).toEqual({ items: [], next: null });
  for (const ask of [api.openOwnItem, api.removeItem, api.takeItemBack] as const)
    for (const id of [params.id, randomUUID()])
      await expect(ana.ask(ask, { params: { id } })).rejects.toMatchObject({ code: 'not_found' });
});
