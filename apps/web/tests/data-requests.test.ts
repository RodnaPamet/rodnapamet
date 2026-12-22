import { randomUUID } from 'node:crypto';
import * as api from '@rodnapamet/contracts';
import { askToConfirm } from '@rodnapamet/core/data-requests/letters';
import { memoryPost } from '@rodnapamet/core/testing';
import { testDatabase, type TestDatabase } from '@rodnapamet/db/testing';
import { requestNumber } from '@rodnapamet/domain';
import { beforeEach, expect, it, vi } from 'vitest';
import { connect, useDatabase } from './connect.ts';

const LINK_SECRET = 'only for this test, and long enough for it';

let database: TestDatabase;

beforeEach(async () => {
  vi.resetModules();
  vi.spyOn(process.stdout, 'write').mockReturnValue(true);
  vi.stubEnv('RATE_LIMIT_SECRET', 'also only for this test, and long enough');
  vi.stubEnv('LINK_SECRET', LINK_SECRET);
  database = await testDatabase();
  useDatabase(database);
});

const request = () =>
  ({
    id: randomUUID(),
    name: 'Вера Примерова',
    email: 'vera@example.org',
    language: 'bg',
    subject: 'deceased',
    personName: 'Стоян Примеров',
    wish: 'copy',
    details: 'Той ми беше дядо.',
  }) as const;

/** What the letter to whoever asked has in its link. */
async function tokenFor(id: string) {
  const post = memoryPost();
  await askToConfirm(id, {
    database,
    post,
    clock: { now: () => new Date() },
    linkSecret: LINK_SECRET,
    siteUrl: 'https://example.test',
    teamMailbox: 'team@example.org',
  });
  return /#(?<token>[\w-]{64})/u.exec(post.letters[0]?.text ?? '')?.groups?.['token'] ?? '';
}

it('a request goes to the team after the link in the letter, and gets a number and a day', async () => {
  const { ask } = connect();
  const body = request();
  expect(await ask(api.sendDataRequest, { body })).toEqual({ id: body.id });
  const token = await tokenFor(body.id);
  const confirm = () => ask(api.confirmDataRequest, { body: { token } });

  const confirmed = await confirm();
  expect(confirmed.number).toBe(requestNumber(body.id));
  const days = (Date.parse(confirmed.answerBy) - Date.now()) / 86_400_000;
  expect(days).toBeGreaterThan(26);
  expect(days).toBeLessThan(32);
  // Whoever presses twice hears the same.
  expect(await confirm()).toEqual(confirmed);
});

it('a link that we did not make opens nothing', async () => {
  const { ask } = connect();
  const body = { token: 'a'.repeat(64) };
  await expect(ask(api.confirmDataRequest, { body })).rejects.toMatchObject({ status: 404 });
});

it('nobody floods an address with our letters', { timeout: 20_000 }, async () => {
  const ask = (place: number) =>
    connect({ 'x-forwarded-for': `192.0.2.${place}` }).ask(api.sendDataRequest, {
      body: request(),
    });
  // From the third on the device does a small task for it.
  for (let place = 1; place <= 5; place += 1) await ask(place);
  await expect(ask(6)).rejects.toMatchObject({ code: 'rate_limited', status: 429 });
});
