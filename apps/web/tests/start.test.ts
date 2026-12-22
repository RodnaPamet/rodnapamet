import { SERVER_SETTINGS } from '@rodnapamet/core/testing';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

const onServer = { ...SERVER_SETTINGS, NEXT_RUNTIME: 'nodejs' };
const { error, warn } = console;

beforeEach(() => {
  vi.resetModules();
});
afterEach(() => {
  Object.assign(console, { error, warn });
});

/** What Next.js does when a server starts. Answers what the server says before it ends, if it ends. */
async function start(environment: Record<string, string>): Promise<string | undefined> {
  for (const [name, value] of Object.entries(environment)) vi.stubEnv(name, value);
  const said = vi.spyOn(process.stderr, 'write').mockReturnValue(true);
  const exit = vi.spyOn(process, 'exit').mockImplementation(() => {
    throw new Error('The program ended.');
  });
  const { register } = await import('../instrumentation.ts');
  await register().catch(() => undefined);
  return exit.mock.calls[0]?.[0] === 1 ? String(said.mock.calls[0]?.[0]) : undefined;
}

it('starts on a server that has its settings', async () => {
  expect(await start(onServer)).toBeUndefined();
});

it.each([
  'APP_DATABASE_URL',
  'SYSTEM_DATABASE_URL',
  'RATE_LIMIT_SECRET',
  'LINK_SECRET',
  'SECOND_STEP_KEYS',
  'SITE_URL',
])('does not start on a server without %s', async (name) => {
  expect(await start({ ...onServer, [name]: '' })).toContain(`  ${name} is missing.\n`);
});

it('reads nothing where Next.js runs without Node', async () => {
  expect(await start({ NODE_ENV: 'production', NEXT_RUNTIME: 'edge' })).toBeUndefined();
});
