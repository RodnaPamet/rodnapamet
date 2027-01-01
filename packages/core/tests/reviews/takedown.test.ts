import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import bg from '../../messages/bg.json' with { type: 'json' };
import { removeOwnItem, takeItemBack, whetherPublic } from '../../src/archive/index.ts';
import { addGiver, takeBackByCode } from '../../src/consent/index.ts';
import { HOUR, NUMBER, SITE } from '../accounts/tools.ts';
import { granny, PHOTO } from '../archive/tools.ts';
import { BOYAN } from '../console/tools.ts';
import { makeSteward } from '../stewards/tools.ts';
import { reviews, reviewsOfTalks, WHY } from './tools.ts';

const MINUTE = HOUR / 60;
const DAY = 24 * HOUR;
const CONFLICT = { code: 'conflict' };
const FORBIDDEN = { code: 'forbidden' };
const { account, phone, news } = bg;
const DOWN = { kind: 'photo', title: 'Жътва край реката', removedAt: null, ...WHY } as const;

/** Our team with an item of Boyan that everybody can see. */
async function published() {
  const all = await reviews();
  const item = await all.waiting();
  await all.take(all.iva, item);
  await all.publish(all.iva, item);
  const sentAt = all.clock.now();
  all.clock.advance(MINUTE);
  return { ...all, item, sentAt };
}

describe('taking an item down', () => {
  it('hides it at once, and whoever has brought it reads why', async () => {
    const { item, sentAt, takeDown, takedowns, stateOf, acts, hidden, list, iva, clock, database } =
      await published();
    await takeDown(iva, item);
    expect(await stateOf(item)).toBe('hidden');
    expect(await whetherPublic(item, database)).toBe(false);
    expect(await takedowns()).toEqual([{ ...DOWN, item, sentAt, takenDownAt: clock.now() }]);
    expect((await acts()).at(-1)).toEqual({ action: 'item_taken_down', item, by: iva.id });

    // Somebody of us has to look at it again.
    expect((await list(iva)).items).toEqual([]);
    expect((await hidden(iva)).items).toMatchObject([
      { id: item, hiddenAt: clock.now().toISOString(), taken: null, title: PHOTO.title },
    ]);
  });

  it('tells them in a letter and in a message that a person has decided so, and what they can do', async () => {
    const { item, takeDown, remove, take, staff, iva, ana, boyan, database } = await published();
    const { notices, post, sms, change } = staff;
    await notices();
    await takeDown(iva, item);
    expect(await notices()).toEqual({
      letters: [{ to: BOYAN, subject: account.itemTakenDown.subject }],
      messages: [],
    });
    const text = post.letters.at(-1)?.text ?? '';
    expect(text).toContain('Какво е: снимка\nКога го изпрати: 1 март 2027');
    expect(text).toContain(`${news.suspension.ground.law} ${news.takedown.cause.report}`);
    expect(text).toContain(`\n\n${WHY.explanation}\n\n`);
    expect(text).toContain(`\n${SITE}/prinos\n`);
    expect(text).toContain('до шест месеца');
    expect(text).not.toContain(PHOTO.title);
    expect(text.replace(WHY.explanation, '')).not.toMatch(/[{}]/u);

    await change(boyan.session, { phone: NUMBER });
    await database.admin.query('UPDATE member SET email = NULL WHERE id = $1', [boyan.id]);
    await notices();
    await take(ana, item);
    await remove(ana, item);
    await notices();
    expect(sms.messages.at(-1)?.text).toBe(phone.itemRemoved.replace('{team}', 'team@example.org'));
  });

  it('is told only as long as the reasons are there', async () => {
    const { item, takeDown, take, publish, staff, iva } = await published();
    await staff.notices();
    await takeDown(iva, item);
    await take(iva, item);
    await publish(iva, item, ['words', 'pictures', 'living', 'rights']);
    expect(await staff.notices()).toEqual({ letters: [], messages: [] });
  });

  it('needs somebody who may review the item', async () => {
    const { waiting, takeDown, stateOf, iva, ana, boyan, staff, shelf, tools } = await reviews();
    const item = await waiting();
    await expect(takeDown(boyan, item)).rejects.toMatchObject(FORBIDDEN);
    await makeSteward(await ana.now(), (await iva.now()).member, '12', tools);
    await expect(takeDown(iva, item)).rejects.toMatchObject(FORBIDDEN);
    await expect(takeDown(ana, randomUUID())).rejects.toMatchObject({ code: 'not_found' });
    expect(await stateOf(item)).toBe('in_review');
    await expect(takeDown(ana, await shelf.begin())).rejects.toMatchObject(CONFLICT);
    expect(staff.post.letters.map(({ subject }) => subject)).not.toContain(
      account.itemTakenDown.subject,
    );
  });

  it('takes it from whoever was looking at it', async () => {
    const { waiting, take, takeDown, publish, stateOf, hidden, iva, ana } = await reviews();
    const item = await waiting();
    await take(iva, item);
    await takeDown(ana, item);
    expect((await hidden(iva)).items).toMatchObject([{ id: item, taken: null }]);
    await expect(publish(iva, item)).rejects.toMatchObject(CONFLICT);
    expect(await stateOf(item)).toBe('hidden');
  });

  it('puts new reasons in the place of the old ones', async () => {
    const { item, sentAt, takeDown, takedowns, take, open, iva, ana, clock, database } =
      await published();
    await takeDown(iva, item);
    const since = clock.now();
    clock.advance(HOUR);
    const why = {
      ground: 'rules',
      cause: 'team',
      explanation: 'На снимката има чуждо дете.',
    } as const;
    await takeDown(ana, item, why);
    expect(await takedowns()).toEqual([
      { ...DOWN, item, sentAt, takenDownAt: clock.now(), ...why },
    ]);
    await take(iva, item);
    expect(await open(iva, item)).toMatchObject({
      hiddenAt: since,
      takedown: { takenDownAt: clock.now(), isYours: false, ...why },
    });
    const { rows } = await database.admin.query<{ open: number; all: number }>(
      `SELECT count(*) FILTER (WHERE ended_at IS NULL)::integer AS open, count(*)::integer AS all
       FROM item_takedown WHERE item_id = $1`,
      [item],
    );
    expect(rows).toEqual([{ open: 1, all: 2 }]);
  });
});

describe('an item that has been taken down', () => {
  it('is removed for good only by somebody else', async () => {
    const all = await published();
    const { item, sentAt, takeDown, take, remove, takedowns, open, stateOf, acts } = all;
    const { iva, ana, clock, shelf, database, hidden, send } = all;
    await takeDown(iva, item);
    const takenDownAt = clock.now();
    clock.advance(HOUR);
    await expect(remove(ana, item)).rejects.toMatchObject(CONFLICT);
    await take(iva, item);
    expect(await open(iva, item)).toMatchObject({ takedown: { isYours: true, takenDownAt } });
    await expect(remove(iva, item)).rejects.toMatchObject(FORBIDDEN);
    expect(await stateOf(item)).toBe('hidden');

    clock.advance(DAY);
    await take(ana, item);
    await remove(ana, item);
    expect(await stateOf(item)).toBe('removed');
    expect((await hidden(ana)).items).toEqual([]);
    expect(await takedowns()).toEqual([
      { ...DOWN, item, sentAt, takenDownAt, title: null, removedAt: clock.now() },
    ]);
    expect((await acts()).at(-1)).toEqual({ action: 'item_removed', item, by: ana.id });
    const { rows } = await database.admin.query(
      `SELECT title, (SELECT count(*)::integer FROM archive_file WHERE item_id = $1) AS files
       FROM archive_item WHERE id = $1`,
      [item],
    );
    expect(rows).toEqual([{ title: null, files: 0 }]);

    // Nobody brings it back.
    await expect(shelf.open(item)).rejects.toMatchObject({ code: 'not_found' });
    await expect(send(item)).rejects.toMatchObject({ code: 'not_found' });
    await expect(takeDown(iva, item)).rejects.toMatchObject({ code: 'not_found' });
    await expect(take(iva, item)).rejects.toMatchObject({ code: 'not_found' });
  });

  it('goes back to the site after the same questions as a new one', async () => {
    const { item, takeDown, take, publish, takedowns, stateOf, database, iva } = await published();
    await takeDown(iva, item);
    await take(iva, item);
    await expect(publish(iva, item, ['words'])).rejects.toMatchObject({ code: 'bad_request' });
    await publish(iva, item, ['words', 'pictures', 'living', 'rights']);
    expect(await stateOf(item)).toBe('published');
    expect(await whetherPublic(item, database)).toBe(true);
    expect(await takedowns()).toEqual([]);
  });

  it('goes back to its contributor, who reads what has to be better', async () => {
    const { item, takeDown, take, sendBack, takedowns, stateOf, shelf, send, iva, ana, open } =
      await published();
    await takeDown(iva, item);
    await take(ana, item);
    await sendBack(ana, item, ['rights_unclear']);
    expect(await stateOf(item)).toBe('draft');
    expect(await takedowns()).toEqual([]);
    expect((await shelf.open(item)).decision).toMatchObject({ reasons: ['rights_unclear'] });

    await send(item);
    await take(ana, item);
    expect(await open(ana, item)).toMatchObject({
      reasons: expect.arrayContaining(['watched']) as string[],
      ...{ hiddenAt: null, takedown: null },
    });
  });

  it('can still be removed by whoever has brought it, and that needs no reasons', async () => {
    const { item, takeDown, takedowns, stateOf, hidden, iva, member, tools } = await published();
    await takeDown(iva, item);
    await expect(takeItemBack(member, item, tools)).rejects.toMatchObject(CONFLICT);
    await removeOwnItem(member, item, tools);
    expect(await stateOf(item)).toBe('removed');
    expect(await takedowns()).toEqual([]);
    expect((await hidden(iva)).items).toEqual([]);
  });
});

describe('an item that nobody sees because somebody does not agree any more', () => {
  it('waits for our team, which cannot remove it without giving reasons', async () => {
    const all = await reviewsOfTalks();
    const { shelf, send, take, publish, remove, hidden, open, takeDown, stateOf } = all;
    const { iva, ana, clock, database, member } = all;
    const donka = granny();
    await shelf.tell({ speakers: [donka] });
    await shelf.agree(donka.id);
    await send(shelf.item);
    clock.advance(14 * DAY);
    await take(iva, shelf.item);
    await publish(iva, shelf.item, ['words', 'living', 'sound', 'consent', 'rights']);
    const giver = { id: randomUUID(), way: 'spoken', textVersion: 1, language: 'bg' } as const;
    const code = await addGiver(member, giver, shelf.tools);
    await database.admin.query('UPDATE archive_item SET giver = $2 WHERE id = $1', [
      shelf.item,
      giver.id,
    ]);
    await takeBackByCode({ code, consent: giver.id }, shelf.tools);
    expect(await stateOf(shelf.item)).toBe('hidden');

    expect((await hidden(iva)).items).toMatchObject([{ id: shelf.item }]);
    await take(iva, shelf.item);
    expect(await open(iva, shelf.item)).toMatchObject({ hiddenAt: clock.now(), takedown: null });
    await expect(remove(iva, shelf.item)).rejects.toMatchObject(CONFLICT);
    await expect(
      publish(iva, shelf.item, ['words', 'living', 'sound', 'consent', 'rights', 'double']),
    ).rejects.toMatchObject(CONFLICT);

    await takeDown(iva, shelf.item);
    await take(ana, shelf.item);
    await remove(ana, shelf.item);
    expect(await stateOf(shelf.item)).toBe('removed');
  });
});
