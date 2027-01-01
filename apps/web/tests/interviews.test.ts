import { randomUUID } from 'node:crypto';
import * as api from '@rodnapamet/contracts';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ANA, BOYAN, join, theDatabase } from './people.ts';

let boyan: Awaited<ReturnType<typeof join>>;
let params: { id: string };

beforeEach(async () => {
  boyan = await join(BOYAN);
  await boyan.ask(api.fillInProfile, { body: { name: 'Боян Примеров', bornOn: '1980-05-24' } });
  params = await boyan.ask(api.beginItem, { body: { kind: 'audio' } });
});

const granny = (): api.InterviewBody['speakers'][number] => ({
  ...{ id: randomUUID(), name: 'Донка Примерова', declared: 'living', bornIn: 1940, diedIn: null },
  ...{ age: 86, relation: 'grandparent', home: null, shownAs: 'initials' },
});

/** A recording of ten minutes that has been looked at. */
async function recorded(): Promise<string> {
  const id = randomUUID();
  await theDatabase().admin.query(
    `INSERT INTO archive_file (id, item_id, member_id, position, type, size, state, seconds, wave,
       fingerprint, begun_at, arrived_at, checked_at, touched_at)
     SELECT $1, id, member_id, 1, 'audio/mpeg', 9000000, 'ready', 600, '\\x0028ff', sha256('10 minutes'),
       now(), now(), now(), now()
     FROM archive_item WHERE id = $2`,
    [id, params.id],
  );
  return id;
}

it('is told with its chapters and its speakers, and read again', async () => {
  const file = await recorded();
  const speaker = granny();
  const chapters = [
    { file, second: 0, question: null, title: 'За чешмата' },
    { file, second: 95, question: null, title: 'Който пръв пие от нея' },
  ];

  const muted = [
    {
      file,
      moments: [
        { from: 20, to: 30 },
        { from: 30, to: 35 },
      ],
    },
  ];

  await boyan.ask(api.keepInterview, {
    params,
    body: { form: 'story', story: 'legend', chapters, speakers: [speaker], muted },
  });

  const { interview, files, mentions } = await boyan.ask(api.openOwnItem, { params });
  expect(interview).toEqual({
    ...{ form: 'story', story: 'legend', chapters, homes: [], written: [], hasProgram: false },
    speakers: [
      {
        who: {
          ...{ id: speaker.id, name: 'Донка Примерова', declared: 'living', bornIn: 1940 },
          ...{ age: 86, relation: 'grandparent', shownAs: 'initials' },
        },
        consent: null,
      },
    ],
  });
  expect(files).toMatchObject([
    { id: file, seconds: 600, wave: [0, 40, 255], muted: [{ from: 20, to: 35 }] },
  ]);
  expect(mentions).toEqual([]);
  const wrong = { ...granny(), diedIn: 1999 };
  await expect(
    boyan.ask(api.keepInterview, {
      params,
      body: { form: null, story: null, chapters: [], speakers: [wrong], muted: [] },
    }),
  ).rejects.toMatchObject({ details: { fields: ['body.speakers.0.declared'] } });
});

it('writes down that a speaker agrees, and what they get for it', async () => {
  const file = await recorded();
  const speaker = granny();
  const body = { form: 'talk', story: null, chapters: [], speakers: [speaker], muted: [] } as const;
  await boyan.ask(api.keepInterview, { params, body });
  const says = (member = boyan) =>
    member.ask(api.agreeToRecording, {
      params: { ...params, speaker: speaker.id },
      body: {
        ...{ id: randomUUID(), purpose: 'recording', textVersion: 2, language: 'bg' },
        ...{ way: 'spoken', heard: { file, from: 2, to: 30 } },
        named: { id: randomUUID(), textVersion: 1 },
      },
    });

  const { code } = await says();

  const { consents } = await boyan.ask(api.openSlip, { body: { code: code ?? '' } });
  // Apps that are older than the second question hear "recording" for both.
  expect(consents.map(({ purpose }) => purpose)).toEqual(['recording', 'recording']);
  expect(new Set(consents.map(({ text }) => text)).size).toBe(2);
  const { interview } = await boyan.ask(api.openOwnItem, { params });
  expect(interview?.speakers[0]?.consent).toMatchObject({
    ...{ way: 'spoken', worth: 'stands', isNamed: true, heard: { file, from: 2, to: 30 } },
  });
  // Whoever is not grown up cannot bring the voice of a living person.
  await expect(says(await join(ANA))).rejects.toMatchObject({ code: 'forbidden' });
});

it('is written down, in lines that say when they are said', async () => {
  const of = { ...params, file: await recorded() };
  expect(await boyan.ask(api.openTranscript, { params: of })).toEqual({
    ...{ text: null, heardUntil: null },
  });

  const text = '0:05   Ще ви разкажа за чешмата.\r\n9:59 Това беше.\r\n\r\n';
  await boyan.ask(api.keepTranscript, { params: of, body: { text } });

  expect(await boyan.ask(api.openTranscript, { params: of })).toEqual({
    text: '0:05 Ще ви разкажа за чешмата.\n9:59 Това беше.',
    heardUntil: null,
  });
  for (const wrong of ['10:01 След края.', 'ЕГН 7523169263'])
    await expect(
      boyan.ask(api.keepTranscript, { params: of, body: { text: wrong } }),
    ).rejects.toMatchObject({ details: { fields: ['body.text'] } });
  // Ana has not filled in her profile yet, so she may not bring anything.
  const ana = await join(ANA);
  await expect(ana.ask(api.openTranscript, { params: of })).rejects.toMatchObject({
    code: 'forbidden',
  });
});

describe('a program that writes down a recording', () => {
  const opened = async () => (await boyan.ask(api.openOwnItem, { params })).interview?.hasProgram;

  it('is told to begin and to stop', async () => {
    vi.stubEnv('SPEECH_PROGRAM', '/usr/local/lib/speech');
    // The settings have been read before, when Boyan came.
    vi.resetModules();
    const of = { ...params, file: await recorded() };
    expect(await opened()).toBe(true);

    expect(await boyan.ask(api.askToHear, { params: of })).toEqual({});
    expect(await boyan.ask(api.openTranscript, { params: of })).toEqual({
      ...{ text: null, heardUntil: 0 },
    });
    expect(await boyan.ask(api.stopHearing, { params: of })).toEqual({});
    expect(await boyan.ask(api.openTranscript, { params: of })).toEqual({
      ...{ text: null, heardUntil: null },
    });
  });

  it('is offered to nobody where we have none', async () => {
    const of = { ...params, file: await recorded() };
    expect(await opened()).toBe(false);
    await expect(boyan.ask(api.askToHear, { params: of })).rejects.toMatchObject({
      code: 'unavailable',
    });
    // One that was at it before we lost it can still be stopped.
    expect(await boyan.ask(api.stopHearing, { params: of })).toEqual({});
  });
});
