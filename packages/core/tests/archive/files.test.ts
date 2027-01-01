import { randomUUID } from 'node:crypto';
import { LARGEST_FILE, PART_SIZE } from '@rodnapamet/domain';
import { describe, expect, it, vi } from 'vitest';
import {
  addressesOf,
  beginFile,
  beginItem,
  checkFile,
  finishFile,
  keyOf,
  removeFile,
  sendItem,
} from '../../src/archive/index.ts';
import { madeUpPhoto } from '../../src/testing/index.ts';
import { fileArchive } from './tools.ts';

const PHOTO = madeUpPhoto();
const { signal } = new AbortController();
const digits = (digit: string) => digit.repeat(64);

/** A scan of three parts, the last one a little longer than nothing. */
const LARGE = Buffer.concat([
  Buffer.alloc(PART_SIZE, 'a'),
  Buffer.alloc(PART_SIZE, 'b'),
  Buffer.from('the end'),
]);

async function eventsOf({ database }: Awaited<ReturnType<typeof fileArchive>>) {
  const { rows } = await database.admin.query<{ name: string; about: string }>(
    'SELECT name, aggregate_id AS about FROM outbox',
  );
  return rows.filter(({ name }) => name.startsWith('archive_file.'));
}

describe('a file', () => {
  it('goes straight to the storage, and we learn that it is there', async () => {
    const all = await fileArchive();
    const { ana, clock, tools, draft, announce, deliver, fileRow, stored } = all;
    const file = await announce(await draft(), PHOTO);
    expect(file).toEqual({ id: file.id, state: 'awaited', missing: [1] });

    expect(await deliver(file.id, PHOTO, [1])).toEqual([200]);
    clock.advance(5000);
    const answer = await finishFile(ana, file.id, tools);

    expect(answer).toEqual({ id: file.id, state: 'arrived', missing: [] });
    expect(await fileRow(file.id)).toMatchObject({ state: 'arrived', arrived_at: clock.now() });
    expect(await stored(keyOf(file.id))).toEqual(PHOTO);
    expect(await eventsOf(all)).toEqual([{ name: 'archive_file.arrived', about: file.id }]);
  });

  it('goes on a week later where the connection broke', async () => {
    const { ana, clock, tools, draft, announce, deliver, stored } = await fileArchive();
    const item = await draft();
    const { id } = await announce(item, LARGE);
    await deliver(id, LARGE, [2]);

    // The browser says too early that everything is there.
    expect(await finishFile(ana, id, tools)).toEqual({ id, state: 'awaited', missing: [1, 3] });
    clock.advance(7 * 24 * 60 * 60 * 1000);
    expect(await announce(item, LARGE)).toEqual({ id, state: 'awaited', missing: [1, 3] });
    await deliver(id, LARGE, [3, 1]);

    expect(await finishFile(ana, id, tools)).toMatchObject({ state: 'arrived' });
    expect((await stored(keyOf(id)))?.equals(LARGE)).toBe(true);
  });

  it('begins anew if the storage has forgotten what had come', async () => {
    const { quarantine, draft, announce, deliver, fileRow } = await fileArchive();
    const item = await draft();
    const { id } = await announce(item, LARGE);
    await deliver(id, LARGE, [1, 2]);
    const { upload } = (await fileRow(id)) ?? {};
    await quarantine.giveUp({ key: keyOf(id), id: upload as string });

    expect(await announce(item, LARGE)).toEqual({ id, state: 'awaited', missing: [1, 2, 3] });
    expect(await deliver(id, LARGE, [1, 2, 3])).toEqual([200, 200, 200]);
  });

  it('has arrived also if we were stopped before we could write that down', async () => {
    const all = await fileArchive();
    const { ana, quarantine, tools, draft, announce, deliver, fileRow } = all;
    const item = await draft();
    const { id } = await announce(item, PHOTO);
    await deliver(id, PHOTO, [1]);
    const upload = { key: keyOf(id), id: (await fileRow(id))?.['upload'] as string };
    await quarantine.finish(upload, (await quarantine.parts(upload)) ?? []);

    expect(await announce(item, PHOTO)).toEqual({ id, state: 'awaited', missing: [] });
    const both = [await finishFile(ana, id, tools), await finishFile(ana, id, tools)];

    expect(both).toEqual(both.map(() => ({ id, state: 'arrived', missing: [] })));
    expect(await eventsOf(all)).toHaveLength(1);
  });

  it('arrives once, also when two windows say so at the same time', async () => {
    const all = await fileArchive();
    const { ana, tools, draft, announce, deliver } = all;
    const { id } = await announce(await draft(), PHOTO);
    await deliver(id, PHOTO, [1]);

    const answers = await Promise.allSettled([
      finishFile(ana, id, tools),
      finishFile(ana, id, tools),
    ]);

    expect(answers).toContainEqual(expect.objectContaining({ status: 'fulfilled' }));
    expect(await eventsOf(all)).toHaveLength(1);
  });

  it('is one file and one upload, also when two windows begin at the same time', async () => {
    const { quarantine, draft, announce } = await fileArchive();
    const item = await draft();

    const [one, other] = await Promise.all([announce(item, PHOTO), announce(item, PHOTO)]);

    expect(one).toEqual({ id: other.id, state: 'awaited', missing: [1] });
    let uploads = 0;
    for await (const { key } of quarantine.unfinished()) uploads += key === keyOf(one.id) ? 1 : 0;
    expect(uploads).toBe(1);
  });

  it('is asked for again if somebody begins it anew in the moment in which it is finished', async () => {
    const { ana, quarantine, tools, draft, announce, deliver, fileRow } = await fileArchive();
    const { id } = await announce(await draft(), PHOTO);
    await deliver(id, PHOTO, [1]);
    const upload = { key: keyOf(id), id: (await fileRow(id))?.['upload'] as string };
    const there = await quarantine.parts(upload);
    const parts = vi.fn(quarantine.parts).mockResolvedValueOnce(there).mockResolvedValue(undefined);

    const finish = finishFile(ana, id, { ...tools, quarantine: { ...quarantine, parts } });

    await expect(finish).rejects.toMatchObject({ code: 'conflict' });
    expect(await fileRow(id)).toMatchObject({ state: 'awaited' });
  });

  it('can be sent once more after we have refused it', async () => {
    const { ana, tools, draft, announce, deliver, fileRow, bring } = await fileArchive();
    const item = await draft();
    const first = await announce(item, PHOTO);
    await deliver(first.id, Buffer.from(PHOTO).fill('x', 0, 1), [1]);
    await finishFile(ana, first.id, tools);
    await checkFile(first.id, { ...tools, signal });

    const again = await bring(item, PHOTO);
    await checkFile(again, { ...tools, signal });

    expect(await fileRow(first.id)).toBeUndefined();
    expect(await fileRow(again)).toMatchObject({ state: 'ready' });
  });

  it('is not sent a second time to the same item', async () => {
    const { draft, bring, announce } = await fileArchive();
    const item = await draft();
    const id = await bring(item, PHOTO);

    expect(await announce(item, PHOTO)).toEqual({ id, state: 'arrived', missing: [] });
  });

  it('is not taken twice from the same member, who learns where it is', async () => {
    const { ana, tools, draft, bring, announce } = await fileArchive();
    const item = await draft();
    const id = await bring(item, PHOTO);

    await expect(announce(await draft(), PHOTO)).rejects.toMatchObject({
      ...{ code: 'conflict', details: { duplicateOf: item } },
    });

    await removeFile(ana, id, tools);
    expect(await announce(await draft(), PHOTO)).toMatchObject({ state: 'awaited' });
  });

  it('is not taken if everybody can see it already, and who sends it learns where', async () => {
    const { ana, boyan, tools, database, draft, keep, bring, move, announce } = await fileArchive();
    const item = await draft();
    await keep(item);
    const id = await bring(item, PHOTO);
    await sendItem(ana, item, tools);
    await checkFile(id, { ...tools, signal });
    const theirs = await beginItem(boyan, { kind: 'photo' }, tools);
    const send = () => announce(theirs, PHOTO, { member: boyan });

    // Nobody learns what others send us before everybody can see it.
    const first = await send();
    expect(first).toMatchObject({ state: 'awaited' });
    await removeFile(boyan, first.id, tools);

    await move(item, 'server', 'processing');
    await move(item, 'server', 'published');
    await expect(send()).rejects.toMatchObject({ details: { duplicateOf: item } });
    const { rows } = await database.admin.query('SELECT FROM archive_file WHERE member_id = $1', [
      boyan.id,
    ]);
    expect(rows).toEqual([]);
  });

  it('that everybody can see has to be ready before it counts as a double', async () => {
    const { ana, tools, draft, keep, bring, move, boyan, announce } = await fileArchive();
    const item = await draft();
    await keep(item);
    await bring(item, PHOTO);
    await sendItem(ana, item, tools);
    await move(item, 'server', 'processing');
    await move(item, 'server', 'published');

    const theirs = await beginItem(boyan, { kind: 'photo' }, tools);
    expect(await announce(theirs, PHOTO, { member: boyan })).toMatchObject({ state: 'awaited' });
  });

  it('that we have refused does not stand in the way of another attempt', async () => {
    const { ana, tools, draft, announce, deliver } = await fileArchive();
    const first = await announce(await draft(), PHOTO);
    await deliver(first.id, Buffer.from(PHOTO).fill('x', 0, 1), [1]);
    await finishFile(ana, first.id, tools);
    await checkFile(first.id, { ...tools, signal });

    expect(await finishFile(ana, first.id, tools)).toEqual({
      ...{ id: first.id, state: 'refused', fault: 'incomplete', missing: [] },
    });
    expect(await announce(await draft(), PHOTO)).toMatchObject({ state: 'awaited' });
  });

  it('keeps its place among the files of the item', async () => {
    const { ana, tools, draft, announce, fileRow } = await fileArchive();
    const item = await draft('album');
    const [first, second] = [
      await announce(item, Buffer.from('first')),
      await announce(item, Buffer.from('second')),
    ];
    await removeFile(ana, first.id, tools);
    const third = await announce(item, Buffer.from('third'));

    expect(await fileRow(second.id)).toMatchObject({ position: 2 });
    expect(await fileRow(third.id)).toMatchObject({ position: 3 });
  });
});

describe('a file is refused', () => {
  const file = { type: 'image/jpeg', size: 1000, fingerprint: digits('a') } as const;

  it.each([
    ['a kind that the item does not hold', { type: 'audio/mpeg' as const }, 'type'],
    ['one that is too large', { size: LARGEST_FILE.picture + 1 }, 'size'],
    ['one with nothing in it', { size: 0 }, 'size'],
  ])('if it is %s', async (_, wrong, field) => {
    const { ana, tools, draft } = await fileArchive();

    const begun = beginFile(ana, { ...file, item: await draft(), ...wrong }, tools);

    await expect(begun).rejects.toMatchObject({
      code: 'bad_request',
      details: { fields: [`body.${field}`] },
    });
  });

  it('if the item has as many as it may have', async () => {
    const { ana, tools, draft } = await fileArchive();
    const item = await draft('photo');
    for (const digit of ['a', 'b'])
      await beginFile(ana, { ...file, item, fingerprint: digits(digit) }, tools);

    await expect(
      beginFile(ana, { ...file, item, fingerprint: digits('c') }, tools),
    ).rejects.toMatchObject({ details: { fields: ['body.files'] } });
  });

  it('if the member has no more room, counting what is still on its way', async () => {
    const { ana, boyan, tools, draft } = await fileArchive();
    const large = { ...file, type: 'application/pdf', size: LARGEST_FILE.pdf } as const;
    // Twenty gigabytes hold forty files of 500 MB and a little more.
    const item = await draft('book');
    for (let number = 0; number < 40; number += 1)
      await beginFile(
        ana,
        { ...large, item, fingerprint: String(number).padStart(64, '0') },
        tools,
      );

    const begin = (member: typeof ana, to: string, size: number = large.size) =>
      beginFile(member, { ...large, item: to, size, fingerprint: digits('f') }, tools);
    await expect(begin(ana, item)).rejects.toMatchObject({
      details: { fields: ['body.allowance'] },
    });
    const room = 20 * 1024 ** 3 - 40 * LARGEST_FILE.pdf;
    await expect(begin(ana, item, room + 1)).rejects.toMatchObject({ code: 'bad_request' });

    expect(await begin(ana, item, room)).toMatchObject({ state: 'awaited' });
    // Somebody else still has theirs.
    const theirs = await beginItem(boyan, { kind: 'book' }, tools);
    expect(await begin(boyan, theirs)).toMatchObject({ state: 'awaited' });
  });

  it('if the item has been sent already', async () => {
    const { ana, tools, begin, announce } = await fileArchive();
    const id = await begin();
    await sendItem(ana, id, tools);

    await expect(announce(id, PHOTO)).rejects.toMatchObject({ code: 'conflict' });
  });
});

describe('addresses for the parts of a file', () => {
  it('are given only for parts that the file has', async () => {
    const { ana, tools, draft, announce } = await fileArchive();
    const { id } = await announce(await draft(), LARGE);
    const ask = (...parts: number[]) => addressesOf(ana, { file: id, parts }, tools);

    expect((await ask(3, 1)).map(({ number }) => number)).toEqual([1, 3]);
    for (const wrong of [[0], [4], [1, 1]])
      await expect(ask(...wrong), String(wrong)).rejects.toMatchObject({
        code: 'bad_request',
        details: { fields: ['body.parts'] },
      });
  });

  it('are not given any more once the file has arrived', async () => {
    const { ana, tools, draft, bring } = await fileArchive();
    const id = await bring(await draft(), PHOTO);

    const asked = addressesOf(ana, { file: id, parts: [1] }, tools);

    await expect(asked).rejects.toMatchObject({ code: 'conflict' });
  });

  it('work for an hour', async () => {
    const { ana, clock, tools, quarantine, draft, announce } = await fileArchive();
    const { id } = await announce(await draft(), PHOTO);
    const [first] = await addressesOf(ana, { file: id, parts: [1] }, tools);
    clock.advance(61 * 60 * 1000);

    expect(await quarantine.receive(first?.address ?? '', PHOTO)).toBe(403);
  });
});

describe('taking a file out', () => {
  it('leaves nothing of it in the draft', async () => {
    const { ana, tools, draft, bring, fileRow } = await fileArchive();
    const id = await bring(await draft(), PHOTO);

    await removeFile(ana, id, tools);

    expect(await fileRow(id)).toBeUndefined();
    await expect(removeFile(ana, id, tools)).rejects.toMatchObject({ code: 'not_found' });
  });

  it('is not possible any more once the item has been sent', async () => {
    const { ana, tools, begin, plantFile } = await fileArchive();
    const id = await begin();
    const file = await plantFile(id);
    await sendItem(ana, id, tools);

    await expect(removeFile(ana, file, tools)).rejects.toMatchObject({ code: 'conflict' });
  });
});

it('shows nobody else that there is a file', async () => {
  const { boyan, tools, draft, announce, fileRow } = await fileArchive();
  const item = await draft();
  const { id } = await announce(item, PHOTO);
  const before = await fileRow(id);

  for (const file of [id, randomUUID()])
    for (const attempt of [
      () => addressesOf(boyan, { file, parts: [1] }, tools),
      () => finishFile(boyan, file, tools),
      () => removeFile(boyan, file, tools),
      () => announce(item, PHOTO, { member: boyan }),
    ])
      await expect(attempt()).rejects.toMatchObject({ code: 'not_found' });
  expect(await fileRow(id)).toEqual(before);
});
