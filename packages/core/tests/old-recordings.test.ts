import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, rm, symlink, truncate, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { eraseMember, holdMember } from '@rodnapamet/db';
import { LARGEST_FILE } from '@rodnapamet/domain';
import { plantNames } from '@rodnapamet/db/testing/planters';
import { afterEach, describe, expect, it } from 'vitest';
import { beginItem, checkFile, keyOf, openOwnItem, tidyArchive } from '../src/archive/index.ts';
import { noteRemoved } from '../src/gone.ts';
import { oldAccountId } from '../src/old-accounts/index.ts';
import {
  bringOldRecordings,
  MISSING,
  NotTheExport,
  OUTCOMES,
  type OldRecordingsReport,
} from '../src/old-recordings/index.ts';
import { oldId } from '../src/old-site/export.ts';
import { oldVideosExport, type OldVideo } from '../src/testing/index.ts';
import { fileArchive, BELITSA } from './archive/tools.ts';

const DAY = 24 * 60 * 60 * 1000;
const { signal } = new AbortController();
/** How a film of a telephone begins, and something that makes each one another. */
const film = (what: string) => Buffer.from(`\0\0\0\u0014ftypqt  \0\0\0\0qt  ${what}`, 'latin1');
const guid = (number: number) => `00000000-0000-4000-8000-${String(number).padStart(12, '0')}`;
const idOf = (number: number, what = '') => oldId(`videos/${guid(number)}${what}`);

const folders: string[] = [];
afterEach(async () => {
  for (const folder of folders.splice(0)) await rm(folder, { recursive: true });
});

/** This site after the old accounts have come. Number 1 is Ana's, number 2 is Boyan's. */
async function oldSite() {
  const all = await fileArchive();
  const { database, tools, ana, boyan } = all;
  const folder = await mkdtemp(path.join(tmpdir(), 'old-site-'));
  folders.push(folder);
  await database.admin.query('INSERT INTO old_account (id, member_id) VALUES ($1, $2), ($3, $4)', [
    ...[oldAccountId(1), ana.id, oldAccountId(2), boyan.id],
  ]);
  const sums = new Map<string, string>();
  const keepFile = async (name: string, bytes: Uint8Array = film(name)) => {
    await writeFile(path.join(folder, name), bytes);
    sums.set(name, createHash('sha256').update(bytes).digest('hex'));
  };
  const rows = async (sql: string) => (await database.admin.query(sql)).rows as unknown[];
  return {
    ...{ ...all, folder, sums, keepFile },
    /** Brings them over. Each one has its file unless a test has said something about the files. */
    bring: async (videos: readonly Partial<OldVideo>[], isToWrite = true) => {
      if (sums.size === 0)
        for (const [at, { FileName }] of videos.entries())
          await keepFile(FileName ?? `video-${String(at + 1)}.mp4`);
      const checksums = Array.from(sums, ([name, sum]) => `${sum}  ./${name}\n`).join('');
      return bringOldRecordings(
        { videos: oldVideosExport(videos), checksums, folder },
        { isToWrite },
        tools,
      );
    },
    /** Everything that an import can write. */
    everything: async () => ({
      items: await rows('SELECT * FROM archive_item ORDER BY id'),
      places: await rows('SELECT * FROM archive_item_settlement ORDER BY item_id'),
      people: await rows('SELECT * FROM person_mention ORDER BY id'),
      speakers: await rows('SELECT * FROM speaker ORDER BY id'),
      files: await rows('SELECT * FROM archive_file ORDER BY id'),
      news: await rows('SELECT * FROM outbox ORDER BY position'),
      notifications: await rows('SELECT * FROM notification'),
      consents: await rows('SELECT * FROM consent'),
    }),
  };
}

const NOTHING = Object.fromEntries([...OUTCOMES, ...MISSING].map((key) => [key, []]));
/** A report that names only what is not empty, and each recording by its number. */
const report = (some: Partial<Record<keyof OldRecordingsReport, readonly number[]>>) => ({
  ...NOTHING,
  ...Object.fromEntries(Object.entries(some).map(([key, numbers]) => [key, numbers.map(guid)])),
});
const VILLAGE = 'с. Белица, Трявна, Габрово';

describe('a recording of the old site', () => {
  it('becomes a draft of whoever sent it, with everything that was told about it', async () => {
    const { ana, bring, clock, everything, tools } = await oldSite();

    const said = await bring([
      {
        ...{ VideoType: '1', Village: VILLAGE },
        ...{ Subject: 'Донка Петрова', Operator: 'Стоян Петров' },
        ...{ Description: 'За чешмата', SubType: 'История' },
      },
    ]);

    expect(said).toEqual(report({ brought: [1] }));
    const { items, places, people, speakers, files, news } = await everything();
    const whose = { member_id: ana.id };
    expect(items).toEqual([
      expect.objectContaining({
        ...{ ...whose, id: idOf(1), kind: 'audio', state: 'draft', sent_at: null },
        ...{ title: 'Разказ, с. Белица', description: 'За чешмата', language: 'bg' },
        ...{ interview: 'story', story: 'other', rights: null, holder: null, shows_living: null },
        ...{ dated: '1 май 2021 г.', date_edtf: '2021-05-01', calendar: 'gregorian' },
        ...{ calendar_by: ana.id, begun_at: clock.now(), changed_at: clock.now() },
      }),
    ]);
    const here = { ...whose, item_id: idOf(1) };
    expect(places).toEqual([{ ...here, settlement: BELITSA }]);
    const mention = { ...here, declared: 'unknown', declared_by: ana.id, confirmed_by: null };
    expect(people).toHaveLength(2);
    expect(people).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          ...{ ...mention, id: idOf(1, '/speaker'), role: 'speaks', name: 'Донка Петрова' },
        }),
        expect.objectContaining({
          ...{ ...mention, id: idOf(1, '/maker'), role: 'made', name: 'Стоян Петров' },
        }),
      ]),
    );
    expect(speakers).toEqual([
      expect.objectContaining({
        ...{ ...here, id: idOf(1, '/speaker'), position: 1, age: 82 },
        ...{ relation: 'other', shown_as: 'initials' },
      }),
    ]);
    const file = { id: idOf(1, '/file'), type: 'video/mp4', state: 'arrived' };
    expect(files).toEqual([
      expect.objectContaining({ ...here, ...file, position: 1, brought_at: clock.now() }),
    ]);
    expect(news).toEqual([
      expect.objectContaining({ name: 'archive_file.arrived', aggregate_id: file.id }),
    ]);
    expect(await openOwnItem(ana, idOf(1), tools)).toMatchObject({ state: 'draft' });
  });

  it('is told nobody, and nobody has agreed to anything by it', async () => {
    const { bring, everything } = await oldSite();

    await bring([{}]);

    expect(await everything()).toMatchObject({ notifications: [], consents: [] });
  });

  it('is looked at like every file, and only its sound is copied', async () => {
    const { bring, fileRow, files, kept, stored, tools } = await oldSite();
    await bring([{}]);
    const id = idOf(1, '/file');
    expect(await stored(keyOf(id))).toEqual(film('video-1.mp4'));

    await checkFile(id, { ...tools, signal });

    expect(await fileRow(id)).toMatchObject({ state: 'ready', type: 'video/mp4', seconds: 60 });
    expect(await kept(id)).toEqual(['original', 'sound']);
    const original = await files.read(`originals/${id}`);
    expect(Buffer.from(original?.bytes ?? [])).toEqual(film('video-1.mp4'));
  });

  it('says what it lacks', async () => {
    const { bring, everything } = await oldSite();

    const said = await bring([
      {
        ...{ Village: 'с. Никъде, Трявна, Габрово', Subject: '…', Age: '0', AddedDate: null },
        Description: 'Майка ѝ е с ЕГН 7523169263.',
      },
    ]);

    const missing = { noPlace: [1], noDay: [1], noSpeaker: [1], noText: [1] };
    expect(said).toEqual(report({ brought: [1], ...missing }));
    const { items, places, people, speakers } = await everything();
    expect(items).toMatchObject([
      {
        ...{ title: 'Разговор за ценностите, с. Никъде', description: null, dated: null },
        ...{ date_edtf: null, calendar: null, calendar_by: null },
      },
    ]);
    expect([places, people, speakers]).toEqual([[], [], []]);
  });

  it.each([
    ['from the time to come', '2027-03-02 10:00:00'],
    ['from no time', '0000-00-00 00:00:00'],
  ])('has no day if it is %s', async (_when, AddedDate) => {
    const { bring } = await oldSite();
    expect(await bring([{ AddedDate }])).toMatchObject({ noDay: [guid(1)] });
  });

  it('has its title in the language of its member', async () => {
    const { ana, bring, database, everything } = await oldSite();
    await database.admin.query(`UPDATE member SET language = 'en' WHERE id = $1`, [ana.id]);

    await bring([{ Village: VILLAGE }, {}]);

    const { items } = await everything();
    expect((items as { title: string }[]).map(({ title }) => title).toSorted()).toEqual([
      'A conversation about values',
      'A conversation about values, с. Белица',
    ]);
  });
});

describe('the place of a recording', () => {
  const placeOf = async (Village: string, prepare = '') => {
    const { bring, database, everything } = await oldSite();
    await plantNames(database);
    if (prepare) await database.admin.query(prepare);
    await bring([{ Village }]);
    return (await everything()).places.map((row) => (row as { settlement: string }).settlement);
  };

  it.each([
    ['what it is called today', VILLAGE],
    ['what it was called before', 'с. Тревненци, Трявна, Габрово'],
  ])('is found by %s', async (_how, written) => {
    expect(await placeOf(written)).toEqual([BELITSA]);
  });

  it('is found without what tells it from another one', async () => {
    const rename = `UPDATE settlement SET name = 'Белица (гара)' WHERE id = '${BELITSA}'`;
    expect(await placeOf(VILLAGE, rename)).toEqual([BELITSA]);
  });

  it.each([
    ['is another kind of place', 'гр. Белица, Трявна, Габрово'],
    ['belongs to another municipality', 'с. Белица, Севлиево, Габрово'],
    ['is a part of a town today', 'с. Горно Трявна, Трявна, Габрово'],
  ])('is not guessed if it %s', async (_what, written) => {
    expect(await placeOf(written)).toEqual([]);
  });

  it('is not guessed if there are two', async () => {
    const two = `UPDATE settlement SET name = 'Белица (гара)' WHERE id = '13'`;
    expect(await placeOf(VILLAGE, two)).toEqual([]);
  });
});

describe('bringing the recordings of the old site over', () => {
  it('changes nothing when it runs again', async () => {
    const { bring, clock, everything } = await oldSite();
    const videos = [{ Village: VILLAGE }, { UserId: '2', VideoType: '1' }];
    const first = report({ brought: [1, 2], noPlace: [2] });
    expect(await bring(videos)).toEqual(first);
    const before = await everything();
    clock.advance(DAY);

    expect(await bring(videos)).toEqual(report({ waiting: [1, 2] }));
    expect(await everything()).toEqual(before);
  });

  it('only says what it would do until it is told to write', async () => {
    const { bring, everything, stored } = await oldSite();
    const before = await everything();

    const said = await bring([{}, { UserId: '9' }], false);

    expect(said).toEqual(report({ brought: [1], noPlace: [1], noMember: [2] }));
    expect(await everything()).toEqual(before);
    expect(await stored(keyOf(idOf(1, '/file')))).toBeUndefined();
  });

  it('leaves behind what a person has to look at', async () => {
    const { bring, everything, folder, keepFile, sums } = await oldSite();
    for (const number of [1, 2, 3, 4, 7, 8, 9]) await keepFile(`video-${String(number)}.mp4`);
    await keepFile('photo.jpg');
    await keepFile('empty.mp4', Buffer.alloc(0));
    await mkdir(path.join(folder, 'folder.mp4'));
    await symlink(path.join(folder, 'video-1.mp4'), path.join(folder, 'link.mp4'));
    await writeFile(path.join(folder, 'video-7.mp4'), film('another one'));
    sums.delete('video-8.mp4');
    await truncate(path.join(folder, 'video-9.mp4'), LARGEST_FILE.sound + 1);

    const said = await bring([
      { UserId: '77' },
      { UserId: 'nobody' },
      { VideoType: '2' },
      { Age: '17' },
      { FileName: 'photo.jpg' },
      { FileName: null },
      {},
      {},
      {},
      { FileName: 'video-10.mp4' },
      { FileName: 'empty.mp4' },
      { FileName: 'folder.mp4' },
      { FileName: 'link.mp4' },
      { FileName: '../video-1.mp4' },
    ]);

    expect(said).toEqual(
      report({
        ...{ noMember: [1, 2], unknown: [3, 5, 6, 14], tooYoung: [4] },
        ...{ changed: [7, 8], tooLarge: [9], noFile: [10, 11, 12, 13] },
      }),
    );
    expect(await everything()).toMatchObject({ items: [], files: [], news: [] });
  });

  it('says of an earlier import what has become of its recordings', async () => {
    const { bring, move, tools, database } = await oldSite();
    const videos = [{}, {}, {}, {}];
    await bring(videos);
    await checkFile(idOf(3, '/file'), { ...tools, signal });
    await database.admin.query(
      `UPDATE archive_file SET state = 'refused', fault = 'wrong_type', checked_at = now() WHERE id = $1`,
      [idOf(1, '/file')],
    );
    await move(idOf(2), 'contributor', 'removed');

    expect(await bring(videos)).toEqual(
      report({ refused: [1], removed: [2], already: [3], waiting: [4] }),
    );

    // An older copy of the database has come back, in which it was not there yet.
    await noteRemoved(idOf(3), tools);
    await database.admin.query(`DELETE FROM archive_item WHERE id = $1`, [idOf(3)]);
    expect(await bring(videos)).toMatchObject({ removed: [guid(2), guid(3)] });
  });

  it('brings nothing for whoever has left', async () => {
    const { ana, bring, clock, everything, tools } = await oldSite();
    await tools.database.withSystem('Erase a member', async (tx) => {
      const member = await holdMember(tx, ana);
      if (member) await eraseMember(tx, member, clock.now());
    });

    expect(await bring([{}, { UserId: '2' }])).toMatchObject({ left: [guid(1)] });
    expect(await everything()).toMatchObject({ items: [{ id: idOf(2) }] });
  });

  it('takes nobody by surprise who leaves or brings it at the same moment', async () => {
    const { ana, bring, database, tools, everything, keepFile, quarantine } = await oldSite();
    for (const number of [1, 2]) await keepFile(`video-${String(number)}.mp4`);
    const original = quarantine.put;
    const during = (work: () => Promise<unknown>) => {
      Object.assign(tools.quarantine, {
        put: async (...file: Parameters<typeof original>) => {
          await work();
          return original(...file);
        },
      });
    };
    during(async () => {
      Object.assign(tools.quarantine, { put: original });
      await bring([{}]);
    });
    expect(await bring([{}])).toEqual(report({ waiting: [1] }));
    expect(await everything()).toMatchObject({ items: [{ id: idOf(1) }] });

    during(() => database.admin.query('DELETE FROM member WHERE id = $1', [ana.id]));
    expect(await bring([{}, {}])).toMatchObject({ left: [guid(2)] });
  });

  it('refuses what is no export', async () => {
    const { tools, folder } = await oldSite();
    const from = (videos: string, checksums = '') =>
      bringOldRecordings({ videos, checksums, folder }, { isToWrite: true }, tools);

    await expect(from('[]')).rejects.toBeInstanceOf(NotTheExport);
    await expect(from(oldVideosExport([{ Guid: 'Донка' }]))).rejects.toBeInstanceOf(NotTheExport);
    await expect(from(oldVideosExport([{}]), 'abc  video-1.mp4')).rejects.toThrow('line 1');
  });
});

describe('a draft that came from the old site', () => {
  it('takes no place from what its member begins', async () => {
    const { ana, bring, database, tools } = await oldSite();
    await bring([{}]);
    await database.admin.query(
      `INSERT INTO archive_item (id, member_id, kind, begun_at, changed_at)
       SELECT gen_random_uuid(), $1, 'photo', $2, $2 FROM generate_series(1, 99)`,
      [ana.id, tools.clock.now()],
    );

    await expect(beginItem(ana, { kind: 'photo' }, tools)).resolves.toEqual(expect.any(String));
    await expect(beginItem(ana, { kind: 'photo' }, tools)).rejects.toThrow();
  });

  it('waits for its member for years', async () => {
    const { bring, clock, everything, tools } = await oldSite();
    await bring([{}]);
    const { items } = await everything();

    for (let month = 0; month < 30; month += 1) {
      clock.advance(30 * DAY);
      await tidyArchive(tools);
    }

    expect(await everything()).toMatchObject({ items, notifications: [] });
  });
});
