import { randomUUID } from 'node:crypto';
import { MOST_CHAPTERS, MOST_SPEAKERS, type Chapter } from '@rodnapamet/domain';
import { describe, expect, it } from 'vitest';
import {
  beginItem,
  keepInterview,
  removeOwnItem,
  sendItem,
  takeItemBack,
} from '../../src/archive/index.ts';
import { BELITSA, DONKA, granny, MERGED, recordingArchive, TALK, TRYAVNA } from './tools.ts';

const told = (file: string, changes: Partial<Chapter> = {}): Chapter => ({
  ...{ file, second: 0, question: null, title: 'За хляба' },
  ...changes,
});

const count = async (
  { database }: Pick<Awaited<ReturnType<typeof recordingArchive>>, 'database'>,
  table: 'person_mention' | 'recording_chapter' | 'speaker',
) =>
  (await database.admin.query<{ count: number }>(`SELECT count(*)::int FROM ${table}`)).rows[0]
    ?.count;

describe('an interview', () => {
  it('is nothing but empty at first', async () => {
    const { item, open } = await recordingArchive();
    expect(await open(item)).toMatchObject({
      interview: { form: null, story: null, chapters: [], speakers: [] },
      files: [{ seconds: 600, wave: [1] }],
    });
  });

  it('is told with its chapters and with everybody who speaks', async () => {
    const { item, file, plantSound, tell, open } = await recordingArchive();
    const second = await plantSound(2);
    const [donka, me] = [
      granny(),
      granny({ name: 'Ана', relation: 'self', bornIn: 1990, age: 36, home: null, shownAs: 'age' }),
    ];

    await tell({
      form: 'values',
      chapters: [
        told(second, { question: 9, title: null }),
        told(file, { second: 75, question: 8 }),
        told(file),
      ],
      speakers: [donka, me],
    });

    const { interview, mentions, places } = await open(item);
    expect(interview).toMatchObject({
      ...{ form: 'values', story: null },
      chapters: [
        told(file),
        told(file, { second: 75, question: 8 }),
        told(second, { question: 9, title: null }),
      ],
      speakers: [
        {
          who: {
            ...{ id: donka.id, name: 'Донка Примерова', declared: 'living', age: 86 },
            ...{ bornIn: 1940, relation: 'grandparent', shownAs: 'initials' },
            settlement: TRYAVNA,
          },
          consent: null,
        },
        {
          who: {
            ...{ id: me.id, name: 'Ана', declared: 'living', age: 36, bornIn: 1990 },
            ...{ relation: 'self', shownAs: 'age' },
          },
          consent: null,
        },
      ],
    });
    // Whoever speaks is told of in one place only.
    expect(mentions).toEqual([]);
    expect(places.map(({ id }) => id)).toEqual([BELITSA]);
    expect(interview?.homes.map(({ id }) => id)).toEqual([TRYAVNA]);
  });

  it('is told anew as a whole', async () => {
    const all = await recordingArchive();
    const { item, file, tell, open } = all;
    const [first, second, third] = [granny(), granny({ name: 'Минка' }), granny({ name: 'Пенка' })];
    await tell({
      form: 'story',
      story: 'legend',
      chapters: [told(file)],
      speakers: [first, second],
    });

    await tell({ speakers: [third, { ...first, name: 'Дона', age: 87 }] });

    const { interview } = await open(item);
    expect(interview).toMatchObject({
      ...{ form: 'talk', story: null, chapters: [] },
      speakers: [{ who: { id: third.id } }, { who: { id: first.id, name: 'Дона', age: 87 } }],
    });
    expect(interview?.speakers).toHaveLength(2);
    expect([await count(all, 'person_mention'), await count(all, 'speaker')]).toEqual([2, 2]);
  });

  it('says what cannot be', async () => {
    const all = await recordingArchive();
    const { ana, tools, file, tell } = all;
    const elsewhere = await all.plantSound(1, await beginItem(ana, { kind: 'audio' }, tools));
    const wrongs: readonly [Parameters<typeof tell>[0], string[]][] = [
      [{ story: 'legend' }, ['story']],
      [{ chapters: [told(elsewhere)] }, ['chapters.0.file']],
      [{ chapters: [told(file), told(file, { second: 600 })] }, ['chapters.1.second']],
      [
        { speakers: [granny(), granny({ home: MERGED }), granny({ home: '999' })] },
        ['speakers.1.home', 'speakers.2.home'],
      ],
      [{ speakers: [granny({ name: '…' })] }, ['speakers.0.name']],
      [{ speakers: Array.from({ length: MOST_SPEAKERS + 1 }, () => granny()) }, ['speakers']],
      [
        {
          chapters: Array.from({ length: MOST_CHAPTERS + 1 }, (_, second) =>
            told(file, { second }),
          ),
        },
        ['chapters'],
      ],
    ];
    for (const [changes, parts] of wrongs) {
      await expect(tell(changes)).rejects.toMatchObject({
        ...{ code: 'bad_request', details: { fields: parts.map((part) => `body.${part}`) } },
      });
    }
    expect(await count(all, 'speaker')).toBe(0);
    await tell({
      speakers: Array.from({ length: MOST_SPEAKERS }, () => granny()),
      chapters: Array.from({ length: MOST_CHAPTERS }, (_, second) => told(file, { second })),
    });
    expect(await count(all, 'recording_chapter')).toBe(MOST_CHAPTERS);
  });

  it('has moments that nobody else shall hear, as long as they are told with it', async () => {
    const { file, item, keep, open, plantSound, tell } = await recordingArchive();
    const second = await plantSound(2);
    const muted = async () => (await open(item)).files.map(({ muted: moments }) => moments);
    expect(await muted()).toEqual([[], []]);

    const moments = [
      { from: 300, to: 312 },
      { from: 20, to: 25 },
      { from: 24, to: 30 },
    ];
    await tell({ muted: [{ file: second, moments }] });
    const inOrder = [
      { from: 20, to: 30 },
      { from: 300, to: 312 },
    ];
    expect(await muted()).toEqual([[], inOrder]);
    // What is told like a photograph says nothing about it.
    await keep(item, { ...TALK, title: 'Друго име' });
    expect(await muted()).toEqual([[], inOrder]);
    // An app from before there were such moments does not know that it should tell them.
    await tell({ muted: undefined });
    expect(await muted()).toEqual([[], inOrder]);

    await tell({ muted: [{ file, moments: [{ from: 0, to: 601 }] }] });
    expect(await muted()).toEqual([[{ from: 0, to: 601 }], []]);
  });

  it('has no muted moments where there is no recording', async () => {
    const { file, item, open, plantFile, tell } = await recordingArchive();
    const waiting = await plantFile(item, 'arrived', 2);
    const moment = { from: 1, to: 2 };
    const late = { from: 600, to: 601 };
    for (const [muted, part] of [
      [[{ file: randomUUID(), moments: [moment] }], 'muted.0.file'],
      [[{ file: waiting, moments: [moment] }], 'muted.0.file'],
      [
        [
          { file, moments: [moment] },
          { file, moments: [] },
        ],
        'muted.1.file',
      ],
      [[{ file, moments: [moment, late] }], 'muted.0.moments'],
    ] as const)
      await expect(tell({ muted }), part).rejects.toMatchObject({
        code: 'bad_request',
        details: { fields: [`body.${part}`] },
      });
    expect((await open(item)).files[0]?.muted).toEqual([]);
  });

  it('is told only by whoever brings it, of a recording that they have not sent', async () => {
    const { ana, boyan, begin, tools, item, tell } = await recordingArchive();
    const wish = { form: null, story: null, chapters: [], speakers: [granny()], muted: [] };
    await expect(tell({}, boyan)).rejects.toMatchObject({ code: 'not_found' });
    await expect(keepInterview(ana, await begin(), wish, tools)).rejects.toMatchObject({
      code: 'not_found',
    });
    await removeOwnItem(ana, item, tools);
    await expect(tell()).rejects.toMatchObject({ code: 'not_found' });
  });

  it('does not take a speaker from somebody else', async () => {
    const all = await recordingArchive();
    const { ana, boyan, item, keep, open, tools, tell } = all;
    const theirs = granny();
    const other = await beginItem(boyan, { kind: 'audio' }, tools);
    const wish = { form: null, story: null, chapters: [], speakers: [theirs], muted: [] };
    await keepInterview(boyan, other, wish, tools);
    await keep(item, { ...TALK, mentions: [{ ...DONKA, role: 'named', position: null }] }, ana);
    const named = (await open(item)).mentions[0]?.id ?? '';

    for (const id of [theirs.id, named])
      await expect(tell({ speakers: [granny({ id })] })).rejects.toMatchObject({
        code: 'conflict',
      });

    expect((await open(other, boyan)).interview?.speakers).toMatchObject([
      { who: { id: theirs.id } },
    ]);
    expect((await open(item)).mentions).toMatchObject([{ id: named, name: DONKA.name }]);
  });

  it('stays when the rest is told anew', async () => {
    const { item, keep, open, tell } = await recordingArchive();
    const speaker = granny();
    await tell({ speakers: [speaker] });
    const mentions = [{ ...DONKA, role: 'named', position: null }] as const;

    await keep(item, { ...TALK, title: 'Хлябът на баба', mentions });
    await keep(item, { ...TALK, title: 'Хлябът на баба', mentions });

    expect(await open(item)).toMatchObject({
      facts: { title: 'Хлябът на баба' },
      mentions: [{ name: DONKA.name }],
      interview: { form: 'talk', speakers: [{ who: { id: speaker.id } }] },
    });
    const speaks = [mentions[0], { ...mentions[0], role: 'speaks' as const }];
    await expect(keep(item, { ...TALK, mentions: speaks })).rejects.toMatchObject({
      details: { fields: ['body.mentions.1.role'] },
    });
  });

  it('goes when the item becomes something else', async () => {
    const all = await recordingArchive();
    const { item, file, keep, open, row, tell } = all;
    await tell({
      ...{ form: 'story', story: 'legend' },
      ...{ chapters: [told(file)], speakers: [granny()] },
    });

    await keep(item, { kind: 'document' });

    expect(await open(item)).toMatchObject({ interview: null, mentions: [] });
    expect(await row(item)).toMatchObject({ interview: null, story: null });
    for (const table of ['recording_chapter', 'speaker', 'person_mention'] as const)
      expect(await count(all, table)).toBe(0);
  });

  it('cannot be sent before all of it is told', async () => {
    const { ana, item, tools, tell } = await recordingArchive();
    const missing = async () => {
      try {
        await sendItem(ana, item, tools);
      } catch (error) {
        return (error as { details: unknown }).details;
      }
      return undefined;
    };
    expect(await missing()).toEqual({
      fields: ['body.interview.form', 'body.interview.speakers'],
    });
    await tell({ form: 'story', speakers: [granny({ age: null })] });
    expect(await missing()).toEqual({
      fields: [
        ...['body.interview.story', 'body.interview.speakers.0.age'],
        'body.interview.speakers.0.consent',
      ],
    });
  });
});

it('a speaker has a number that whoever tells of them chooses', async () => {
  const { ana, item, tools, tell, open } = await recordingArchive();
  const id = randomUUID();
  await tell({ speakers: [granny({ id })] });
  await tell({ speakers: [granny({ id })] });
  expect((await open(item)).interview?.speakers).toMatchObject([{ who: { id } }]);
  await expect(takeItemBack(ana, item, tools)).rejects.toMatchObject({ code: 'conflict' });
});
