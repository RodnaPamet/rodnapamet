import { createHash, randomUUID } from 'node:crypto';
import { MOST_MENTIONS } from '@rodnapamet/domain';
import { describe, expect, it } from 'vitest';
import {
  openPublicItem,
  openWithPages,
  sendItem,
  wayToPage,
  wayToSound,
  whetherPublic,
  type PublicRecording,
  type SpeakerWish,
} from '../../src/archive/index.ts';
import { agreeToRecording, type RecordingWish } from '../../src/consent/index.ts';
import { testLinks } from '../../src/testing/index.ts';
import { BELITSA, DONKA, granny, recordingArchive, TALK, TRYAVNA } from './tools.ts';

const DAY = 24 * 60 * 60 * 1000;
/** Beyond the border, so it lies in a land and not in a region. */
const OHRID = '10000';
const ME: Partial<SpeakerWish> = { name: 'Ана', relation: 'self', bornIn: 1990, age: 36 };
const GONE: Partial<SpeakerWish> = { declared: 'deceased', diedIn: 2020, age: 79 };

/** An interview with some speakers, and what everybody gets of it. */
async function world(...speakers: readonly SpeakerWish[]) {
  const all = await recordingArchive();
  const { ana, clock, database, file, item, move } = all;
  const tools = { ...all.tools, links: testLinks };
  /** What a speaker says to it, or their family. */
  const agrees = (speaker: SpeakerWish, what: Partial<RecordingWish> = {}) =>
    agreeToRecording(
      ana,
      {
        ...{ item, speaker: speaker.id, id: randomUUID(), purpose: 'recording', textVersion: 2 },
        ...{ language: 'bg', way: 'spoken', named: null, heard: { file, from: 4, to: 31 } },
        ...what,
      },
      tools,
    );
  /** Ana sends it, and our team publishes it when the days to reconsider are over. */
  const publish = async () => {
    await sendItem(ana, item, tools);
    await move(item, 'server', 'processing');
    await move(item, 'server', 'in_review');
    clock.advance(14 * DAY);
    await move(item, 'team', 'published');
  };
  /** All of it: told, agreed to by each speaker in the same way, and published. */
  const bring = async (what: Partial<RecordingWish> = {}) => {
    await all.tell({ speakers: [...speakers] });
    for (const speaker of speakers) await agrees(speaker, what);
    await publish();
  };
  const hear = async () => (await openPublicItem(item, tools)) as PublicRecording | undefined;
  const way = (number: number) => wayToSound({ item, number }, tools);
  /** What the page says of everybody who speaks, without the numbers that nobody can guess. */
  const voices = async () =>
    (await hear())?.speakers.map((speaker) => {
      const { id, ...rest } = speaker;
      expect(speakers.map((each) => each.id)).toContain(id);
      return rest;
    });
  return { ...all, database, tools, agrees, publish, bring, hear, way, voices };
}

describe('the page of a recording', () => {
  it('is there only as long as the recording is published', async () => {
    const all = await world(granny());
    const { bring, hear, item, database, move } = all;
    const isPublic = () => whetherPublic(item, database);
    expect([await hear(), await isPublic()]).toEqual([undefined, false]);

    await bring();
    expect(await hear()).toMatchObject({ kind: 'audio', title: 'Как се месеше хляб' });
    expect(await isPublic()).toBe(true);

    await move(item, 'team', 'hidden');
    expect([await hear(), await isPublic()]).toEqual([undefined, false]);
  });

  it('tells all that there is to hear, part by part', async () => {
    const all = await world();
    const { ana, agrees, file, hear, plantSound, publish, tell } = all;
    const second = await plantSound(2);
    const speaker = granny();
    const chapters = [
      { file, second: 75, question: 8, title: null },
      { file: second, second: 5, question: null, title: 'За хляба' },
    ];
    await tell({ form: 'values', chapters, speakers: [speaker] });
    await agrees(speaker);
    await publish();

    const shown = await hear();
    expect(shown).toMatchObject({
      ...{ form: 'values', story: null, date: null, isMuted: false, mentions: [] },
      settlements: [BELITSA],
      sounds: [
        { seconds: 600, wave: [1] },
        { seconds: 600, wave: [1] },
      ],
      chapters: [
        { part: 1, second: 75, question: 8, title: null },
        { part: 2, second: 5, question: null, title: 'За хляба' },
      ],
    });
    // Who has brought it is nobody's business, and our own numbers of its files are not needed.
    for (const secret of [ana.id, file, second])
      expect(JSON.stringify(shown)).not.toContain(secret);
  });

  it('tells of a kind of story, and of a recording of which nobody has told anything', async () => {
    const speaker = granny();
    const story = await world();
    await story.tell({ form: 'story', story: 'legend', speakers: [speaker] });
    await story.agrees(speaker);
    await story.publish();
    expect(await story.hear()).toMatchObject({ form: 'story', story: 'legend', chapters: [] });

    await story.database.admin.query(`UPDATE archive_item SET interview = NULL, story = NULL`);
    expect(await story.hear()).toMatchObject({ form: null, story: null });
  });

  it('has nothing without a sound', async () => {
    const { bring, database, hear, way } = await world(granny());
    await bring();
    await database.admin.query(`DELETE FROM recording_chapter`);
    await database.admin.query(`DELETE FROM archive_file`);
    expect(await hear()).toBeUndefined();
    await expect(way(1)).rejects.toMatchObject({ code: 'not_found' });
  });

  it('has no pages to look at or to share with other libraries', async () => {
    const { bring, item, tools } = await world(granny());
    await bring();
    const page = { item, number: 1 };
    const way = wayToPage({ ...page, name: 'small' }, tools);
    await expect(way).rejects.toMatchObject({ code: 'not_found' });
    expect(await openWithPages(item, tools)).toBeUndefined();
  });
});

describe('whoever speaks in a published recording', () => {
  it('is shown with initials only', async () => {
    const { bring, voices, hear } = await world(granny());
    await bring();
    expect(await voices()).toEqual([{ initials: 'Д. П.' }]);
    expect(JSON.stringify(await hear())).not.toMatch(/Донка|Примерова|1940|grandparent/);
  });

  it.each([
    [TRYAVNA, { age: 86, region: 'gabrovo' }],
    [OHRID, { age: 86 }],
    [null, { age: 86 }],
  ])('or with age and region, if they live in %s', async (home, shown) => {
    const { bring, voices } = await world(granny({ home, shownAs: 'age' }));
    await bring();
    expect(await voices()).toEqual([shown]);
  });

  it('is shown with name and settlement if they have agreed to it, until they take it back', async () => {
    const speaker = granny();
    const { bring, database, voices } = await world(speaker);
    await bring({ named: { id: randomUUID(), textVersion: 1 } });
    expect(await voices()).toEqual([{ name: 'Донка Примерова', age: 86, settlement: TRYAVNA }]);

    await database.admin.query(
      `INSERT INTO consent_withdrawal (consent_id, withdrawn_at, way)
         SELECT id, given_at + interval '20 days', 'code' FROM consent WHERE purpose = 'named'`,
    );
    expect(await voices()).toEqual([{ initials: 'Д. П.' }]);
  });

  it('is shown with everything if they have died, and somebody else says so too', async () => {
    const { bring, database, voices } = await world(granny(GONE));
    await bring({ purpose: 'remembered', textVersion: 1, way: 'tap', heard: null });
    expect(await voices()).toEqual([{ initials: 'Д. П.' }]);

    await database.admin.query(`UPDATE person_mention SET confirmed_by = $1`, [randomUUID()]);
    expect(await voices()).toEqual([
      { name: 'Донка Примерова', age: 79, bornIn: 1940, diedIn: 2020, settlement: TRYAVNA },
    ]);
  });

  it('comes in the order of the contributor, apart from those who only are told of', async () => {
    const [me, donka] = [granny({ ...ME, shownAs: 'initials' }), granny()];
    const { agrees, hear, keep, item, publish, tell, voices } = await world(me, donka);
    await keep(item, { ...TALK, mentions: [DONKA, { ...DONKA, role: 'made', name: 'Рада' }] });
    await tell({ speakers: [me, donka] });
    await agrees(me, { way: 'tap', heard: null });
    await agrees(donka);
    await publish();

    expect(await voices()).toEqual([{ initials: 'А.' }, { initials: 'Д. П.' }]);
    expect((await hear())?.mentions.map(({ role }) => role)).not.toContain('speaks');
  });

  it('comes also when as many people are named in the recording as can be', async () => {
    const { bring, hear, keep, item, voices } = await world(granny());
    const named = Array.from({ length: MOST_MENTIONS }, () => ({
      ...DONKA,
      role: 'made' as const,
    }));
    await keep(item, { ...TALK, mentions: named });
    await bring();
    expect(await voices()).toHaveLength(1);
    expect((await hear())?.mentions).toHaveLength(MOST_MENTIONS);
  });
});

describe('the sound of a published recording', () => {
  it('has an address for everybody, part by part, that soon ends', async () => {
    const { bring, clock, file, plantSound, way } = await world(granny());
    const second = await plantSound(2);
    await expect(way(1)).rejects.toMatchObject({ code: 'not_found' });

    await bring();
    expect(await way(1)).toEqual({
      address: `https://files.invalid/copies/${file}/sound?for=300`,
      until: new Date(clock.now().getTime() + 300_000).toISOString(),
    });
    expect((await way(2)).address).toContain(`copies/${second}/sound`);
    for (const number of [0, 3, 1000])
      await expect(way(number)).rejects.toMatchObject({ code: 'not_found' });
  });

  it('is silent where it shall be, and so is its picture', async () => {
    const speaker = granny();
    const { agrees, database, file, hear, publish, tell, way } = await world(speaker);
    await database.admin.query(`UPDATE archive_file SET wave = $1`, [Buffer.alloc(10, 9)]);
    await tell({
      speakers: [speaker],
      muted: [{ file, moments: [{ from: 100, to: 130 }] }],
    });
    await agrees(speaker);
    await publish();

    const without = createHash('sha256').update('100,130').digest('hex');
    expect((await way(1)).address).toContain(`copies/${file}/${without}/sound`);
    const heard = await hear();
    expect(heard?.isMuted).toBe(true);
    // Ten points for ten minutes: the second and the third are the two minutes around it.
    expect(heard?.sounds).toEqual([{ seconds: 600, wave: [9, 0, 0, 9, 9, 9, 9, 9, 9, 9] }]);
  });
});
