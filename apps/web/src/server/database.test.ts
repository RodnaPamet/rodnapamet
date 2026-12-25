import { SERVER_SETTINGS } from '@rodnapamet/core/testing';
import { beforeEach, expect, it, vi } from 'vitest';

beforeEach(() => {
  vi.resetModules();
  for (const [name, value] of Object.entries(SERVER_SETTINGS)) vi.stubEnv(name, value);
});

it('opens one database for all copies of this file', async () => {
  const pages = await import('./database.ts');
  const opened = pages.openedDatabase();
  expect(pages.openedDatabase()).toBe(opened);

  vi.resetModules();
  const proxy = await import('./database.ts');
  expect(proxy).not.toBe(pages);
  expect(proxy.openedDatabase()).toBe(opened);
});

it('opens another one at another address', async () => {
  const { openedDatabase } = await import('./database.ts');
  const opened = openedDatabase();

  vi.resetModules();
  vi.stubEnv('APP_DATABASE_URL', SERVER_SETTINGS.APP_DATABASE_URL.replace('invalid', 'test'));
  const tests = await import('./database.ts');
  expect(tests.openedDatabase()).not.toBe(opened);
});
