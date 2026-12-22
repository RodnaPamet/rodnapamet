import path from 'node:path';
import { globSync } from 'node:fs';
import { API, createClient, defineContract, getHealth, getReadiness } from '@rodnapamet/contracts';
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
  vi.stubEnv('RATE_LIMIT_SECRET', 'secret of the test');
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
    const ask = await connect('api/v1/health/route.ts');
    expect(await ask(getHealth)).toEqual({ status: 'ok' });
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
    vi.stubEnv('APP_DATABASE_URL', 'postgres://nobody@127.0.0.1:1/nothing');
    vi.stubEnv('SYSTEM_DATABASE_URL', 'postgres://nobody@127.0.0.1:1/nothing');
    const ask = await connect('api/v1/ready/route.ts');
    await expect(ask(getReadiness)).rejects.toMatchObject({ code: 'unavailable', status: 503 });
  });

  it('breaks without settings instead of pretending', async () => {
    vi.stubEnv('APP_DATABASE_URL', '');
    const ask = await connect('api/v1/ready/route.ts');
    await expect(ask(getReadiness)).rejects.toMatchObject({ code: 'internal' });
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
