import * as api from '@rodnapamet/contracts';
import { gatherNotifications, tellOfNotifications } from '@rodnapamet/core/notifications';
import { plantAreas, plantNames } from '@rodnapamet/db/testing/planters';
import { expect, it } from 'vitest';
import { bring, connect } from './connect.ts';
import { moderator, people, theDatabase, worker } from './people.ts';

const DAY = 24 * 60 * 60 * 1000;
const params = { settlement: '12' };
const TOPICS = ['items', 'suggestions'] as const;

/** Boyan has asked to look after a village, and our team has said no. */
async function declined() {
  const database = theDatabase();
  await plantAreas(database);
  await plantNames(database);
  const { ana, boyan } = await people();
  await boyan.ask(api.fillInProfile, { body: { name: 'Боян Примеров', bornOn: '1990-05-24' } });
  const iva = await moderator(ana);
  const decline = async () => {
    await boyan.ask(api.applyForStewardship, {
      params,
      body: { why: 'Родът ми е оттам, ходя всяко лято и познавам хората.', shownAs: null },
    });
    const { applications } = await iva.ask(api.listStewardApplications, { query: {} });
    await iva.ask(api.decideStewardApplication, {
      params: { id: applications[0]?.id ?? '' },
      body: { decision: 'decline', reason: 'Там вече има двама пазители.' },
    });
  };
  await decline();

  /** The letters that Boyan gets in the next days about what has happened, at noon and not at night. */
  const letters = async () => {
    const { tools, post } = worker();
    const noon = new Date(Date.now() + 2 * DAY);
    noon.setUTCHours(12);
    const clock = { now: () => noon };
    await gatherNotifications({ ...tools, clock });
    const { rows } = await database.admin.query<{ id: string }>(
      'SELECT id FROM notification_round WHERE told_at IS NULL',
    );
    for (const { id } of rows) await tellOfNotifications(id, { ...tools, clock });
    return post.letters;
  };
  return { ana, boyan, decline, letters };
}

it('shows a member what has become of what they wanted, until they have seen it', async () => {
  const { ana, boyan } = await declined();
  const list = async () => boyan.ask(api.listNotifications, { query: {} });
  const { notifications, next } = await list();
  expect(notifications).toMatchObject([
    {
      ...{ kind: 'steward_declined', topic: 'suggestions', isNew: true, item: null },
      settlement: { id: '12', name: 'Белица' },
    },
  ]);
  expect(next).toBeNull();
  expect(await ana.ask(api.listNotifications, { query: {} })).toMatchObject({ notifications: [] });

  const last = notifications[0]?.id ?? '';
  await ana.ask(api.seeNotifications, { body: { last } }).catch(() => undefined);
  expect((await list()).notifications).toMatchObject([{ isNew: true }]);
  await boyan.ask(api.seeNotifications, { body: { last } });
  expect((await list()).notifications).toMatchObject([{ isNew: false }]);
});

it('tells nobody in a letter what they do not want to hear of', async () => {
  const { boyan, letters } = await declined();
  const usual = await boyan.ask(api.getNotificationWishes);
  expect(usual).toMatchObject({
    quietHours: { timeZone: 'Europe/Sofia', from: 21, until: 8 },
    ...{ hasEmail: true, phones: 0 },
  });
  const wishes = TOPICS.map((topic) => ({ topic, channel: 'email', pace: 'never' }) as const);
  const quietHours = { timeZone: 'America/Chicago', from: 20, until: 9 };
  await boyan.ask(api.setNotificationWishes, { body: { wishes, quietHours } });

  const changed = await boyan.ask(api.getNotificationWishes);
  expect(changed.quietHours).toEqual(quietHours);
  expect(changed.wishes).toEqual(expect.arrayContaining(wishes));
  expect(await letters()).toEqual([]);

  const nowhere = { wishes: [], quietHours: { ...quietHours, timeZone: 'Europe/Nowhere' } };
  await expect(boyan.ask(api.setNotificationWishes, { body: nowhere })).rejects.toMatchObject({
    code: 'bad_request',
  });
});

it('ends the letters for a mail program, which has no more than the address', async () => {
  const { boyan, decline, letters } = await declined();
  const [letter] = await letters();
  const address = letter?.unsubscribe ?? '';
  expect(address).toMatch(/^https:\/\/example\.test\/api\/v1\/notifications\/stop\?token=/u);

  // As RFC 8058 has it: a form in the body, no cookies, and it may not be sent on to another address.
  const click = () =>
    bring(
      new Request(address, {
        method: 'POST',
        headers: { 'content-type': 'application/x-www-form-urlencoded' },
        body: 'List-Unsubscribe=One-Click',
        redirect: 'error',
      }),
    );
  expect((await click()).status).toBe(200);
  expect((await click()).status).toBe(200);

  const { wishes } = await boyan.ask(api.getNotificationWishes);
  expect(wishes.filter(({ channel }) => channel === 'email').map(({ pace }) => pace)).toEqual([
    'never',
    'never',
  ]);
  await decline();
  expect(await letters()).toEqual([]);
});

it('ends nothing with a link that we have not made, or by only opening one', async () => {
  const { boyan, letters } = await declined();
  const [letter] = await letters();
  const token = 'A'.repeat(
    new URL(letter?.unsubscribe ?? '').searchParams.get('token')?.length ?? 0,
  );
  await expect(connect().ask(api.stopNotifications, { query: { token } })).rejects.toMatchObject({
    code: 'not_found',
  });
  // Programs that look for viruses open every link in a letter.
  const { path } = api.stopNotifications;
  const ways = api.API.filter((contract) => contract.path === path);
  expect(ways.map(({ method }) => method)).toEqual(['POST']);
  const { wishes } = await boyan.ask(api.getNotificationWishes);
  expect(wishes.map(({ pace }) => pace)).not.toContain('never');
});

it('remembers the telephone of a session until that ends', async () => {
  const { boyan } = await people();
  const phones = async () => (await boyan.ask(api.getNotificationWishes)).phones;
  const token = 'a-made-up-token-of-a-telephone';
  await boyan.ask(api.registerPhone, { body: { platform: 'ios', token } });
  await boyan.ask(api.registerPhone, { body: { platform: 'ios', token } });
  expect(await phones()).toBe(1);
  await expect(
    connect().ask(api.registerPhone, { body: { platform: 'ios', token } }),
  ).rejects.toMatchObject({ code: 'unauthenticated' });
});
