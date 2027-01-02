import { describe, expect, it } from 'vitest';
import { leave } from '../../src/accounts/index.ts';
import { stopToken } from '../../src/accounts/tokens.ts';
import {
  gatherNotifications,
  haveSeen,
  listNotifications,
  setWishes,
  stopLetters,
  tellOfNotifications,
  wishesOf,
} from '../../src/notifications/index.ts';
import { DAY, EMAIL, HOUR, SITE } from '../accounts/tools.ts';
import { newsroom, stopIn } from './tools.ts';

const SETTLEMENT = { about: { settlement: '12' } };
const MINUTE = 60_000;
/** The tests begin at ten in the morning in Sofia, and the quiet hours end at eight. */
const UNTIL_MORNING = 22 * HOUR;

const wish = (pace: 'at_once' | 'daily' | 'never', topic: 'items' | 'suggestions' = 'items') => ({
  wishes: [{ topic, channel: 'email' as const, pace }],
});

describe('the letters about what has happened', () => {
  it('bring everything of a day in the morning, and only say how much there is', async () => {
    const { happen, deliver, clock, tools, ana } = await newsroom();
    await happen('item_published');
    clock.advance(3 * HOUR);
    await happen('correction_accepted', SETTLEMENT);
    await happen('item_published');
    clock.advance(UNTIL_MORNING - 3 * HOUR - 1);
    expect(await deliver()).toEqual([]);
    clock.advance(1);
    const [letter, ...others] = await deliver();
    expect(others).toEqual([]);
    expect(letter?.to).toBe(EMAIL);
    expect(letter?.subject).toBe('Новини за твоите записи и предложения');
    expect(letter?.text).toContain('Публикувани записи: 2\nПриети поправки за селища: 1\n');
    expect(letter?.text).toContain(`${SITE}/moyat-profil/izvestiya\n`);
    const token = stopToken(tools.linkSecret, ana.id);
    expect(stopIn(letter?.text ?? '')).toBe(token);
    expect(letter?.unsubscribe).toBe(`${SITE}/api/v1/notifications/stop?token=${token}`);
    for (const secret of ['Донка', 'Трявна', 'Белица', 'Ана'])
      expect(JSON.stringify(letter)).not.toContain(secret);
  });

  it('speak the language of the member', async () => {
    const { happen, deliver, clock, database, ana } = await newsroom();
    await database.admin.query(`UPDATE member SET language = 'en' WHERE id = $1`, [ana.id]);
    await happen('item_sent_back');
    clock.advance(UNTIL_MORNING);
    const [letter] = await deliver();
    expect(letter?.text).toContain('Items that wait for something from you: 1');
    expect(letter?.text).toContain(`${SITE}/en/my-profile/notifications`);
  });

  it('go only once, whoever delivers them', async () => {
    const { happen, rounds, clock, tools, house } = await newsroom();
    await happen('item_published');
    clock.advance(UNTIL_MORNING);
    // Two workers in the same moment, and a worker that dies before it can say that it has done its work.
    await Promise.all([gatherNotifications(tools), gatherNotifications(tools)]);
    await gatherNotifications(tools);
    const [round, ...others] = await rounds();
    expect(others).toEqual([]);
    const before = house.post.letters.length;
    await tellOfNotifications(round?.id ?? '', tools);
    await tellOfNotifications(round?.id ?? '', tools);
    expect(house.post.letters).toHaveLength(before + 1);
    clock.advance(DAY);
    await gatherNotifications(tools);
    expect(await rounds()).toHaveLength(1);
  });

  it('come within ten minutes for those who want that, but not at night', async () => {
    const { happen, deliver, clock, database, ana } = await newsroom();
    await setWishes(ana, wish('at_once'), database);
    await happen('item_published');
    clock.advance(10 * MINUTE - 1);
    expect(await deliver()).toEqual([]);
    clock.advance(1);
    expect(await deliver()).toHaveLength(1);
    // Half past eleven in the evening.
    clock.advance(13 * HOUR + 20 * MINUTE);
    await happen('item_published');
    clock.advance(30 * MINUTE);
    expect(await deliver()).toEqual([]);
    clock.advance(8 * HOUR);
    expect(await deliver()).toHaveLength(1);
  });

  it('wait for the morning if the worker is late', async () => {
    const { happen, deliver, clock } = await newsroom();
    await happen('item_published');
    // The worker was away all day. Now it is ten in the evening of the next day.
    clock.advance(36 * HOUR);
    expect(await deliver()).toEqual([]);
    clock.advance(10 * HOUR - 1);
    expect(await deliver()).toEqual([]);
    clock.advance(1);
    expect(await deliver()).toHaveLength(1);
  });

  it('keep to the quiet hours of now, not to those of the day on which it happened', async () => {
    const { happen, deliver, clock, database, ana } = await newsroom();
    await happen('item_published');
    const quietHours = { timeZone: 'Europe/Sofia', from: 22, until: 11 };
    await setWishes(ana, { wishes: [], quietHours }, database);
    clock.advance(UNTIL_MORNING);
    expect(await deliver()).toEqual([]);
    clock.advance(3 * HOUR);
    expect(await deliver()).toHaveLength(1);
  });

  it('do not tell of what somebody has seen on the site', async () => {
    const { happen, deliver, clock, database, tools, ana } = await newsroom();
    await happen('item_published');
    const { notifications } = await listNotifications(ana, undefined, database);
    await haveSeen(ana, notifications[0]?.id ?? '', tools);
    clock.advance(UNTIL_MORNING);
    expect(await deliver()).toEqual([]);
    clock.advance(HOUR);
    await happen('text_corrected');
    clock.advance(DAY);
    const [letter] = await deliver();
    expect(letter?.text).toContain('Записи с поправен текст: 1');
    expect(letter?.text).not.toContain('Публикувани');
  });

  it('do not come if somebody does not want them any more', async () => {
    const { happen, deliver, clock, database, ana } = await newsroom();
    await happen('item_published');
    await happen('correction_declined', SETTLEMENT);
    await setWishes(ana, wish('never'), database);
    await happen('item_published');
    clock.advance(UNTIL_MORNING);
    const [letter, ...others] = await deliver();
    expect(others).toEqual([]);
    expect(letter?.text).not.toContain('Публикувани');
    expect(letter?.text).toContain('Поправки за селища, които не приехме: 1');
    await setWishes(ana, wish('never', 'suggestions'), database);
    await happen('correction_declined', SETTLEMENT);
    clock.advance(DAY);
    expect(await deliver()).toEqual([]);
    // They still stand on the page of the member.
    expect((await listNotifications(ana, undefined, database)).notifications).toHaveLength(4);
  });

  it('do not go to those who leave, or who have no address', async () => {
    const { happen, deliver, clock, tools, signedIn, database, shelf } = await newsroom();
    await happen('item_published');
    await database.admin.query(`UPDATE member SET email = NULL WHERE id = $1`, [shelf.boyan.id]);
    await happen('item_published', { memberId: shelf.boyan.id });
    await leave(signedIn, { itemsStay: false }, tools);
    await happen('item_published');
    clock.advance(UNTIL_MORNING);
    expect(await deliver()).toEqual([]);
    const waiting = await database.admin.query('SELECT member_id FROM notification_delivery');
    expect(waiting.rows).toHaveLength(1);
  });
});

describe('the end of the letters', () => {
  it('needs only the link from any of them, however often', async () => {
    const { happen, deliver, clock, tools, database, ana, house } = await newsroom();
    await happen('item_published');
    clock.advance(UNTIL_MORNING);
    const [letter] = await deliver();
    const token = stopIn(letter?.text ?? '');
    await happen('item_published');
    await stopLetters(token, tools);
    await stopLetters(token, tools);
    await happen('item_published');
    clock.advance(DAY);
    expect(await deliver()).toEqual([]);
    const { wishes } = await wishesOf(ana, database);
    expect(wishes.filter(({ channel }) => channel === 'email').map(({ pace }) => pace)).toEqual([
      'never',
      'never',
    ]);
    // Messages on a telephone are another matter, and so is the safety of the account.
    expect(wishes.find(({ channel }) => channel === 'push')?.pace).toBe('at_once');
    await house.change(await house.enter(), { phone: '+359881234567' });
    expect((await house.notices()).letters).toHaveLength(1);
  });

  it('needs a link that we have made', async () => {
    const { tools, ana, shelf, database } = await newsroom();
    const own = stopToken(tools.linkSecret, ana.id);
    const others = stopToken(tools.linkSecret, shelf.boyan.id);
    const mixed = Buffer.concat([
      Buffer.from(own, 'base64url').subarray(0, 16),
      Buffer.from(others, 'base64url').subarray(16),
    ]).toString('base64url');
    for (const token of [mixed, stopToken('another secret', ana.id), own.slice(0, -1)])
      await expect(stopLetters(token, tools)).rejects.toMatchObject({ code: 'not_found' });
    const { wishes } = await wishesOf(ana, database);
    expect(wishes.some(({ pace }) => pace === 'never')).toBe(false);
  });

  it('is no mistake if the member has left', async () => {
    const { tools } = await newsroom();
    const gone = '0193a0e0-0000-7000-8000-000000000001';
    await expect(stopLetters(stopToken(tools.linkSecret, gone), tools)).resolves.toBeUndefined();
  });
});
