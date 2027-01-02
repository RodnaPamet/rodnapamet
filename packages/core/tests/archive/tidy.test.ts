import { randomUUID } from 'node:crypto';
import { expect, it } from 'vitest';
import { keyOf, sendItem, takeItemBack, tidyArchive } from '../../src/archive/index.ts';
import { happened } from '../notifications/happened.ts';
import { fileArchive } from './tools.ts';

const PHOTO = Buffer.from('a made-up photograph');
const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

/** The archive, and the keys of what lies in its storage. */
async function tidied() {
  const all = await fileArchive();
  const { quarantine, tools } = all;
  const kept = async () => {
    const keys = { unfinished: [] as string[], finished: [] as string[] };
    for await (const { key } of quarantine.unfinished()) keys.unfinished.push(key);
    for await (const { key } of quarantine.finished()) keys.finished.push(key);
    return keys;
  };
  return { ...all, kept, tidy: () => tidyArchive(tools) };
}

it('gives up a file with which nobody goes on for two weeks', async () => {
  const { clock, draft, announce, deliver, fileRow, kept, tidy } = await tidied();
  const item = await draft();
  const [left, continued] = [
    await announce(item, PHOTO),
    await announce(item, Buffer.from('another one')),
  ];
  clock.advance(10 * DAY);
  await deliver(continued.id, Buffer.from('another one'), [1]);
  clock.advance(5 * DAY);

  expect(await tidy()).toBe(false);

  expect(await fileRow(left.id)).toBeUndefined();
  expect(await fileRow(continued.id)).toMatchObject({ state: 'awaited' });
  expect(await kept()).toEqual({ unfinished: [keyOf(continued.id)], finished: [] });
});

it('removes a file whose row is gone, within two hours', async () => {
  const { ana, clock, database, draft, announce, bring, kept, tidy } = await tidied();
  const item = await draft();
  const id = await bring(item, PHOTO);
  const begun = await announce(item, Buffer.from('another one'));
  await tidy();
  expect(await kept()).toEqual({ unfinished: [keyOf(begun.id)], finished: [keyOf(id)] });

  await database.admin.query('DELETE FROM archive_item WHERE member_id = $1', [ana.id]);
  clock.advance(HOUR + 1);
  await tidy();

  expect(await kept()).toEqual({ unfinished: [], finished: [] });
});

it('leaves alone what has just come and may have a row in a moment', async () => {
  const { quarantine, kept, tidy } = await tidied();
  const key = keyOf(randomUUID());
  await quarantine.begin(key, 'image/jpeg');

  await tidy();

  expect(await kept()).toEqual({ unfinished: [key], finished: [] });
});

it('gives up an upload that another one has replaced', async () => {
  const { clock, quarantine, draft, announce, tidy } = await tidied();
  const { id } = await announce(await draft(), PHOTO);
  const older = await quarantine.begin(keyOf(id), 'image/jpeg');
  clock.advance(2 * HOUR);

  await tidy();

  expect(await quarantine.parts({ key: keyOf(id), id: older })).toBeUndefined();
  const left: string[] = [];
  for await (const { key } of quarantine.unfinished()) left.push(key);
  expect(left).toEqual([keyOf(id)]);
});

it('touches nothing that this program has not put there', async () => {
  const { clock, quarantine, kept, tidy } = await tidied();
  const key = 'incoming/by-hand';
  await quarantine.begin(key, 'image/jpeg');
  clock.advance(2 * HOUR);

  await tidy();

  expect((await kept()).unfinished).toEqual([key]);
});

it('goes through more files than fit in one question', async () => {
  const { clock, quarantine, draft, announce, kept, tidy } = await tidied();
  const { id } = await announce(await draft(), PHOTO);
  for (let number = 0; number < 220; number += 1)
    await quarantine.begin(keyOf(randomUUID()), 'image/jpeg');
  clock.advance(2 * HOUR);

  await tidy();

  expect((await kept()).unfinished).toEqual([keyOf(id)]);
});

it('gives up a draft that nobody has touched for a year, two weeks after its owner has heard', async () => {
  const { ana, clock, database, begin, keep, row, tidy } = await tidied();
  const [left, continued, saved] = [await begin(), await begin(), await begin()];
  clock.advance(300 * DAY);
  await keep(continued);
  clock.advance(52 * DAY);
  await tidy();
  await tidy();
  const told = [left, saved].map((item) => `draft_ending ${ana.id} ${item}`);
  expect((await happened(database)).sort()).toEqual(told.sort());

  await keep(saved);
  clock.advance(13 * DAY);
  await tidy();
  expect(await row(left)).toMatchObject({ state: 'draft' });
  clock.advance(2 * DAY);
  await tidy();

  expect(await row(left)).toMatchObject({ state: 'removed', title: null });
  expect(await row(continued)).toMatchObject({ state: 'draft' });
  expect(await row(saved)).toMatchObject({ state: 'draft' });
});

it('gives up no old draft of which its owner has not heard', async () => {
  const { clock, begin, row, tidy } = await tidied();
  const left = await begin();
  clock.advance(500 * DAY);

  await tidy();
  expect(await row(left)).toMatchObject({ state: 'draft' });
  clock.advance(15 * DAY);
  await tidy();

  expect(await row(left)).toMatchObject({ state: 'removed' });
});

it('tells again of a draft that was touched and left once more', async () => {
  const { clock, database, begin, keep, row, tidy } = await tidied();
  const left = await begin();
  clock.advance(352 * DAY);
  await tidy();
  await keep(left);
  clock.advance(366 * DAY);

  await tidy();

  expect(await row(left)).toMatchObject({ state: 'draft' });
  expect(await happened(database)).toHaveLength(2);
});

it('gives up nothing that was sent once', async () => {
  const { ana, clock, tools, begin, row, tidy } = await tidied();
  const [waiting, takenBack] = [await begin(), await begin()];
  for (const id of [waiting, takenBack]) await sendItem(ana, id, tools);
  await takeItemBack(ana, takenBack, tools);
  clock.advance(400 * DAY);

  await tidy();

  expect(await row(waiting)).toMatchObject({ state: 'uploaded' });
  expect(await row(takenBack)).toMatchObject({ state: 'draft' });
});

it('says when there are more old drafts than it gives up at once', async () => {
  const { ana, clock, database, tidy } = await tidied();
  await database.admin.query(
    `INSERT INTO archive_item (id, member_id, kind, begun_at, changed_at)
       SELECT gen_random_uuid(), $1, 'photo', $2, $2 FROM generate_series(1, 101)`,
    [ana.id, clock.now()],
  );
  clock.advance(400 * DAY);

  expect([await tidy(), await tidy()]).toEqual([true, false]);
  clock.advance(15 * DAY);
  expect([await tidy(), await tidy()]).toEqual([true, false]);

  const { rows } = await database.admin.query<{ state: string; count: number }>(
    'SELECT state, count(*)::int AS count FROM archive_item GROUP BY state',
  );
  expect(rows).toEqual([{ state: 'removed', count: 101 }]);
});

it('says when there are more consents to photographs that are gone', async () => {
  const { ana, clock, database, tidy } = await tidied();
  await database.admin.query(
    `INSERT INTO consent (id, member_id, purpose, thing_id, text_version, language, way, given_at)
       SELECT gen_random_uuid(), $1, 'photo', gen_random_uuid(), 1, 'bg', 'tap', $2
       FROM generate_series(1, 101)`,
    [ana.id, clock.now()],
  );

  expect([await tidy(), await tidy()]).toEqual([true, false]);

  const { rowCount } = await database.admin.query(
    `SELECT FROM consent_withdrawal WHERE way = 'gone'`,
  );
  expect(rowCount).toBe(101);
});

it('cleans the rows also where there is no storage for files', async () => {
  const { clock, tools, draft, announce, fileRow } = await tidied();
  const { id } = await announce(await draft(), PHOTO);
  clock.advance(15 * DAY);

  await tidyArchive({ database: tools.database, clock, quarantine: undefined });

  expect(await fileRow(id)).toBeUndefined();
});
