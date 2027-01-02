import { describe, expect, it } from 'vitest';
import {
  haveSeen,
  listNotifications,
  rememberPhone,
  setWishes,
  wishesOf,
} from '../../src/notifications/index.ts';
import { HOUR, NUMBER, PHONE } from '../accounts/tools.ts';
import { newsroom } from './tools.ts';

describe('what a member wants to hear of', () => {
  it('is what is usual until they say something else', async () => {
    const { ana, shelf, database } = await newsroom();
    expect(await wishesOf(ana, database)).toEqual({
      wishes: [
        { topic: 'items', channel: 'email', pace: 'daily' },
        { topic: 'items', channel: 'push', pace: 'at_once' },
        { topic: 'suggestions', channel: 'email', pace: 'daily' },
        { topic: 'suggestions', channel: 'push', pace: 'at_once' },
      ],
      quietHours: { timeZone: 'Europe/Sofia', from: 21, until: 8 },
      hasEmail: true,
      phones: 0,
    });
    const { id } = shelf.boyan;
    await database.admin.query('UPDATE member SET email = NULL WHERE id = $1', [id]);
    expect((await wishesOf(shelf.boyan, database)).hasEmail).toBe(false);
  });

  it('changes only where they say so, and only for them', async () => {
    const { ana, shelf, database } = await newsroom();
    const before = await wishesOf(ana, database);
    const never = { topic: 'items', channel: 'email', pace: 'never' } as const;
    await setWishes(ana, { wishes: [never] }, database);
    const after = await wishesOf(ana, database);
    expect(after).toEqual({ ...before, wishes: [never, ...before.wishes.slice(1)] });
    const quietHours = { timeZone: 'America/Toronto', from: 23, until: 7 };
    const often = { ...never, pace: 'at_once' } as const;
    await setWishes(ana, { wishes: [often], quietHours }, database);
    await setWishes(ana, { wishes: [], quietHours: { ...quietHours, until: 6 } }, database);
    const last = await wishesOf(ana, database);
    expect(last.wishes[0]).toEqual(often);
    expect(last.quietHours).toEqual({ ...quietHours, until: 6 });
    expect((await wishesOf(shelf.boyan, database)).quietHours).toEqual(before.quietHours);
  });
});

describe('what has happened', () => {
  it('stands on the page of the member, the newest first', async () => {
    const { ana, item, happen, clock, database, shelf } = await newsroom();
    const at = clock.now().toISOString();
    await happen('item_published');
    clock.advance(HOUR);
    await happen('correction_accepted', { about: { settlement: '12' } });
    await happen('place_added', { memberId: shelf.boyan.id, about: { settlement: '11' } });
    const { notifications, next } = await listNotifications(ana, undefined, database);
    expect(next).toBeNull();
    expect(notifications).toEqual([
      expect.objectContaining({
        ...{ kind: 'correction_accepted', topic: 'suggestions', isNew: true, item: null },
        settlement: { id: '12', name: 'Белица' },
      }),
      {
        ...{ id: notifications[1]?.id, kind: 'item_published', topic: 'items', at, isNew: true },
        item: {
          ...{ id: item, title: 'Сватбата на Донка', kind: 'photo' },
          ...{ isPublished: true, isOwn: true },
        },
        settlement: null,
      },
    ]);
  });

  it('names the item of somebody else only while everybody can see it', async () => {
    const { item, happen, database, shelf } = await newsroom();
    await happen('text_correction_accepted', { memberId: shelf.boyan.id });
    const itemOf = async () =>
      (await listNotifications(shelf.boyan, undefined, database)).notifications[0]?.item;
    const about = { id: item, title: 'Сватбата на Донка', kind: 'photo' };
    const open = { ...about, isPublished: true, isOwn: false };
    expect(await itemOf()).toEqual(open);
    await shelf.move(item, 'team', 'hidden');
    expect(await itemOf()).toEqual({
      ...{ ...open, title: null, kind: null, isPublished: false },
    });
  });

  it('comes in pages', async () => {
    const { ana, happen, clock, database } = await newsroom();
    for (let count = 0; count < 31; count += 1) {
      clock.advance(1);
      await happen('item_published');
    }
    const first = await listNotifications(ana, undefined, database);
    expect(first.notifications).toHaveLength(30);
    const second = await listNotifications(ana, first.next ?? '', database);
    expect(second).toMatchObject({ next: null, notifications: [{ isNew: true }] });
    expect(first.notifications.map(({ id }) => id)).not.toContain(second.notifications[0]?.id);
  });

  it('is new until the member has seen it', async () => {
    const { ana, happen, clock, database, tools, shelf } = await newsroom();
    for (const kind of ['item_published', 'item_hidden', 'text_corrected'] as const) {
      await happen(kind);
      clock.advance(HOUR);
    }
    const news = async () =>
      (await listNotifications(ana, undefined, database)).notifications.map(({ isNew }) => isNew);
    const { notifications } = await listNotifications(ana, undefined, database);
    const middle = notifications[1]?.id ?? '';
    // Nobody else can do that for them.
    await haveSeen(shelf.boyan, middle, tools);
    expect(await news()).toEqual([true, true, true]);
    await haveSeen(ana, middle, tools);
    expect(await news()).toEqual([true, false, false]);
  });
});

describe('the telephone on which a member is signed in', () => {
  it('is remembered with the session, and goes with it', async () => {
    const { ana, house, signedIn, database, tools } = await newsroom();
    const phones = async () => (await wishesOf(ana, database)).phones;
    await rememberPhone(signedIn, { platform: 'ios', token: 'the-first-token' }, tools);
    await rememberPhone(signedIn, { platform: 'ios', token: 'the-second-token' }, tools);
    expect(await phones()).toBe(1);
    const other = await house.whoHas(await house.enter(PHONE));
    if (!other) throw new Error('Nobody has signed in.');
    await rememberPhone(other, { platform: 'android', token: 'another-telephone' }, tools);
    expect(await phones()).toBe(2);
    await database.admin.query('DELETE FROM session WHERE id = $1', [other.session]);
    expect(await phones()).toBe(1);
  });

  it('belongs to whoever signed in on it last', async () => {
    const { ana, house, signedIn, database, tools } = await newsroom();
    const phone = { platform: 'android', token: 'a-telephone-of-two' } as const;
    await rememberPhone(signedIn, phone, tools);
    const session = await house.enterByPhone(NUMBER);
    const boyan = await house.whoHas(session);
    if (!boyan) throw new Error('Nobody has signed in.');
    await rememberPhone(boyan, phone, tools);
    expect((await wishesOf(ana, database)).phones).toBe(0);
    expect((await wishesOf(boyan.member, database)).phones).toBe(1);
  });
});
