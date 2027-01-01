import { randomUUID } from 'node:crypto';
import { MOST_SPOKEN } from '@rodnapamet/domain';
import { describe, expect, it } from 'vitest';
import {
  keepTranscript,
  keptKey,
  leaveOut,
  openOwnItem,
  openPublicItem,
  openTranscript,
  pagesWith,
  sendItem,
  settleItem,
  takeItemBack,
  textOnPage,
  type FileOfItem,
  type PublicRecording,
} from '../../src/archive/index.ts';
import { agreeToRecording } from '../../src/consent/index.ts';
import { memoryFiles, testConverters, testLinks } from '../../src/testing/index.ts';
import { granny, recordingArchive, TRYAVNA } from './tools.ts';

const { signal } = new AbortController();
const DAY = 24 * 60 * 60 * 1000;
const NOWHERE = '0197a3c4-5b6d-7e8f-9a0b-1c2d3e4f5aff';
const ME = granny({ name: 'Ана', relation: 'self', bornIn: 1990, age: 36 });
/** In the first ten minutes, in the next ones not a word, and in the last two minutes of 22. */
const TOLD = [
  ...['0:05 Аз съм Ана Примерова.', '0:20 Съседът ни Иван беше болен.'],
  ...['0:40 Хлябът се месеше вечер.', '21:15 Така беше в Трявна.'],
].join('\n');
const PAGES = [
  '0:05 Аз съм Ана Примерова.\n0:20 Съседът ни Иван беше болен.\n0:40 Хлябът се месеше вечер.',
  '',
  '21:15 Така беше в Трявна.',
];
const QUIET = '0:05 Аз съм Ана Примерова.\n0:20 […]\n0:40 Хлябът се месеше вечер.';
/** From 22 to 30 seconds, while she speaks about her neighbour. */
const NEIGHBOUR = [{ from: 22, to: 30 }];

/** An interview of Ana with herself of 22 minutes, and what she writes down of it. */
async function world() {
  const all = await recordingArchive();
  const { ana, clock, database, file, item, move } = all;
  await database.admin.query('UPDATE archive_file SET seconds = 1320 WHERE id = $1', [file]);
  const files = memoryFiles();
  await files.put(keptKey(file, 'original'), { bytes: Buffer.from('ID3'), type: 'audio/mpeg' });
  const given = { converters: testConverters, files, links: testLinks };
  const tools = { ...all.tools, ...given, signal };
  const at: FileOfItem = { item, file };
  const write = (text: string, of = at, member = ana) => keepTranscript(member, of, text, tools);
  const written = async (of = at, member = ana) => (await openTranscript(member, of, tools)).text;
  const tell = (muted: typeof NEIGHBOUR = []) =>
    all.tell({ speakers: [ME], muted: muted.length > 0 ? [{ file, moments: muted }] : [] });
  const send = async () => {
    const what = { item, speaker: ME.id, id: randomUUID(), purpose: 'recording' } as const;
    const how = { textVersion: 2, language: 'bg', way: 'tap', named: null, heard: null } as const;
    await agreeToRecording(ana, { ...what, ...how }, tools);
    await sendItem(ana, item, tools);
  };
  /** Our programs write it down, and our team lets everybody hear it. */
  const publish = async () => {
    await settleItem(item, tools);
    clock.advance(14 * DAY);
    await move(item, 'team', 'published');
  };
  const read = (number: number) => textOnPage({ item, number }, database);
  const find = (typed: string) => pagesWith({ item, typed, after: 0 }, database);
  const hear = async () => (await openPublicItem(item, tools)) as PublicRecording | undefined;
  /** Everything that our database still has of a text, with all its versions. */
  const kept = async () => {
    const { rows } = await database.admin.query<{ body: string; words: string }>(
      `SELECT body, words FROM archive_text UNION ALL SELECT body, words FROM text_version`,
    );
    return rows.flatMap(({ body, words }) => [body, words]).join('\n');
  };
  /** What somebody has corrected since. */
  const correct = (page: number, body: string, isChecked = true) =>
    database.admin.query(
      `INSERT INTO text_version (file_id, page, number, body, is_checked, made_at)
       VALUES ($1, $2, 2, $3, $4, now())`,
      [file, page, body, isChecked],
    );
  return {
    ...{ ...all, tools, at, write, written, tell, send, publish, read, find, hear, kept, correct },
  };
}

describe('what the contributor writes down of a recording', () => {
  it('is mentioned with the files of the recording, in their order', async () => {
    const { ana, file, item, plantSound, tools, write } = await world();
    const second = await plantSound(2);
    const written = async () => (await openOwnItem(ana, item, tools)).interview?.written;
    expect(await written()).toEqual([]);

    await write('0:05 Да.', { item, file: second });
    expect(await written()).toEqual([second]);

    await write(TOLD);
    expect(await written()).toEqual([file, second]);
  });

  it('is kept for them until they take it away again', async () => {
    const { write, written } = await world();
    expect(await written()).toBeNull();

    await write(TOLD);
    expect(await written()).toBe(TOLD);
    await write('');
    expect(await written()).toBeNull();
  });

  it('is theirs only, and belongs to a file of the item', async () => {
    const { at, boyan, item, write, written } = await world();
    const gone = { code: 'not_found' };
    await write(TOLD);

    await expect(written(at, boyan)).rejects.toMatchObject(gone);
    await expect(write('Нещо друго.', at, boyan)).rejects.toMatchObject(gone);
    for (const of of [
      { ...at, item: NOWHERE },
      { item, file: NOWHERE },
    ]) {
      await expect(written(of)).rejects.toMatchObject(gone);
      await expect(write('Нещо друго.', of)).rejects.toMatchObject(gone);
    }
    expect(await written()).toBe(TOLD);
  });

  it('is refused if it does not go together with the recording', async () => {
    const { write, written } = await world();
    const wrong = { code: 'bad_request', details: { fields: ['body.text'] } };

    for (const text of [
      '0:40 Първо това.\n0:20 После онова.',
      '22:01 След края.',
      'а'.repeat(MOST_SPOKEN + 1),
    ])
      await expect(write(text)).rejects.toMatchObject(wrong);

    expect(await written()).toBeNull();
  });

  it('waits until we have heard the recording', async () => {
    const { item, plantFile, write, written } = await world();
    const later = { item, file: await plantFile(item, 'arrived', 2) };

    await expect(write('0:01 Рано е.', later)).rejects.toMatchObject({ code: 'bad_request' });
    await write('', later);

    expect(await written(later)).toBeNull();
  });

  it('stays as it is once the recording is sent', async () => {
    const { send, tell, write, written } = await world();
    await tell();
    await write(TOLD);
    await send();

    await expect(write('Нещо друго.')).rejects.toMatchObject({ code: 'conflict' });

    expect(await written()).toBe(TOLD);
  });
});

describe('a published recording of which something is written down', () => {
  it('is read in pages of ten minutes, by everybody', async () => {
    const { hear, publish, read, send, tell, write } = await world();
    await tell();
    await write(TOLD);
    await send();
    await expect(read(1)).rejects.toMatchObject({ code: 'not_found' });
    await publish();

    for (const [place, text] of PAGES.entries())
      expect(await read(place + 1)).toEqual({
        text,
        isAwaited: false,
        isByProgram: false,
        isChecked: false,
      });
    await expect(read(4)).rejects.toMatchObject({ code: 'not_found' });
    expect(await hear()).toMatchObject({ isWritten: true });
  });

  it('is found by what is said in it, and says from when', async () => {
    const { find, publish, send, tell, write } = await world();
    await tell();
    await write(TOLD);
    await send();
    await publish();

    expect(await find('хлябът вечер')).toEqual({
      count: 1,
      isAwaited: false,
      next: null,
      pages: [
        {
          number: 1,
          moment: { part: 1, second: 40 },
          extract: [
            { text: 'Хлябът', isFound: true },
            { text: ' се месеше ', isFound: false },
            { text: 'вечер', isFound: true },
            { text: '.', isFound: false },
          ],
        },
      ],
    });
    expect((await find('Трявна')).pages).toMatchObject([
      { number: 3, moment: { part: 1, second: 1275 } },
    ]);
    // Nobody looks for the times.
    expect((await find('21')).count).toBe(0);
  });

  it('can have a text later if it has none', async () => {
    const { find, hear, publish, read, send, tell } = await world();
    await tell();
    await send();
    await publish();

    expect(await hear()).toMatchObject({ isWritten: false });
    expect(await read(2)).toEqual({
      text: '',
      isAwaited: false,
      isByProgram: false,
      isChecked: false,
    });
    expect(await find('хлябът')).toMatchObject({ count: 0, isAwaited: false });
  });

  it('goes on after the pages of the recording before', async () => {
    const { find, item, plantSound, publish, read, send, tell, write } = await world();
    const second = { item, file: await plantSound(2) };
    await tell();
    await write(TOLD);
    await write('1:05 А това е песен.', second);
    await send();
    await publish();

    expect(await read(4)).toMatchObject({ text: '1:05 А това е песен.' });
    expect((await find('песен')).pages).toMatchObject([
      { number: 4, moment: { part: 2, second: 65 } },
    ]);
  });
});

describe('what is said while a recording is silent', () => {
  it('is not in the text, and the contributor still has all of it', async () => {
    const { file, kept, publish, read, send, tell, tools, write, written } = await world();
    await tell(NEIGHBOUR);
    await write(TOLD);
    await send();
    await leaveOut(file, tools);
    await publish();

    expect(await read(1)).toMatchObject({ text: QUIET });
    expect(await kept()).not.toMatch(/Иван|иван/u);
    expect(await written()).toBe(TOLD);
  });

  it('goes from every version when it is muted later, and nothing else does', async () => {
    const all = await world();
    const { correct, file, find, kept, publish, read, send, tell, tools, write } = all;
    await tell();
    await write(TOLD);
    await send();
    await publish();
    await correct(1, (PAGES[0] ?? '').replace('Иван', 'Иванчо').replace('месеше', 'печеше'));
    await correct(3, '21:15 Така беше у нас.', false);
    await all.database.admin.query(
      `INSERT INTO text_correction (id, file_id, page, version, member_id, sent_at, changes, is_whole)
       VALUES ($1, $2, 1, 2, $3, now(), '[{"at":1,"before":[],"after":["Иван"]}]', false)`,
      [randomUUID(), file, all.boyan.id],
    );
    const waiting = async () =>
      (await all.database.admin.query('SELECT 1 FROM text_correction')).rows.length;
    expect(await waiting()).toBe(1);

    await all.database.admin.query("UPDATE archive_file SET muted = '{22,30}' WHERE id = $1", [
      file,
    ]);
    await leaveOut(file, tools);

    expect(await read(1)).toMatchObject({
      text: QUIET.replace('месеше', 'печеше'),
      isChecked: true,
    });
    expect(await read(2)).toMatchObject({ text: '', isChecked: false });
    expect(await read(3)).toMatchObject({ text: '21:15 Така беше у нас.', isChecked: false });
    expect(await kept()).not.toMatch(/Иван|иван/u);
    expect(await waiting()).toBe(0);
    expect((await find('печеше')).count).toBe(1);
    expect((await find('Иванчо')).count).toBe(0);
  });
});

describe('a recording that comes back', () => {
  /** Ana takes back what everybody has read and corrected, changes something, and sends it again. */
  async function again(change: (all: Awaited<ReturnType<typeof world>>) => Promise<void>) {
    const all = await world();
    const { ana, correct, item, publish, read, tell, tools, write } = all;
    await tell();
    await write(TOLD);
    await all.send();
    await publish();
    await correct(3, '21:15 Така беше в Трявна, помня.');
    await takeItemBack(ana, item, tools);
    await change(all);
    await sendItem(ana, item, tools);
    await publish();
    return { ...all, third: (await read(3)).text };
  }

  it('keeps what others have corrected, if its contributor changes nothing in the words', async () => {
    const { third } = await again(({ keep, item }) =>
      keep(item, {
        ...{ kind: 'audio', title: 'Друго заглавие', dated: null, date: null },
        ...{ rights: 'own_work', language: 'bg', showsLiving: true, settlements: [TRYAVNA] },
      }),
    );
    expect(third).toBe('21:15 Така беше в Трявна, помня.');
  });

  it('has the words of its contributor, if they write something else', async () => {
    const { third, read } = await again(({ write }) => write(`${TOLD}\n21:40 Край.`));
    expect(third).toBe('21:15 Така беше в Трявна.\n21:40 Край.');
    expect(await read(1)).toMatchObject({ text: PAGES[0] });
  });
});
