import { randomBytes, randomUUID } from 'node:crypto';
import { VISITOR, type HiddenPlace, type MutedMoment } from '@rodnapamet/domain';
import { describe, expect, it } from 'vitest';
import {
  checkFile,
  finishFile,
  keepInterview,
  keptKey,
  leaveOut,
  linkTo,
  removeFile,
  sendItem,
  settleItem,
  takeItemBack,
  type HideTools,
} from '../../src/archive/index.ts';
import { agreeToRecording } from '../../src/consent/index.ts';
import { madeUpPhoto, testLinks } from '../../src/testing/index.ts';
import { fileArchive, granny, TALK } from './tools.ts';

const { signal } = new AbortController();
const FACE: HiddenPlace = { x: 500, y: 300, radius: 40 };
const OTHER: HiddenPlace = { x: 100, y: 200, radius: 30 };
const NUMBERS = { face: [500, 300, 40], both: [100, 200, 30, 500, 300, 40] };

/** A draft with a photograph that we have looked at, on which somebody can be recognised. */
async function world() {
  const all = await fileArchive();
  const item = await all.draft();
  await all.keep(item);
  const file = await all.bring(item, madeUpPhoto());
  const tools = { ...all.tools, signal, links: testLinks };
  await checkFile(file, tools);

  const hide = (...places: readonly HiddenPlace[]) =>
    all.keep(item, { showsLiving: true, hidden: [{ file, places }] });
  const send = () => sendItem(all.ana, item, tools);
  const places = async () => {
    const { hidden, veiled } = (await all.fileRow(file)) ?? {};
    return { hidden, veiled };
  };
  const stateOf = async () => (await all.row(item))?.['state'];
  /** What our copy of the picture is, with some places hidden or with none. */
  const copy = async (hidden: readonly number[] = []) => {
    const found = await tools.files.read(keptKey(file, 'small', { without: hidden }));
    return found && Buffer.from(found.bytes).toString();
  };
  const events = async () => {
    const { rows } = await all.database.admin.query<{ about: string }>(
      `SELECT aggregate_id AS about FROM outbox WHERE name = 'archive_file.hidden'`,
    );
    return rows.map(({ about }) => about);
  };
  return { ...all, tools, item, file, hide, send, places, stateOf, copy, events };
}

/** A draft with a recording of a minute that we have looked at. */
async function recorded() {
  const all = await fileArchive();
  const item = await all.draft('audio');
  await all.keep(item, TALK);
  const song = Buffer.from('ID3 a song');
  const { id: file } = await all.announce(item, song, { type: 'audio/mpeg' });
  await all.deliver(file, song, [1]);
  await finishFile(all.ana, file, all.tools);
  const linkSecret = randomBytes(16).toString('hex');
  const tools = { ...all.tools, signal, linkSecret, links: testLinks };
  await checkFile(file, tools);

  const speaker = granny({ relation: 'self' });
  const mute = (...moments: readonly MutedMoment[]) =>
    keepInterview(
      all.ana,
      item,
      {
        ...{ form: 'talk', story: null, chapters: [], speakers: [speaker] },
        muted: [{ file, moments }],
      },
      tools,
    );
  const moments = async () => {
    const { muted, silenced } = (await all.fileRow(file)) ?? {};
    return { muted, silenced };
  };
  /** Where the storage has what somebody hears of it. */
  const heard = async (viewer: Parameters<typeof linkTo>[0] = all.ana) =>
    (await linkTo(viewer, { id: file, name: 'sound' }, tools)).address;
  /** What is in our copy of it, with some moments muted or with none. */
  const copy = async (muted: readonly number[] = []) => {
    const found = await tools.files.read(keptKey(file, 'sound', { without: muted }));
    return found && Buffer.from(found.bytes).toString();
  };
  const send = async () => {
    await agreeToRecording(
      all.ana,
      {
        ...{ item, speaker: speaker.id, id: randomUUID(), purpose: 'recording', textVersion: 2 },
        ...{ language: 'bg', way: 'tap', named: null, heard: null },
      },
      tools,
    );
    await sendItem(all.ana, item, tools);
  };
  return { ...all, tools, item, file, mute, moments, heard, copy, send };
}

describe('a place in a picture', () => {
  it('is hidden, and is not any more, as long as the item is a draft', async () => {
    const { hide, keep, item, places, open } = await world();

    await hide(FACE, OTHER);
    expect(await places()).toMatchObject({ hidden: NUMBERS.both });
    expect((await open(item)).files[0]?.hidden).toEqual([OTHER, FACE]);

    // A program that does not know of hidden places uncovers nobody.
    await keep(item, { showsLiving: true, title: 'Друго име' });
    expect(await places()).toMatchObject({ hidden: NUMBERS.both });

    await hide(FACE);
    expect(await places()).toMatchObject({ hidden: NUMBERS.face });
    await keep(item, { hidden: [] });
    expect(await places()).toMatchObject({ hidden: [] });
  });

  it('is only in a picture of the item, and in each of them once', async () => {
    const { item, file, keep, bring, draft, places } = await world();
    const arrived = await bring(item, madeUpPhoto('back'));
    const other = await bring(await draft(), madeUpPhoto('other'));
    const wish = (id: string) => ({ file: id, places: [FACE] });

    for (const hidden of [
      [wish(randomUUID())],
      [wish(other)],
      [wish(file), wish(arrived)],
      [wish(file), wish(file)],
    ])
      await expect(keep(item, { kind: 'album', hidden })).rejects.toMatchObject({
        code: 'bad_request',
        details: { fields: ['body.hidden'] },
      });
    expect(await places()).toMatchObject({ hidden: [] });
  });

  it('is needed for a photograph of somebody who lives', async () => {
    const { keep, item, hide, send, stateOf, events, file } = await world();
    await keep(item, { showsLiving: true });
    await expect(send()).rejects.toMatchObject({ details: { fields: ['body.hidden'] } });
    expect(await stateOf()).toBe('draft');

    await hide(FACE);
    await send();

    expect(await stateOf()).toBe('uploaded');
    expect(await events()).toEqual([file]);
  });
});

describe('a picture with hidden places', () => {
  it('has copies of its own, and nobody decides about the item before', async () => {
    const { item, file, hide, send, tools, stateOf, places, copy } = await world();
    await hide(FACE);
    await send();
    await settleItem(item, tools);
    expect(await stateOf()).toBe('processing');

    await leaveOut(file, tools);

    expect(await copy(NUMBERS.face)).toBe('a made-up copy: small without 500,300,40');
    expect(await copy()).toBe('a made-up copy: small');
    expect(await places()).toEqual({ hidden: NUMBERS.face, veiled: NUMBERS.face });
    await settleItem(item, tools);
    expect(await stateOf()).toBe('in_review');
  });

  it('is shown as it is to the contributor, until others look at it', async () => {
    const { ana, item, file, hide, send, tools, move } = await world();
    const seen = async (viewer: Parameters<typeof linkTo>[0] = ana) =>
      (await linkTo(viewer, { id: file, name: 'small' }, tools)).address;
    const withoutFace = keptKey(file, 'small', { without: NUMBERS.face });
    await hide(FACE);
    await send();
    expect(await seen()).toContain(keptKey(file, 'small'));
    await leaveOut(file, tools);
    await settleItem(item, tools);

    expect(await seen()).toContain(withoutFace);
    await move(item, 'team', 'published');
    expect(await seen(VISITOR)).toContain(withoutFace);
    expect(await seen()).toContain(withoutFace);
    await expect(linkTo(VISITOR, { id: file, name: 'original' }, tools)).rejects.toMatchObject({
      code: 'not_found',
    });

    await takeItemBack(ana, item, tools);
    expect(await seen()).toContain(keptKey(file, 'small'));
  });

  it('is drawn again when something else is hidden meanwhile', async () => {
    const { file, hide, tools, places, copy } = await world();
    await hide(FACE);
    const convert: HideTools['converters']['convert'] = async (task) => {
      const made = await tools.converters.convert(task);
      if (task.hidden?.length === 1) await hide(FACE, OTHER);
      return made;
    };

    await leaveOut(file, { ...tools, converters: { convert } });

    expect(await places()).toEqual({ hidden: NUMBERS.both, veiled: NUMBERS.both });
    expect(await copy(NUMBERS.both)).toBe(
      'a made-up copy: small without 100,200,30 without 500,300,40',
    );
  });

  it('needs no new copies when nothing is hidden any more', async () => {
    const { file, item, hide, keep, send, tools, places, events } = await world();
    await hide(FACE);
    await leaveOut(file, tools);
    await keep(item, { hidden: [] });
    const convert = () => Promise.reject(new Error('Nothing is drawn.'));

    await send();
    expect(await events()).toEqual([file]);
    await leaveOut(file, { ...tools, converters: { convert } });
    await leaveOut(file, { ...tools, converters: { convert } });

    expect(await places()).toEqual({ hidden: [], veiled: [] });
  });

  it('leaves no copies when it is taken out while we draw', async () => {
    const { ana, file, hide, tools, copy } = await world();
    await hide(FACE);
    const convert: HideTools['converters']['convert'] = async (task) => {
      await removeFile(ana, file, tools);
      return tools.converters.convert(task);
    };

    await leaveOut(file, { ...tools, converters: { convert } });

    expect(await copy(NUMBERS.face)).toBeUndefined();
    expect(await copy()).toBeUndefined();
  });

  it('is tried again later if we cannot draw it', async () => {
    const { file, hide, tools, places } = await world();
    await hide(FACE);

    const convert = () => Promise.resolve({ fault: 'broken' as const });
    await expect(leaveOut(file, { ...tools, converters: { convert } })).rejects.toThrow('broken');
    await tools.files.remove(keptKey(file, 'original'));
    await expect(leaveOut(file, tools)).rejects.toThrow('is not in the storage');

    expect(await places()).toEqual({ hidden: NUMBERS.face, veiled: [] });
  });
});

describe('a recording with muted moments', () => {
  const NAME: MutedMoment = { from: 12, to: 15 };
  const MUTED = [12, 15];

  it('has a copy of its own in which nobody hears them', async () => {
    const { file, mute, moments, copy, tools } = await recorded();
    await mute(NAME);
    expect(await moments()).toEqual({ muted: MUTED, silenced: [] });

    await leaveOut(file, tools);

    expect(await copy(MUTED)).toBe('a made-up copy: sound silent 12-15');
    expect(await copy()).toBe('a made-up copy: sound');
    expect(await moments()).toEqual({ muted: MUTED, silenced: MUTED });
  });

  it('is heard as a whole by the contributor only, and only until others hear it', async () => {
    const { clock, file, item, mute, move, heard, send, tools } = await recorded();
    await mute(NAME);
    await leaveOut(file, tools);
    const whole = keptKey(file, 'sound');
    const without = keptKey(file, 'sound', { without: MUTED });
    expect(await heard()).toContain(whole);

    await send();
    await move(item, 'server', 'processing');
    expect(await heard()).toContain(whole);
    await move(item, 'server', 'in_review');
    expect(await heard()).toContain(without);
    clock.advance(14 * 24 * 60 * 60 * 1000);
    await move(item, 'team', 'published');
    expect(await heard()).toContain(without);
    expect(await heard(VISITOR)).toContain(without);
  });

  it('is decided about only once nobody hears them any more', async () => {
    const { file, item, mute, row, send, tools } = await recorded();
    const state = async () => (await row(item))?.['state'];
    await mute(NAME);
    await send();
    await settleItem(item, tools);
    expect(await state()).toBe('processing');

    await leaveOut(file, tools);
    await settleItem(item, tools);

    expect(await state()).toBe('in_review');
  });
});
