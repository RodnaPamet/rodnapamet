import { randomUUID } from 'node:crypto';
import { MOST_CONSENTS } from '@rodnapamet/domain';
import { describe, expect, it } from 'vitest';
import bg from '../../messages/bg.json' with { type: 'json' };
import { beginItem, keepInterview, sendItem, type SpeakerWish } from '../../src/archive/index.ts';
import {
  agreeToRecording,
  consentsOf,
  openSlip,
  takeBackByCode,
  takeBackOwn,
  type RecordingWish,
} from '../../src/consent/index.ts';
import { granny, recordingArchive, TALK } from '../archive/tools.ts';

const DAY = 24 * 60 * 60 * 1000;
const ME: Partial<SpeakerWish> = { name: 'Ана', relation: 'self', bornIn: 1990, age: 36 };
const GONE: Partial<SpeakerWish> = { declared: 'deceased', diedIn: 2020, age: 79 };

/** An interview of Ana with one speaker, and what they say to it. */
async function world(changes: Partial<SpeakerWish> = {}) {
  const all = await recordingArchive();
  const { ana, clock, database, file, item, open, tell, tools } = all;
  const speaker = granny(changes);
  await tell({ speakers: [speaker] });
  const wish = (what: Partial<RecordingWish> = {}): RecordingWish => ({
    ...{ item, speaker: speaker.id, id: randomUUID(), purpose: 'recording', textVersion: 2 },
    ...{ language: 'bg', way: 'spoken', named: null, heard: { file, from: 4, to: 31 } },
    ...what,
  });
  const says = (what: Partial<RecordingWish> = {}, member = ana) =>
    agreeToRecording(member, wish(what), tools);
  const consent = async () => (await open(item)).interview?.speakers[0]?.consent;
  const later = () => {
    clock.advance(DAY);
  };
  const send = () => sendItem(ana, item, tools);
  const state = async () => (await all.row(item))?.['state'];
  const takesBack = (code: string | null, id: string) =>
    takeBackByCode({ code: code ?? '', consent: id }, tools);
  /** Our programs look at it, the days to reconsider pass, and the team publishes it. */
  const publish = async () => {
    await all.move(item, 'server', 'processing');
    await all.move(item, 'server', 'in_review');
    clock.advance(14 * DAY);
    await all.move(item, 'team', 'published');
  };
  const rows = async () =>
    (await database.admin.query<{ n: number }>(`SELECT count(*)::int AS n FROM consent`)).rows[0]
      ?.n;
  return {
    ...{ ...all, speaker, wish, says, consent, later, send, state, takesBack, publish, rows },
  };
}

const SILENT = { way: 'signed', heard: null } as const;
const named = (changes: Partial<NonNullable<RecordingWish['named']>> = {}) => ({
  ...{ id: randomUUID(), textVersion: 1 },
  ...changes,
});

describe('whoever speaks in a recording', () => {
  it('says in it that others may hear it, and gets a code', async () => {
    const { ana, tools, clock, file, says, consent, send, state } = await world();
    expect(await consent()).toBeNull();
    await expect(send()).rejects.toMatchObject({
      details: { fields: ['body.interview.speakers.0.consent'] },
    });
    const id = randomUUID();

    const code = await says({ id });

    expect(await consent()).toEqual({
      ...{ way: 'spoken', givenAt: clock.now(), worth: 'stands', isNamed: false },
      heard: { file, from: 4, to: 31 },
    });
    expect((await openSlip(code ?? '', tools)).consents).toMatchObject([
      { id, purpose: 'recording', text: bg.consent.recording[1], way: 'spoken' },
    ]);
    // It is about somebody else, so it is not among those that Ana has given.
    expect(await consentsOf(ana, tools)).toEqual([]);
    await send();
    expect(await state()).toBe('uploaded');
    await expect(says()).rejects.toMatchObject({ code: 'conflict' });
  });

  it('can sign it on paper instead', async () => {
    const { says, consent, send } = await world();
    await says(SILENT);
    expect(await consent()).toMatchObject({ way: 'signed', worth: 'stands', heard: null });
    await send();
  });

  it('agrees to their name by itself, and can take back only that', async () => {
    const { item, says, consent, send, publish, state, takesBack } = await world();
    const [id, name] = [randomUUID(), named()];
    const code = await says({ id, named: name });
    expect(await consent()).toMatchObject({ worth: 'stands', isNamed: true });
    await send();
    await publish();

    await takesBack(code, name.id);

    expect(await consent()).toMatchObject({ worth: 'stands', isNamed: false });
    expect([item, await state()]).toEqual([item, 'published']);

    await takesBack(code, id);

    expect(await consent()).toMatchObject({ worth: 'ended' });
    expect(await state()).toBe('hidden');
  });

  it('taps if it is they who bring it', async () => {
    const { ana, tools, says, consent, send, publish, state } = await world(ME);
    const id = randomUUID();

    expect(await says({ id, way: 'tap', heard: null, named: named() })).toBeNull();

    expect(await consent()).toMatchObject({ way: 'tap', worth: 'stands', isNamed: true });
    const given = (await consentsOf(ana, tools)).map(({ purpose, text }) => [purpose, text]);
    expect(given).toHaveLength(2);
    expect(given).toContainEqual(['recording', bg.consent.recording[1]]);
    expect(given).toContainEqual(['recording', bg.consent.named[0]]);
    await send();
    await publish();
    await takeBackOwn(ana, id, tools);
    expect(await state()).toBe('hidden');
  });

  it('is spoken for by their family if they have died', async () => {
    const { says, consent, send } = await world(GONE);
    const remembered = { purpose: 'remembered', textVersion: 1, heard: null } as const;

    expect(await says({ ...remembered, way: 'tap' })).toBeNull();

    expect(await consent()).toMatchObject({ way: 'tap', worth: 'stands' });
    await says({ ...remembered, way: 'spoken' });
    expect(await consent()).toMatchObject({ way: 'spoken', worth: 'stands' });
    await send();
  });

  it.each(['spoken', 'tap'] as const)(
    'agrees once, however often the same request comes (%s)',
    async (way) => {
      const { wish, says, rows } = await world(way === 'tap' ? ME : {});
      const same = wish({ way, named: named(), ...(way === 'tap' && { heard: null }) });
      const code = await says(same);
      expect(await says(same)).toBe(code);
      expect(await rows()).toBe(2);
    },
  );

  it('can change their mind in both directions', async () => {
    const { wish, says, consent, later, takesBack } = await world();
    const [first, second] = [wish({ named: named() }), wish()];
    await takesBack(await says(first), first.id);
    expect(await consent()).toMatchObject({ worth: 'ended' });
    later();

    await says(second);
    // The first request again, because the answer to it was lost.
    await says(first);

    expect(await consent()).toMatchObject({ worth: 'stands', isNamed: false });
  });

  it('has agreed only to what was there', async () => {
    const { plantSound, says, consent, later, send } = await world();
    await says();
    later();
    await plantSound(2);
    expect(await consent()).toMatchObject({ worth: 'overtaken' });
    await expect(send()).rejects.toMatchObject({
      details: { fields: ['body.interview.speakers.0.consent'] },
    });
    later();
    await says();
    expect(await consent()).toMatchObject({ worth: 'stands' });
  });

  it('keeps their consent while only the rest is told anew, and loses it with a new role', async () => {
    const { speaker, tell, says, consent } = await world();
    await says();
    await tell({ form: 'story', story: 'legend', speakers: [granny(), speaker] });
    await tell({ speakers: [{ ...speaker, name: 'Донка П. Примерова' }] });
    expect(await consent()).toMatchObject({ worth: 'stands' });
    await tell({ speakers: [{ ...speaker, ...ME }] });
    expect(await consent()).toMatchObject({ worth: 'overtaken' });
    // What somebody has said themselves counts for as long as they have not taken it back, also after their death.
    await tell({ speakers: [{ ...speaker, ...GONE }] });
    expect(await consent()).toMatchObject({ worth: 'stands' });
  });

  it('is asked with words that we know, and that tell them enough', async () => {
    const { says, rows } = await world();
    const wrongs: readonly [Partial<RecordingWish>, string[]][] = [
      [{ textVersion: 1 }, ['textVersion']],
      [{ textVersion: 3 }, ['textVersion']],
      [{ named: named({ textVersion: 2 }) }, ['named.textVersion']],
      [{ purpose: 'remembered', textVersion: 1, named: named() }, ['named']],
    ];
    for (const [changes, parts] of wrongs) {
      await expect(says(changes)).rejects.toMatchObject({
        ...{ code: 'bad_request', details: { fields: parts.map((part) => `body.${part}`) } },
      });
    }
    expect(await rows()).toBe(0);
  });

  it('agrees in a way that fits them, at a place that is in the recording', async () => {
    const { file, says, rows } = await world();
    const wrongs: readonly [Partial<RecordingWish>, string][] = [
      [{ purpose: 'remembered', textVersion: 1, ...SILENT }, 'purpose'],
      [{ way: 'tap', heard: null }, 'way'],
      [{ heard: null }, 'way'],
      [{ heard: { file: randomUUID(), from: 4, to: 31 } }, 'heard.file'],
      [{ heard: { file, from: 31, to: 31 } }, 'heard.to'],
      [{ heard: { file, from: 4, to: 602 } }, 'heard.to'],
    ];
    for (const [changes, part] of wrongs) {
      await expect(says(changes)).rejects.toMatchObject({
        ...{ code: 'bad_request', details: { fields: [`body.${part}`] } },
      });
    }
    expect(await rows()).toBe(0);
    expect(await says({ heard: { file, from: 4, to: 601 } })).not.toBeNull();
  });

  it('agrees only to a recording of whoever asks, in which they speak', async () => {
    const { ana, boyan, begin, tools, says, rows } = await world();
    const other = await beginItem(ana, { kind: 'audio' }, tools);
    const elsewhere = granny();
    const interview = { form: null, story: null, chapters: [], speakers: [elsewhere], muted: [] };
    await keepInterview(ana, other, interview, tools);
    await expect(says({}, boyan)).rejects.toMatchObject({ code: 'not_found' });
    for (const changes of [
      { speaker: randomUUID() },
      { speaker: elsewhere.id },
      { item: await begin() },
      { item: randomUUID() },
    ])
      await expect(says(changes)).rejects.toMatchObject({ code: 'not_found' });
    expect(await rows()).toBe(0);
  });

  it.each(['signed', 'tap'] as const)(
    'does not take the place of another consent (%s)',
    async (way) => {
      const { boyan, tools, says } = await world(way === 'tap' ? ME : {});
      const [id, other] = [randomUUID(), await beginItem(boyan, { kind: 'audio' }, tools)];
      const theirs = granny(way === 'tap' ? ME : {});
      const interview = { form: null, story: null, chapters: [], speakers: [theirs], muted: [] };
      await keepInterview(boyan, other, interview, tools);
      const silent = { id, way, heard: null } as const;
      await says(silent);
      await expect(
        says({ ...silent, item: other, speaker: theirs.id }, boyan),
      ).rejects.toMatchObject({ code: 'conflict' });
    },
  );

  it('is not asked without end', async () => {
    const { database, item, ana, says } = await world(ME);
    await database.admin.query(
      `INSERT INTO consent (id, purpose, thing_id, member_id, text_version, language, way, given_at)
       SELECT gen_random_uuid(), 'recording', $1, $2, 2, 'bg', 'tap', now()
       FROM generate_series(1, $3)`,
      [item, ana.id, MOST_CONSENTS],
    );
    await expect(says({ way: 'tap', heard: null })).rejects.toMatchObject({ code: 'rate_limited' });
  });
});

it('an interview that is told of nobody can still be kept', async () => {
  const { item, keep, open } = await recordingArchive();
  await keep(item, { ...TALK, title: null });
  expect((await open(item)).interview?.speakers).toEqual([]);
});
