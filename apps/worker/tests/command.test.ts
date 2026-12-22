import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import path from 'node:path';
import { text } from 'node:stream/consumers';
import { emit } from '@rodnapamet/db';
import { newMember, testDatabase, type TestDatabase } from '@rodnapamet/db/testing';
import { describe, expect, it, vi } from 'vitest';
import type { LogRecord } from '@rodnapamet/core/log';
import { SERVER_SETTINGS } from '@rodnapamet/core/testing';
import { run } from '../src/command.ts';
import { testTools } from './tools.ts';

async function command(database: TestDatabase, ...args: string[]) {
  const lines: string[] = [];
  const print = (line: string) => lines.push(line);
  const code = await run(args, {
    database,
    tools: testTools(),
    log: vi.fn(),
    print,
    stop: AbortSignal.abort(),
  });
  return { code, text: lines.join('\n') };
}

/** Leaves one event that a consumer has given up. */
async function giveUp(db: TestDatabase, at: readonly string[] = ['at search.ts:1:1']) {
  const about = randomUUID();
  await db.withViewer(newMember(), (tx) => emit(tx, { name: 'village.renamed', about }));
  await db.deliveries.spread([{ consumer: 'search', event: 'village.renamed' }]);
  const delivery = await db.deliveries.take(['search'], 60);
  if (!delivery) throw new Error('There was nothing to take.');
  await db.deliveries.giveUp(delivery, { name: 'RangeError', at });
  return { about, position: delivery.position };
}

describe('failures', () => {
  it('are listed with where they happened, and can be tried again', async () => {
    const db = await testDatabase();
    expect((await command(db, 'failures')).text).toBe('Nothing was given up.');
    const { about, position } = await giveUp(db);
    const { code, text } = await command(db, 'failures');
    expect(code).toBe(0);
    expect(text).toContain(`search ${position}  village.renamed ${about}, 1 attempts`);
    expect(text).toContain('RangeError at search.ts:1:1');
    expect((await command(db, 'replay', 'search', `${position}`)).code).toBe(0);
    expect((await command(db, 'replay', 'search', `${position}`)).code).toBe(1);
  });

  it('are listed also when nobody knows where they happened', async () => {
    const db = await testDatabase();
    await giveUp(db, []);
    expect((await command(db, 'failures')).text).toMatch(/RangeError $/u);
  });
});

it('makes a member an admin who has an app for the second step', async () => {
  const db = await testDatabase();
  const { id } = newMember();
  const wanted = `${id}@example.org`;
  const make = async () => command(db, 'admin', wanted);
  expect(await make()).toMatchObject({
    code: 1,
    text: expect.stringContaining('No member') as string,
  });
  await db.admin.query(
    `INSERT INTO member (id, created_at, email, language) VALUES ($1, now(), $2, 'bg')`,
    [id, wanted],
  );
  expect(await make()).toMatchObject({
    code: 1,
    text: expect.stringContaining('an app') as string,
  });
  await db.admin.query(
    `INSERT INTO authenticator (member_id, secret, created_at, confirmed_at, last_step)
     VALUES ($1, sha256('key') || sha256('key'), now(), now(), 1)`,
    [id],
  );
  expect((await make()).code).toBe(0);
  const { rows } = await db.admin.query('SELECT member_id, role FROM role_grant');
  expect(rows).toEqual([{ member_id: id, role: 'admin' }]);
});

it.each([['replay'], ['replay', 'search', 'first'], ['admin'], ['help']])(
  'explains itself after "%s"',
  async (...args) => {
    const { code, text } = await command(await testDatabase(), ...args);
    expect(code).toBe(2);
    expect(text).toContain('replay <consumer> <position>');
  },
);

it('deletes again who had left us, after a backup', async () => {
  const db = await testDatabase();
  const { code, text } = await command(db, 'forget-again');
  expect(code).toBe(0);
  expect(text).toBe('Ended 0 consents and deleted 0 members again.');
});

it('works until it is told to stop, and logs what breaks', async () => {
  const db = await testDatabase();
  expect(await command(db)).toEqual({ code: 0, text: '' });

  const stop = new AbortController();
  const tidy = vi.fn().mockRejectedValue(new Error('away'));
  const log = vi.fn<(record: LogRecord) => void>();
  const database = { ...db, deliveries: { ...db.deliveries, tidy } };
  const surroundings = { database, tools: testTools(), log, print: vi.fn(), stop: stop.signal };
  const ended = run(['work'], surroundings);
  await vi.waitFor(() => {
    expect(log).toHaveBeenCalledExactlyOnceWith({
      task: 'tidy',
      broken: expect.objectContaining({ name: 'Error' }) as unknown,
    });
  });
  stop.abort();
  expect(await ended).toBe(0);
});

describe('the program', { timeout: 20_000 }, () => {
  /** Nothing that this computer has set reaches the program. */
  const start = (env: Record<string, string>, ...args: string[]) => {
    const program = spawn(
      process.execPath,
      [path.join(import.meta.dirname, '../src/main.ts'), ...args],
      { env: { PATH: process.env['PATH'], ...env }, stdio: ['ignore', 'pipe', 'pipe'] },
    );
    const ended = Promise.all([text(program.stdout), text(program.stderr), once(program, 'exit')]);
    return { program, ended };
  };
  const onlyForTheSite = ['RATE_LIMIT_SECRET', 'SECOND_STEP_KEYS'];
  const onServer = Object.fromEntries(
    Object.entries(SERVER_SETTINGS).filter(([name]) => !onlyForTheSite.includes(name)),
  );

  it('ends by itself when the server asks', async () => {
    const db = await testDatabase();
    const { program, ended } = start({
      NODE_ENV: 'test',
      APP_DATABASE_URL: db.urls.app,
      SYSTEM_DATABASE_URL: db.urls.system,
    });
    await vi.waitFor(async () => {
      const { rowCount } = await db.admin.query(
        `SELECT FROM pg_stat_activity WHERE usename = 'rodnapamet_system' AND datname = current_database()`,
      );
      expect(rowCount).toBeGreaterThan(0);
    }, 15_000);
    program.kill('SIGTERM');
    expect(await ended).toEqual(['', '', [0, null]]);
  });

  const mayBeMissing = ['NODE_ENV', 'STAGING_SMS_MAILBOX', 'GOOGLE_SIGN_IN', 'APPLE_SIGN_IN'];

  it.each(Object.keys(onServer).filter((name) => !mayBeMissing.includes(name)))(
    'does not start on a server without %s',
    async (name) => {
      const [output, problems, exit] = await start({ ...onServer, [name]: '' }).ended;

      expect(exit).toEqual([1, null]);
      expect(output).toBe('');
      expect(problems.match(/^ {2}.+$/gmu)).toEqual([`  ${name} is missing.`]);
    },
  );

  it('ends after a mistake that nobody caught, and does not print its text', async () => {
    const [output, problems, exit] = await start(onServer, 'failures').ended;

    expect(exit).toEqual([1, null]);
    expect(JSON.parse(output)).toEqual({
      time: expect.any(String) as string,
      broken: expect.objectContaining({ name: expect.any(String) as string }) as unknown,
    });
    expect(output + problems).not.toContain('db.invalid');
  });
});
