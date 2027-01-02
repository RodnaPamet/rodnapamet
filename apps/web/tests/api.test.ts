import { randomBytes, randomUUID } from 'node:crypto';
import {
  API,
  defineContract,
  getHealth,
  getReadiness,
  sendContactMessage,
} from '@rodnapamet/contracts';
import { testDatabase } from '@rodnapamet/db/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { connect, load, ROUTES, useDatabase } from './connect.ts';

/** Settings are read once, so every test starts with a server that has read none. */
beforeEach(() => {
  vi.resetModules();
  vi.spyOn(process.stdout, 'write').mockReturnValue(true);
  vi.stubEnv('RATE_LIMIT_SECRET', 'only for this test, and long enough for it');
  vi.stubEnv('LINK_SECRET', 'also only for this test, and long enough for it');
  vi.stubEnv('SECOND_STEP_KEYS', 'only-for-this-test-and-long-enough-for-it');
});

describe('every address of the API', () => {
  it('stands in the folder that its contract names, and in the documentation', async () => {
    const found = await Promise.all(
      ROUTES.map(async ({ file, address }) =>
        Object.entries(await load(file)).map(([method, { contract }]) => {
          expect([contract.method, contract.path]).toEqual([method, address]);
          return contract;
        }),
      ),
    );
    const names = (contracts: typeof API) =>
      contracts.map(({ method, path: address }) => `${method} ${address}`).toSorted();
    expect(names(found.flat())).toEqual(names(API));
  });
});

describe('health', () => {
  it('needs nothing, not even settings', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    const { ask } = connect();
    expect(await ask(getHealth)).toEqual({ status: 'ok', version: 'development' });
  });
});

describe.each([
  ['a test site', 'STAGING_PASSWORD', 401],
  ['a closed site', 'CLOSED_PASSWORD', 503],
])('%s', (_, setting, status) => {
  it('answers without its password only to the machines that watch over it', async () => {
    const password = randomBytes(9).toString('hex');
    vi.stubEnv(setting, password);
    vi.stubEnv('VERSION', '2026-12-22.0120.8fc1f4c');
    const { ask } = connect();
    expect(await ask(getHealth)).toMatchObject({ version: '2026-12-22.0120.8fc1f4c' });
    const { defineRoute } = await import('../src/server/route.ts');
    const { EVERYONE } = await import('../src/http/access.ts');
    const route = defineRoute({
      contract: getHealth,
      access: EVERYONE,
      rateLimit: { unlimited: 'Only for this test.' },
      handler: () => ({ status: 'ok' as const, version: '' }),
    });
    const authorization = `Basic ${btoa(`:${password}`)}`;
    const statusOf = async (headers: Record<string, string>) =>
      (await route(new Request('https://example.test', { headers }))).status;
    expect(await statusOf({})).toBe(status);
    expect(await statusOf({ authorization })).toBe(200);
  });
});

describe('ready', () => {
  it('says yes when the database answers', async () => {
    useDatabase(await testDatabase());
    const { ask } = connect();
    expect(await ask(getReadiness)).toEqual({ status: 'ready' });
  });

  describe('when it does not', () => {
    beforeEach(() => {
      vi.stubEnv('APP_DATABASE_URL', 'postgres://rodnapamet_app@127.0.0.1:1/nothing');
      vi.stubEnv('SYSTEM_DATABASE_URL', 'postgres://rodnapamet_system@127.0.0.1:1/nothing');
    });

    it('says no', async () => {
      const { ask } = connect();
      await expect(ask(getReadiness)).rejects.toMatchObject({ code: 'unavailable', status: 503 });
    });

    it('says yes while the site is closed, as it has to start to say that it is', async () => {
      vi.stubEnv('CLOSED_PASSWORD', randomBytes(9).toString('hex'));
      const { ask } = connect();
      expect(await ask(getReadiness)).toEqual({ status: 'ready' });
    });
  });
});

describe('a message to us', () => {
  const body = {
    id: randomUUID(),
    name: 'Ана',
    email: 'ana@example.org',
    text: 'Здравейте!',
    language: 'bg',
  } as const;

  it('is kept until the worker hands it over, once for each id and five times an hour', async () => {
    const database = await testDatabase();
    useDatabase(database);
    const { ask } = connect();
    for (let time = 0; time < 5; time += 1) {
      expect(await ask(sendContactMessage, { body })).toEqual({ id: body.id });
    }
    await expect(ask(sendContactMessage, { body })).rejects.toMatchObject({ status: 429 });

    const { rows } = await database.admin.query(
      'SELECT id, name, email, text, language FROM contact_message',
    );
    expect(rows).toEqual([body]);
  });
});

it('counts requests in the database that all servers share', async () => {
  useDatabase(await testDatabase());
  const contract = defineContract({
    method: 'GET',
    path: '/api/v1/test',
    summary: 'Only for this test',
    response: z.object({}),
  });
  const statuses: number[] = [];
  for (let server = 0; server < 3; server += 1) {
    vi.resetModules();
    const { defineRoute } = await import('../src/server/route.ts');
    const { EVERYONE } = await import('../src/http/access.ts');
    const route = defineRoute({
      contract,
      access: EVERYONE,
      rateLimit: { requests: 2, seconds: 60 },
      handler: () => ({}),
    });
    statuses.push((await route(new Request('https://example.test/api/v1/test'))).status);
  }
  expect(statuses).toEqual([200, 200, 429]);
});
