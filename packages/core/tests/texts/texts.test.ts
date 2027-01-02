import type { TextWish } from '@rodnapamet/contracts';
import { EXAMPLES, plantExamples } from '@rodnapamet/db/testing/examples';
import { plantAreas } from '@rodnapamet/db/testing/planters';
import { describe, expect, it } from 'vitest';
import { textOnPage } from '../../src/archive/index.ts';
import { appoint } from '../../src/staff.ts';
import {
  correctText,
  decideTextCorrection,
  listOwnTextCorrections,
  listTextCorrections,
  listTextVersions,
  openText,
  restoreText,
} from '../../src/texts/index.ts';
import { team } from '../console/tools.ts';
import { happened } from '../notifications/happened.ts';
import { makeSteward } from '../stewards/tools.ts';

const [BELITSA, PAGE] = ['12', { item: EXAMPLES.book, number: 1 }];
const FILE = '0197a3c4-5b6d-7e8f-9a0b-1c2d3e4f5a85';
const [TITLE, REGION, BY] = ['ПѢСНИ', 'отъ нашия край', 'Събрани отъ единъ учитель'];
const AS_READ = `${TITLE}\n${REGION}\n\n${BY}`;
const [FIRST, LAST] = [
  `НАРОДНИ ПѢСНИ\n${REGION}\n\n${BY}`,
  `${TITLE}\n${REGION}\n\n${BY} въ 1903 г.`,
];
const REASON = 'На страницата не пише така.';
const NOWHERE = '0197a3c4-5b6d-7e8f-9a0b-1c2d3e4f5aff';

/**
 * A book that everybody can read, with Ana and Iva of our team, Boyan, who looks after the village that it is about,
 * Mira, whom we trust, and Daria, who has an ordinary account.
 */
async function library() {
  const all = await team();
  const { tools, database, join, signedIn, addApp, ana, boyan } = all;
  await plantAreas(database);
  await plantExamples(database.admin, BELITSA);
  await addApp(boyan.session);
  await makeSteward(await ana.now(), (await boyan.now()).member, BELITSA, tools);
  const newcomer = async (email: string) => {
    const session = await join(email);
    return { session, id: (await signedIn(session)).member.id, now: () => signedIn(session) };
  };
  const [daria, mira] = [await newcomer('daria@example.org'), await newcomer('mira@example.org')];
  // Only somebody whose age we know can be trusted with more.
  await database.admin.query("INSERT INTO profile (member_id, name) VALUES ($1, 'Мира')", [
    mira.id,
  ]);
  await appoint(await ana.now(), { memberId: mira.id, role: 'trusted', settlement: null }, tools);

  type Somebody = typeof ana;
  const open = async (who: Somebody, page = PAGE) => openText(await who.now(), page, tools);
  const correct = async (who: Somebody, text: string, wish: Partial<TextWish> = {}, page = PAGE) =>
    correctText(await who.now(), page, { version: 1, text, isWhole: false, ...wish }, tools);
  const waiting = async (who: Somebody, wish: Parameters<typeof listTextCorrections>[1] = {}) =>
    listTextCorrections(await who.now(), wish, tools);
  const own = async (who: Somebody, wish: Parameters<typeof listOwnTextCorrections>[1] = {}) =>
    listOwnTextCorrections((await who.now()).member, wish, tools);
  const decide = async (who: Somebody, id: string, reason?: string) =>
    decideTextCorrection(
      await who.now(),
      id,
      reason === undefined ? { decision: 'accept' } : { decision: 'decline', reason },
      tools,
    );
  /** The one that waits, for those who can decide about it. */
  const only = async () => String((await waiting(all.iva)).corrections[0]?.id);
  const versions = async (who: Somebody, wish: Parameters<typeof listTextVersions>[2] = {}) =>
    listTextVersions(await who.now(), PAGE, wish, tools);
  const restore = async (who: Somebody, number: number, version: number, page = PAGE) =>
    restoreText(await who.now(), page, { number, version }, tools);
  /** What everybody reads. */
  const read = async () => {
    const { text, isChecked } = await textOnPage(PAGE, database);
    return { text, isChecked };
  };
  const run = (sql: string, ...values: readonly unknown[]) =>
    database.admin.query(sql, [...values]);
  /** One on each of 21 pages, from the second page on. */
  const plantCorrections = async ({ id }: Somebody) => {
    await run(
      `INSERT INTO archive_text (file_id, page, body, hides_number)
       SELECT $1, page, 'Пѣсень', false FROM generate_series(2, 22) AS page`,
      FILE,
    );
    await run(
      `INSERT INTO text_correction (id, member_id, file_id, page, version, changes, is_whole, sent_at)
       SELECT gen_random_uuid(), $1, $2, page, 1, '[{"at":0,"before":["Пѣсень"],"after":["Песен"]}]', false,
         TIMESTAMPTZ '2027-01-01' + page * INTERVAL '1 minute'
       FROM generate_series(2, 22) AS page`,
      ...[id, FILE],
    );
  };
  return {
    ...{ plantCorrections },
    ...{
      ...all,
      daria,
      mira,
      open,
      correct,
      waiting,
      own,
      decide,
      only,
      versions,
      restore,
      read,
      run,
    },
  };
}

describe('the text of a page', () => {
  it('opens for a member who wants to correct it', async () => {
    const { open, daria, mira, boyan, iva } = await library();
    expect(await open(daria)).toEqual({
      item: { id: EXAMPLES.book, title: 'Песни от нашия край', language: 'bg', pages: 120 },
      ...{ size: { width: 1700, height: 2400 }, sound: null },
      ...{ number: 1, version: 1, text: AS_READ, isChecked: false },
      ...{ takesEffect: false, canDecide: false, own: null },
    });
    expect(await open(mira)).toMatchObject({ takesEffect: true, canDecide: false });
    expect(await open(boyan)).toMatchObject({ takesEffect: true, canDecide: true });
    expect(await open(iva)).toMatchObject({ takesEffect: true, canDecide: true });
  });

  it('is not there where no program has read, and not for what nobody may see', async () => {
    const { open, correct, restore, iva, run } = await library();
    const nothing = { code: 'not_found' };
    for (const page of [
      { item: EXAMPLES.book, number: 2 },
      { item: EXAMPLES.book, number: 121 },
      { item: EXAMPLES.photo, number: 1 },
      { item: NOWHERE, number: 1 },
    ]) {
      await expect(open(iva, page)).rejects.toMatchObject(nothing);
      await expect(correct(iva, FIRST, {}, page)).rejects.toMatchObject(nothing);
      await expect(restore(iva, 1, 1, page)).rejects.toMatchObject(nothing);
    }
    await run("UPDATE archive_item SET state = 'hidden' WHERE id = $1", EXAMPLES.book);
    await expect(open(iva)).rejects.toMatchObject(nothing);
    await expect(correct(iva, FIRST)).rejects.toMatchObject(nothing);
  });
});

describe('a correction of a text', () => {
  it('waits until somebody decides, and everybody reads the text as it was', async () => {
    const { open, correct, waiting, read, daria, boyan, iva, clock } = await library();
    const sentAt = clock.now().toISOString();
    expect(await correct(daria, FIRST)).toEqual({ state: 'waiting' });
    expect(await read()).toEqual({ text: AS_READ, isChecked: false });
    expect(await open(daria)).toMatchObject({
      text: AS_READ,
      own: { state: 'waiting', sentAt, reason: null, text: FIRST },
    });
    expect((await open(iva)).own).toBeNull();

    const { corrections, next } = await waiting(boyan);
    expect(next).toBeNull();
    expect(corrections).toEqual([
      {
        ...{ id: expect.any(String) as string, number: 1, sound: null, sentAt },
        item: { id: EXAMPLES.book, title: 'Песни от нашия край' },
        changes: [{ at: 0, before: [TITLE], after: ['НАРОДНИ ПѢСНИ'] }],
        ...{ isWhole: false, fits: true, isYours: false, member: null },
      },
    ]);
    expect((await waiting(iva)).corrections).toMatchObject([{ member: daria.id }]);
    await expect(waiting(daria)).rejects.toMatchObject({ code: 'forbidden' });
  });

  it('takes the place of the one before it, also when it is only about something else', async () => {
    const { correct, waiting, daria, iva } = await library();
    await correct(daria, FIRST);
    await correct(daria, LAST);
    expect((await waiting(iva)).corrections).toMatchObject([
      { changes: [{ before: [BY], after: [`${BY} въ 1903 г.`] }] },
    ]);
  });

  it('takes effect at once for those whom we trust, and for those who may decide', async () => {
    const { open, correct, read, waiting, record, mira, boyan, ana, clock } = await library();
    const sentAt = clock.now().toISOString();
    expect(await correct(mira, FIRST)).toEqual({ state: 'accepted' });
    expect(await read()).toEqual({ text: FIRST, isChecked: false });
    expect(await open(mira)).toMatchObject({
      ...{ version: 2, text: FIRST },
      own: { state: 'accepted', sentAt, reason: null, text: null },
    });
    expect(await correct(boyan, AS_READ, { version: 2, isWhole: true })).toEqual({
      state: 'accepted',
    });
    expect(await read()).toEqual({ text: AS_READ, isChecked: true });
    expect((await waiting(ana)).corrections).toEqual([]);
    // They have decided about nobody else's work.
    expect((await record(ana)).acts.filter(({ item }) => item !== null)).toEqual([]);
  });

  it('waits also for those whom we trust, if one of us has to look at such an item', async () => {
    const { open, correct, read, mira, run } = await library();
    const set = (what: string) =>
      run(`UPDATE archive_item SET ${what} WHERE id = $1`, EXAMPLES.book);
    const careful = { takesEffect: false, canDecide: false };
    await set('shows_living = true');
    expect(await open(mira)).toMatchObject(careful);
    expect(await correct(mira, FIRST)).toEqual({ state: 'waiting' });
    expect(await read()).toEqual({ text: AS_READ, isChecked: false });
    await set('shows_living = false, watched = true');
    expect(await open(mira)).toMatchObject(careful);
    await set('watched = false');
    await run('UPDATE archive_text SET hides_number = true');
    expect(await open(mira)).toMatchObject(careful);
    await run('UPDATE archive_text SET hides_number = false');
    expect(await open(mira)).toMatchObject({ takesEffect: true });
  });

  it('says that the text is right as it is', async () => {
    const { correct, read, decide, only, daria, iva, mira } = await library();
    await expect(correct(daria, AS_READ)).rejects.toMatchObject({
      code: 'bad_request',
      details: { fields: ['body.text'] },
    });
    expect(await correct(daria, AS_READ, { isWhole: true })).toEqual({ state: 'waiting' });
    await decide(iva, await only());
    expect(await read()).toEqual({ text: AS_READ, isChecked: true });
    // Nothing is left to say.
    await expect(correct(mira, AS_READ, { version: 2, isWhole: true })).rejects.toMatchObject({
      code: 'bad_request',
    });
  });

  it('goes together with what somebody else has written on other lines meanwhile', async () => {
    const { correct, open, read, decide, only, daria, mira, iva } = await library();
    await correct(daria, LAST, { isWhole: true });
    await correct(mira, FIRST);
    const both = `НАРОДНИ ПѢСНИ\n${REGION}\n\n${BY} въ 1903 г.`;
    expect((await open(daria)).own).toMatchObject({ state: 'waiting', text: both });
    await decide(iva, await only());
    // Nobody has compared all of it with the picture.
    expect(await read()).toEqual({ text: both, isChecked: false });
    // The page was opened before the first of the two changes.
    const place = (text: string) => text.replace(REGION, `${REGION}\nСофия`);
    await correct(mira, place(AS_READ));
    expect((await read()).text).toBe(place(both));
  });

  it('is refused if somebody else has changed the same lines, or if there was no such version', async () => {
    const { correct, open, waiting, decide, only, daria, mira, iva } = await library();
    await correct(daria, FIRST);
    await correct(mira, `СТАРИ ПѢСНИ\n${REGION}\n\n${BY}`);
    await expect(correct(daria, FIRST)).rejects.toMatchObject({ code: 'conflict' });
    await expect(correct(daria, LAST, { version: 7 })).rejects.toMatchObject({ code: 'conflict' });
    expect((await open(daria)).own).toMatchObject({ state: 'waiting', text: null });
    expect((await waiting(iva)).corrections).toMatchObject([{ fits: false }]);
    await expect(decide(iva, await only())).rejects.toMatchObject({ code: 'conflict' });
    await decide(iva, await only(), REASON);
    expect((await open(daria)).own).toMatchObject({
      state: 'declined',
      reason: REASON,
      text: null,
    });
  });

  it('is one of twenty that a member can have waiting', async () => {
    const { correct, daria, run } = await library();
    await run(
      `INSERT INTO archive_text (file_id, page, body, hides_number)
       SELECT $1, page, 'Пѣсень', false FROM generate_series(2, 30) AS page`,
      FILE,
    );
    for (let number = 2; number <= 21; number += 1)
      await correct(daria, 'Песен', {}, { ...PAGE, number });
    await expect(correct(daria, FIRST)).rejects.toMatchObject({ code: 'rate_limited' });
    // One that takes the place of another is not one more.
    expect(await correct(daria, 'Песни', {}, { ...PAGE, number: 21 })).toEqual({
      state: 'waiting',
    });
  });
});

describe('a decision about a correction of a text', () => {
  it('puts it into the text, and the record says who has decided', async () => {
    const { correct, decide, only, read, waiting, record, daria, boyan, ana, database } =
      await library();
    await correct(daria, FIRST, { isWhole: true });
    const id = await only();
    await decide(boyan, id);
    expect(await read()).toEqual({ text: FIRST, isChecked: true });
    expect((await waiting(boyan)).corrections).toEqual([]);
    await expect(decide(boyan, id)).rejects.toMatchObject({ code: 'conflict' });
    const [act] = (await record(ana)).acts;
    expect(act).toMatchObject({
      ...{ action: 'text_accepted', by: { id: boyan.id }, to: null, settlement: null },
      item: { id: EXAMPLES.book, title: 'Песни от нашия край' },
    });
    const { rows } = await database.admin.query<{ id: string }>(
      'SELECT member_id AS id FROM archive_item WHERE id = $1',
      [EXAMPLES.book],
    );
    expect((await happened(database)).sort()).toEqual(
      [
        `text_correction_accepted ${daria.id} ${EXAMPLES.book}`,
        `text_corrected ${rows[0]?.id} ${EXAMPLES.book}`,
      ].sort(),
    );
  });

  it('or stays as it was, and only whoever has sent it hears of that', async () => {
    const { correct, decide, only, read, daria, boyan, database } = await library();
    await correct(daria, FIRST);
    await decide(boyan, await only(), 'Така пише в книгата.');
    expect(await read()).toMatchObject({ text: AS_READ });
    const told = `text_correction_declined ${daria.id} ${EXAMPLES.book}`;
    expect(await happened(database)).toEqual([told]);
  });

  it('is only for those who may decide, and nobody else learns whether there is one', async () => {
    const { correct, decide, only, daria, mira, iva, run } = await library();
    await correct(daria, FIRST);
    const id = await only();
    await expect(decide(mira, id)).rejects.toMatchObject({ code: 'forbidden' });
    await expect(decide(daria, NOWHERE)).rejects.toMatchObject({ code: 'forbidden' });
    await expect(decide(iva, NOWHERE)).rejects.toMatchObject({ code: 'not_found' });
    // It waits until the item comes back.
    await run("UPDATE archive_item SET state = 'hidden' WHERE id = $1", EXAMPLES.book);
    await expect(decide(iva, id)).rejects.toMatchObject({ code: 'not_found' });
  });

  it('comes one page of the list after the other, only about what everybody can see', async () => {
    const { waiting, daria, iva, run, plantCorrections } = await library();
    await plantCorrections(daria);
    const first = await waiting(iva);
    expect(first.corrections.map(({ number }) => number)).toEqual(
      Array.from({ length: 20 }, (_, index) => index + 2),
    );
    expect(first.next).toBe(first.corrections[19]?.id);
    const rest = await waiting(iva, { after: String(first.next) });
    expect(rest).toMatchObject({ corrections: [{ number: 22 }], next: null });
    await run("UPDATE archive_item SET state = 'hidden' WHERE id = $1", EXAMPLES.book);
    expect(await waiting(iva)).toEqual({ corrections: [], next: null });
  });
});

describe("a member's own corrections of texts", () => {
  it('stay in their list, with what became of them', async () => {
    const { correct, decide, only, own, daria, mira, boyan, clock } = await library();
    const sentAt = clock.now().toISOString();
    await correct(daria, FIRST);
    const waits = {
      ...{ id: await only(), sentAt, state: 'waiting', decidedAt: null, reason: null },
      isWhole: false,
      about: {
        item: { id: EXAMPLES.book, title: 'Песни от нашия край' },
        ...{ number: 1, sound: null },
        changes: [{ at: 0, before: [TITLE], after: ['НАРОДНИ ПѢСНИ'] }],
      },
    };
    expect(await own(daria)).toEqual({ corrections: [waits], next: null });
    clock.advance(5 * 60_000);
    await decide(boyan, waits.id, REASON);
    const decided = { state: 'declined', decidedAt: clock.now().toISOString(), reason: REASON };
    expect((await own(daria)).corrections).toEqual([{ ...waits, ...decided }]);
    // Nobody else has sent anything, also not whoever has decided.
    expect(await own(mira)).toEqual({ corrections: [], next: null });
    expect(await own(boyan)).toEqual({ corrections: [], next: null });
  });

  it('say nothing about an item that nobody can see at the moment', async () => {
    const { correct, own, daria, run } = await library();
    await correct(daria, FIRST);
    await run("UPDATE archive_item SET state = 'hidden' WHERE id = $1", EXAMPLES.book);
    expect((await own(daria)).corrections).toMatchObject([{ about: null, state: 'waiting' }]);
  });

  it('come one page of the list after the other, the newest first', async () => {
    const { own, daria, plantCorrections } = await library();
    await plantCorrections(daria);
    const first = await own(daria);
    expect(first.corrections.map(({ about }) => about?.number)).toEqual(
      Array.from({ length: 20 }, (_, index) => 22 - index),
    );
    expect(first.next).toBe(first.corrections[19]?.id);
    const rest = await own(daria, { after: String(first.next) });
    expect(rest).toMatchObject({ corrections: [{ about: { number: 2 } }], next: null });
  });
});

describe('the versions of a text', () => {
  it('say what has changed, and only our team sees by whom', async () => {
    const { correct, decide, only, versions, daria, mira, boyan, iva, clock } = await library();
    const madeAt = clock.now().toISOString();
    await correct(mira, FIRST);
    await correct(daria, FIRST, { version: 2, isWhole: true });
    await decide(boyan, await only());
    const all = [
      { number: 3, madeAt, isChecked: true, restored: null, changes: [], member: daria.id },
      {
        ...{ number: 2, madeAt, isChecked: false, restored: null, member: mira.id },
        changes: [{ at: 0, before: [TITLE], after: ['НАРОДНИ ПѢСНИ'] }],
      },
      { number: 1, madeAt: null, isChecked: false, restored: null, changes: [], member: null },
    ];
    expect(await versions(iva)).toEqual({ versions: all, next: null });
    expect(await versions(boyan)).toEqual({
      versions: all.map((version) => ({ ...version, member: null })),
      next: null,
    });
    expect((await versions(iva, { before: 2 })).versions).toEqual(all.slice(2));
    expect((await versions(iva, { before: 1 })).versions).toEqual([]);
    await expect(versions(mira)).rejects.toMatchObject({ code: 'forbidden' });
  });

  it('come one page of the list after the other', async () => {
    const { versions, iva, run } = await library();
    await run(
      `INSERT INTO text_version (file_id, page, number, body, is_checked, made_at)
       SELECT $1, 1, number, 'Пѣсень ' || number, false, now() FROM generate_series(2, 22) AS number`,
      FILE,
    );
    const first = await versions(iva);
    expect([first.versions.length, first.versions[19]?.number, first.next]).toEqual([20, 3, 3]);
    expect(first.versions[19]?.changes).toEqual([
      { at: 0, before: ['Пѣсень 2'], after: ['Пѣсень 3'] },
    ]);
    const rest = await versions(iva, { before: Number(first.next) });
    expect(rest.versions.map(({ number }) => number)).toEqual([2, 1]);
    expect(rest.next).toBeNull();
  });

  it('can be brought back, which is one version more', async () => {
    const { correct, restore, read, versions, record, mira, boyan, iva, ana } = await library();
    await correct(mira, FIRST);
    await expect(restore(mira, 1, 2)).rejects.toMatchObject({ code: 'forbidden' });
    await expect(restore(iva, 1, 1)).rejects.toMatchObject({ code: 'conflict' });
    await expect(restore(iva, 2, 2)).rejects.toMatchObject({ code: 'conflict' });
    await expect(restore(iva, 5, 2)).rejects.toMatchObject({ code: 'not_found' });
    await restore(boyan, 1, 2);
    expect(await read()).toEqual({ text: AS_READ, isChecked: false });
    expect((await versions(iva)).versions[0]).toMatchObject({
      number: 3,
      restored: 1,
      member: null,
    });
    expect((await record(ana)).acts[0]).toMatchObject({
      ...{ action: 'text_restored', by: { id: boyan.id }, item: { id: EXAMPLES.book } },
    });
  });
});

describe('the text of a recording', () => {
  const SECOND = { item: EXAMPLES.talk, number: 2 };
  const SPOKEN = { part: 2, seconds: 245, from: 0, to: 245 };
  const SONG = 'Мащерка бера, мале ле, мащерка бера за чая.';
  /** With the second word of the song put right. */
  const sungIn = (text: string) =>
    text.replace(SONG, 'Мащерка брах, мале ле, мащерка бера за чая.');

  it('opens with the part in which one hears it, and has no picture', async () => {
    const { open, daria } = await library();
    expect(await open(daria, SECOND)).toMatchObject({
      item: { id: EXAMPLES.talk, title: 'Билки и песни от село', language: 'bg', pages: 2 },
      ...{ size: { width: 1, height: 1 }, sound: SPOKEN, number: 2, version: 1, isChecked: false },
      text: expect.stringContaining(SONG) as string,
    });
    expect(await open(daria, { ...SECOND, number: 1 })).toMatchObject({
      sound: { part: 1, seconds: 600, from: 0, to: 600 },
      text: expect.stringContaining('4:55 […]') as string,
    });
  });

  it('waits for somebody to hear it, also if we trust who corrects it', async () => {
    const all = await library();
    const { open, correct, waiting, only, decide, run, mira, iva, database } = all;
    const { text } = await open(mira, SECOND);

    expect(await correct(mira, sungIn(text), { isWhole: true }, SECOND)).toEqual({
      state: 'waiting',
    });
    expect((await waiting(iva)).corrections).toMatchObject([
      { number: 2, sound: SPOKEN, item: { id: EXAMPLES.talk } },
    ]);
    await decide(iva, await only());

    expect(await textOnPage(SECOND, database)).toMatchObject({
      ...{ text: sungIn(text), isChecked: true },
    });
    // Nobody looks for the times.
    const { rows } = await run('SELECT words FROM text_version');
    expect(rows).toEqual([{ words: expect.stringMatching(/ мащерка брах мале /u) as string }]);
    expect(rows).toEqual([{ words: expect.not.stringMatching(/[0-9]/u) as string }]);
  });

  it('takes no time that is not heard on the page', async () => {
    const { open, correct, boyan } = await library();
    const { text } = await open(boyan, SECOND);
    for (const wrong of [`${text}\n0:01 Край.`, `${text}\n4:06 Край.`]) {
      await expect(correct(boyan, wrong, {}, SECOND)).rejects.toMatchObject({
        ...{ code: 'bad_request', details: { fields: ['body.text'] } },
      });
    }
    expect(await correct(boyan, `${text}\n4:05 Край.`, {}, SECOND)).toEqual({ state: 'accepted' });
  });

  it('is corrected at once by whoever looks after the village', async () => {
    const { open, correct, boyan } = await library();
    const { text } = await open(boyan, SECOND);
    expect(await correct(boyan, sungIn(text), {}, SECOND)).toMatchObject({ state: 'accepted' });
  });
});
