import { randomBytes, randomUUID } from 'node:crypto';
import path from 'node:path';
import { globSync } from 'node:fs';
import {
  API,
  createClient,
  defineContract,
  getHealth,
  getReadiness,
  sendContactMessage,
} from '@rodnapamet/contracts';
import { testDatabase } from '@rodnapamet/db/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import type { Route } from '../src/http/kernel.ts';

const APP = path.join(import.meta.dirname, '../app');
const ROUTES = globSync('**/route.ts', { cwd: APP }).toSorted();

/** Settings are read once, so every test starts with a server that has read none. */
beforeEach(() => {
  vi.resetModules();
  vi.spyOn(process.stdout, 'write').mockReturnValue(true);
  vi.stubEnv('RATE_LIMIT_SECRET', 'only for this test, and long enough for it');
});

const load = async (file: string) =>
  (await import(path.join(APP, file))) as Readonly<Record<string, Route>>;

/** A client of our API that reaches the routes without a network. */
async function connect(file: string) {
  const routes = await load(file);
  return createClient({
    baseUrl: 'https://example.test',
    fetch: (input, init) => {
      const request = new Request(input, init);
      const route = routes[request.method];
      return route ? route(request) : Promise.reject(new Error(`No ${request.method} here.`));
    },
  });
}

describe('every address of the API', () => {
  it('stands in the folder that its contract names, and in the documentation', async () => {
    const found = await Promise.all(
      ROUTES.map(async (file) => {
        const folder = `/${path.dirname(file).replaceAll(/\[(\w+)\]/gu, '{$1}')}`;
        return Object.entries(await load(file)).map(([method, { contract }]) => {
          expect([contract.method, contract.path]).toEqual([method, folder]);
          return contract;
        });
      }),
    );
    const names = (contracts: typeof API) =>
      contracts.map(({ method, path: address }) => `${method} ${address}`).toSorted();
    expect(names(found.flat())).toEqual(names(API));
  });
});

describe('health', () => {
  it('needs nothing, not even settings', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    const ask = await connect('api/v1/health/route.ts');
    expect(await ask(getHealth)).toEqual({ status: 'ok', version: 'development' });
  });
});

describe('a test site', () => {
  it('answers without its password only to the machines that watch over it', async () => {
    const password = randomBytes(9).toString('hex');
    vi.stubEnv('STAGING_PASSWORD', password);
    vi.stubEnv('VERSION', '2026-12-22.0120.8fc1f4c');
    const ask = await connect('api/v1/health/route.ts');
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
    expect(await statusOf({})).toBe(401);
    expect(await statusOf({ authorization })).toBe(200);
  });
});

describe('ready', () => {
  it('says yes when the database answers', async () => {
    const { urls } = await testDatabase();
    vi.stubEnv('APP_DATABASE_URL', urls.app);
    vi.stubEnv('SYSTEM_DATABASE_URL', urls.system);
    const ask = await connect('api/v1/ready/route.ts');
    expect(await ask(getReadiness)).toEqual({ status: 'ready' });
  });

  it('says no when it does not', async () => {
    vi.stubEnv('APP_DATABASE_URL', 'postgres://rodnapamet_app@127.0.0.1:1/nothing');
    vi.stubEnv('SYSTEM_DATABASE_URL', 'postgres://rodnapamet_system@127.0.0.1:1/nothing');
    const ask = await connect('api/v1/ready/route.ts');
    await expect(ask(getReadiness)).rejects.toMatchObject({ code: 'unavailable', status: 503 });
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
    const { urls, admin } = await testDatabase();
    vi.stubEnv('APP_DATABASE_URL', urls.app);
    vi.stubEnv('SYSTEM_DATABASE_URL', urls.system);
    const ask = await connect('api/v1/contact-messages/route.ts');
    for (let time = 0; time < 5; time += 1) {
      expect(await ask(sendContactMessage, { body })).toEqual({ id: body.id });
    }
    await expect(ask(sendContactMessage, { body })).rejects.toMatchObject({ status: 429 });

    const { rows } = await admin.query(
      'SELECT id, name, email, text, language FROM contact_message',
    );
    expect(rows).toEqual([body]);
  });
});

it('counts requests in the database that all servers share', async () => {
  const { urls } = await testDatabase();
  vi.stubEnv('APP_DATABASE_URL', urls.app);
  vi.stubEnv('SYSTEM_DATABASE_URL', urls.system);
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
