import { randomUUID } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import {
  askToHear,
  hearFile,
  keepTranscript,
  keptKey,
  openOwnItem,
  openTranscript,
  sendItem,
  settleItem,
  stopHearing,
  textOnPage,
  type FileOfItem,
} from '../../src/archive/index.ts';
import { agreeToRecording } from '../../src/consent/index.ts';
import type { Converters } from '../../src/converters/index.ts';
import { memoryFiles, testConverters } from '../../src/testing/index.ts';
import { granny, recordingArchive } from './tools.ts';

const DAY = 24 * 60 * 60 * 1000;
const NOWHERE = '0197a3c4-5b6d-7e8f-9a0b-1c2d3e4f5aff';
const ME = granny({ name: 'Ана', relation: 'self', bornIn: 1990, age: 36 });
/** What is said in 22 minutes. At the end of the first ten she is in the middle of a sentence. */
const SAID = '5 Добър ден. 300 Беше студено. 599 Дойде баба. 1290 Това е всичко.';
const FIRST = '0:05 Добър ден.\n5:00 Беше студено.';
const ALL = `${FIRST}\n9:59 Дойде баба.\n21:30 Това е всичко.`;

/** A recording of Ana in a draft, and a program that can write it down. */
async function world(said = SAID) {
  const all = await recordingArchive();
  const { ana, database, file, item } = all;
  await database.admin.query('UPDATE archive_file SET seconds = 1320 WHERE id = $1', [file]);
  const files = memoryFiles();
  await files.put(keptKey(file, 'sound'), { bytes: Buffer.from(said), type: 'audio/mp4' });
  const hear = vi.fn<Converters['hear']>(testConverters.hear);
  const { signal } = new AbortController();
  const tools = { ...all.tools, files, converters: { ...testConverters, hear }, signal };
  const at: FileOfItem = { item, file };
  return {
    ...{ ...all, at, files, hear, tools },
    ask: (of = at, member = ana) => askToHear(member, of, tools),
    stop: (of = at, member = ana) => stopHearing(member, of, tools),
    write: (text: string) => keepTranscript(ana, at, text, tools),
    written: () => openTranscript(ana, at, tools),
    listen: () => hearFile(file, tools),
    /** From which seconds on the program has listened. */
    parts: () => hear.mock.calls.map(([{ part }]) => part.from),
    asked: async () => {
      const told = `SELECT aggregate_id AS about FROM outbox WHERE name = 'archive_file.to_hear'`;
      return (await database.admin.query<{ about: string }>(told)).rows.map(({ about }) => about);
    },
    send: async () => {
      await all.tell({ speakers: [ME] });
      const what = { item, speaker: ME.id, id: randomUUID(), purpose: 'recording' } as const;
      const how = { textVersion: 2, language: 'bg', way: 'tap', named: null, heard: null } as const;
      await agreeToRecording(ana, { ...what, ...how }, tools);
      await sendItem(ana, item, tools);
    },
  };
}

describe('a program', () => {
  it('writes down a recording if its contributor asks for it', async () => {
    const { ana, ask, asked, file, item, listen, parts, tools, written } = await world();
    await listen();
    expect(await written()).toEqual({ text: null, heardUntil: null });

    await ask();
    await ask();
    expect(await asked()).toEqual([file]);
    expect(await written()).toEqual({ text: null, heardUntil: 0 });
    expect((await openOwnItem(ana, item, tools)).interview?.written).toEqual([file]);

    await listen();
    expect(await written()).toEqual({ text: ALL, heardUntil: 1320 });
    await listen();
    expect(parts()).toEqual([0, 599, 1198]);
  });

  it('is asked only by the contributor, and for a recording of theirs', async () => {
    const { ana, ask, asked, at, boyan, item, stop, tools } = await world();
    for (const [of, member] of [
      [at, boyan],
      [{ ...at, item: NOWHERE }, ana],
      [{ ...at, file: NOWHERE }, ana],
    ] as const) {
      await expect(ask(of, member)).rejects.toMatchObject({ code: 'not_found' });
      await expect(stop(of, member)).rejects.toMatchObject({ code: 'not_found' });
    }
    const other = await openOwnItem(ana, item, tools);
    expect(other.interview?.written).toEqual([]);
    expect(await asked()).toEqual([]);
  });

  it('is not asked for what is there already, or for what nobody has looked at yet', async () => {
    const { ask, asked, item, plantFile, write, written } = await world();
    const refused = { code: 'conflict' };
    await write('0:05 Добър ден.');
    await expect(ask()).rejects.toMatchObject(refused);
    expect(await written()).toEqual({ text: '0:05 Добър ден.', heardUntil: null });
    const unseen = await plantFile(item, 'arrived', 2);
    await expect(ask({ item, file: unseen })).rejects.toMatchObject(refused);
    expect(await asked()).toEqual([]);
  });

  it('goes on after an interruption where its text ends', async () => {
    const { ask, hear, listen, parts, written } = await world();
    await ask();
    hear.mockImplementationOnce(testConverters.hear).mockRejectedValueOnce(new Error('Stopped.'));
    await expect(listen()).rejects.toThrow('Stopped.');
    expect(await written()).toEqual({ text: FIRST, heardUntil: 599 });

    await listen();
    expect(await written()).toEqual({ text: ALL, heardUntil: 1320 });
    expect(parts()).toEqual([0, 599, 599, 1198]);
  });

  it('says that it has heard nothing, and can be asked again', async () => {
    const { ask, asked, file, listen, written } = await world('');
    await ask();
    await listen();
    expect(await written()).toEqual({ text: null, heardUntil: 1320 });
    await ask();
    expect(await written()).toEqual({ text: null, heardUntil: 0 });
    expect(await asked()).toEqual([file, file]);
  });

  it('leaves the rest to people if it hears more than there is room for', async () => {
    const { ask, hear, listen, parts, written } = await world();
    await ask();
    hear
      .mockImplementationOnce(testConverters.hear)
      .mockResolvedValueOnce([{ begins: 700, ends: 701, text: 'много '.repeat(20_000) }]);
    await listen();
    expect(await written()).toEqual({ text: FIRST, heardUntil: 1320 });
    expect(parts()).toEqual([0, 599]);
  });

  it('listens to the copy in which something is silent, and to nothing else', async () => {
    const { ask, database, file, files, listen, written } = await world();
    await ask();
    await database.admin.query(`UPDATE archive_file SET silenced = '{3,8}' WHERE id = $1`, [file]);
    await expect(listen()).rejects.toThrow('is not in the storage');
    expect(await written()).toEqual({ text: null, heardUntil: 0 });

    const key = keptKey(file, 'sound', { without: [3, 8] });
    await files.put(key, { bytes: Buffer.from('300 Беше студено.'), type: 'audio/mp4' });
    await listen();
    expect(await written()).toEqual({ text: '5:00 Беше студено.', heardUntil: 1320 });
  });
});

describe('a program that is still listening', () => {
  /** While it listens to this part, its contributor does something else. */
  const during = async (
    number: number,
    act: (all: Awaited<ReturnType<typeof world>>) => unknown,
  ) => {
    const all = await world();
    await all.ask();
    for (let part = 1; part < number; part += 1)
      all.hear.mockImplementationOnce(testConverters.hear);
    all.hear.mockImplementationOnce(async (task) => {
      await act(all);
      return testConverters.hear(task);
    });
    await all.listen();
    expect(all.hear).toHaveBeenCalledTimes(number);
    return all;
  };

  it('stops when it is told to, and what it has written stays', async () => {
    const { ask, written } = await during(2, ({ stop }) => stop());
    expect(await written()).toEqual({ text: FIRST, heardUntil: 1320 });
    await expect(ask()).rejects.toMatchObject({ code: 'conflict' });

    const early = await during(1, ({ stop }) => stop());
    expect(await early.written()).toEqual({ text: null, heardUntil: null });
  });

  it('never writes over what a person writes', async () => {
    const typed = await during(1, ({ write }) => write('0:05 Здравейте.'));
    expect(await typed.written()).toEqual({ text: '0:05 Здравейте.', heardUntil: null });

    const corrected = await during(2, ({ write }) => write('0:05 Добър ден!'));
    expect(await corrected.written()).toEqual({ text: '0:05 Добър ден!', heardUntil: 1320 });

    const removed = await during(2, ({ write }) => write(''));
    expect(await removed.written()).toEqual({ text: null, heardUntil: null });
  });

  it('stops when the recording is sent, and everybody reads who has written the text', async () => {
    const { clock, database, item, move, tools, written } = await during(2, ({ send }) => send());
    expect(await written()).toEqual({ text: FIRST, heardUntil: 1320 });
    await settleItem(item, tools);
    clock.advance(14 * DAY);
    await move(item, 'team', 'published');
    expect(await textOnPage({ item, number: 1 }, database)).toEqual({
      ...{ text: FIRST, isAwaited: false, isByProgram: true, isChecked: false },
    });
  });
});
