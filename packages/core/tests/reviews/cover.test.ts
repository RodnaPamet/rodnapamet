import { randomUUID } from 'node:crypto';
import { MOST_HIDDEN, type HiddenPlace } from '@rodnapamet/domain';
import { describe, expect, it } from 'vitest';
import {
  checkFile,
  keptKey,
  leaveOut,
  openOwnItem,
  readFileText,
  settleItem,
} from '../../src/archive/index.ts';
import { madeUpPhoto, testLinks } from '../../src/testing/index.ts';
import { HOUR } from '../accounts/tools.ts';
import { granny } from '../archive/tools.ts';
import { reviews, reviewsOfFiles, reviewsOfTalks } from './tools.ts';

const DAY = 24 * HOUR;
const { signal } = new AbortController();
const FACE: HiddenPlace = { x: 500, y: 300, radius: 40 };
const OTHER: HiddenPlace = { x: 100, y: 200, radius: 30 };
const CONFLICT = { code: 'conflict' };
const wrong = (...parts: readonly string[]) => ({
  code: 'bad_request',
  details: { fields: parts.map((part) => `body.${part}`) },
});

/** Our team with an item of Boyan whose file lies in a storage, and the programs that look at it. */
async function kept(kind: 'photo' | 'document' = 'photo') {
  const all = await reviewsOfFiles();
  const { shelf, send, take, iva } = all;
  const programs = { ...shelf.tools, signal, links: testLinks };
  const item = await shelf.draft(kind);
  await shelf.keep(item, { kind, showsLiving: false });
  const file = await shelf.bring(item, madeUpPhoto());
  await checkFile(file, programs);
  await send(item);
  await take(iva, item);
  const places = async () => {
    const { hidden, veiled, reading } = (await shelf.fileRow(file)) ?? {};
    return { hidden, veiled, reading };
  };
  const seen = async () => (await all.open(iva, item)).isInWork;
  return { ...all, programs, item, file, places, seen };
}

describe('covering a part of an item that waits for us', () => {
  it('keeps a face from everybody, and its contributor reads when and why', async () => {
    const { item, file, iva, member, cover, publish, places, seen, acts, clock, tools, programs } =
      await kept();
    expect(await openOwnItem(member, item, tools)).toMatchObject({ covered: null });

    await cover(iva, item, { hidden: [{ file, places: [FACE] }] });

    expect(await places()).toMatchObject({ hidden: [500, 300, 40], veiled: [] });
    const covered = { at: clock.now(), reasons: ['living_person'] };
    expect(await openOwnItem(member, item, tools)).toMatchObject({ covered });
    expect((await acts()).at(-1)).toEqual({ action: 'item_covered', item, by: iva.id });

    // The copies that we have still show the face.
    expect(await seen()).toBe(true);
    await expect(publish(iva, item)).rejects.toMatchObject(CONFLICT);
    await leaveOut(file, programs);
    await settleItem(item, programs);
    expect(await seen()).toBe(false);
    await publish(iva, item);
    const without = keptKey(file, 'small', { without: [500, 300, 40] });
    const copy = await programs.files.read(without);
    expect(copy && Buffer.from(copy.bytes).toString()).toContain('without 500,300,40');
  });

  it('only adds to what is covered already, and once', async () => {
    const { item, file, iva, member, cover, places, clock, tools } = await kept();
    await cover(iva, item, { hidden: [{ file, places: [FACE] }] });
    clock.advance(HOUR);
    await cover(iva, item, { hidden: [{ file, places: [OTHER] }], reason: 'personal_number' });
    expect((await places()).hidden).toEqual([100, 200, 30, 500, 300, 40]);
    const reasons = ['living_person', 'personal_number'];
    expect(await openOwnItem(member, item, tools)).toMatchObject({
      covered: { at: clock.now(), reasons },
    });

    const again = cover(iva, item, { hidden: [{ file, places: [FACE, OTHER] }] });
    await expect(again).rejects.toMatchObject(wrong('hidden', 'muted'));
  });

  it('is for whoever has taken the item', async () => {
    const { item, file, ana, boyan, iva, cover, places, clock } = await kept();
    const wish = { hidden: [{ file, places: [FACE] }] };
    await expect(cover(ana, item, wish)).rejects.toMatchObject(CONFLICT);
    await expect(cover(boyan, item, wish)).rejects.toMatchObject({ code: 'forbidden' });
    await expect(cover(iva, randomUUID(), wish)).rejects.toMatchObject({ code: 'not_found' });
    clock.advance(DAY);
    await expect(cover(iva, item, wish)).rejects.toMatchObject(CONFLICT);
    expect((await places()).hidden).toEqual([]);
  });

  it('is refused for anything but a picture of the item, and for too much at once', async () => {
    const { item, file, iva, cover, places } = await kept();
    const refused = async (wish: Parameters<typeof cover>[2], ...fields: readonly string[]) => {
      await expect(cover(iva, item, wish)).rejects.toMatchObject(wrong(...fields));
    };
    await refused({ hidden: [{ file: randomUUID(), places: [FACE] }] }, 'hidden');
    const one = { file, places: [FACE] };
    await refused({ hidden: [one, one] }, 'hidden');
    await refused({ muted: [{ file, moments: [{ from: 1, to: 2 }] }] }, 'muted.0.file');

    const many = Array.from({ length: MOST_HIDDEN }, (_, x) => ({ x, y: 9, radius: 5 }));
    await cover(iva, item, { hidden: [{ file, places: many }] });
    await refused({ hidden: [one] }, 'hidden');
    expect((await places()).hidden).toHaveLength(3 * MOST_HIDDEN);
  });

  it('has the page of a letter read again before anybody decides about it', async () => {
    const { item, file, iva, database, cover, places, seen, publish, programs } =
      await kept('document');
    await database.admin.query(`UPDATE archive_file SET reading = 'done' WHERE id = $1`, [file]);
    expect(await seen()).toBe(false);

    await cover(iva, item, { hidden: [{ file, places: [FACE] }], reason: 'personal_number' });
    await leaveOut(file, programs);
    expect((await places()).reading).toBeNull();
    await settleItem(item, programs);
    expect((await places()).reading).toBe('asked');
    expect(await seen()).toBe(true);
    await expect(publish(iva, item)).rejects.toMatchObject(CONFLICT);

    await readFileText(file, programs);
    await settleItem(item, programs);
    expect(await seen()).toBe(false);
    await publish(iva, item, ['words', 'pictures', 'rights']);
  });
});

describe('muting a moment of a recording that waits for us', () => {
  it('waits until nobody hears it any more', async () => {
    const { shelf, send, take, cover, publish, open, iva, clock, database } =
      await reviewsOfTalks();
    const { item, file } = shelf;
    const speaker = granny();
    await shelf.tell({ speakers: [speaker], muted: [{ file, moments: [{ from: 40, to: 45 }] }] });
    await database.admin.query('UPDATE archive_file SET silenced = muted WHERE id = $1', [file]);
    await shelf.agree(speaker.id);
    await send(item);
    clock.advance(14 * DAY);
    await take(iva, item);

    const moments = [{ from: 12, to: 15 }];
    await cover(iva, item, { muted: [{ file, moments }], reason: 'consent_doubtful' });

    const { rows } = await database.admin.query('SELECT muted, silenced FROM archive_file');
    expect(rows).toEqual([{ muted: [12, 15, 40, 45], silenced: [40, 45] }]);
    expect(await open(iva, item)).toMatchObject({
      isInWork: true,
      covered: { at: clock.now(), reasons: ['consent_doubtful'] },
    });
    const checked = ['words', 'sound', 'consent', 'rights'] as const;
    await expect(publish(iva, item, checked)).rejects.toMatchObject(CONFLICT);
  });
});

it('covers in the pictures that were covered before without a word about it', async () => {
  const { waiting, take, cover, open, iva } = await reviews();
  const item = await waiting({ showsLiving: true });
  await take(iva, item);
  const { files, covered } = await open(iva, item);
  expect(covered).toBeNull();
  const file = files[0]?.id ?? '';
  await cover(iva, item, { hidden: [{ file, places: [OTHER] }] });
  expect((await open(iva, item)).files).toMatchObject([
    { hidden: [OTHER, { x: 400, y: 200, radius: 300 }] },
  ]);
});
