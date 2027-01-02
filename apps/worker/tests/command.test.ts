import { spawn } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { text } from 'node:stream/consumers';
import { oldAccountId } from '@rodnapamet/core/old-accounts';
import { emit } from '@rodnapamet/db';
import { newMember, testDatabase, type TestDatabase } from '@rodnapamet/db/testing';
import { describe, expect, it, onTestFinished, vi } from 'vitest';
import type { LogRecord } from '@rodnapamet/core/log';
import {
  memoryQuarantine,
  oldHash,
  oldSiteExport,
  oldVideosExport,
  SERVER_SETTINGS,
  testScanner,
} from '@rodnapamet/core/testing';
import { run } from '../src/command.ts';
import type { Tools } from '../src/consumer.ts';
import { oldAccounts } from '../src/old-accounts.ts';
import { testTools } from './tools.ts';

async function command(database: TestDatabase, ...args: string[]) {
  return commandWith(testTools(), database, ...args);
}

async function commandWith(tools: Tools, database: TestDatabase, ...args: string[]) {
  const lines: string[] = [];
  const print = (line: string) => lines.push(line);
  const code = await run(args, {
    database,
    tools,
    log: vi.fn(),
    print,
    // A worker ends at once. The scanner and the storage are asked before that.
    stop: ['scanner', 'storage'].includes(args[0] ?? '')
      ? new AbortController().signal
      : AbortSignal.abort(),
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

it('signs out one member, or everybody', async () => {
  const db = await testDatabase();
  const members = [newMember(), newMember()];
  for (const [at, { id }] of members.entries()) {
    await db.admin.query(
      `INSERT INTO member (id, created_at, email, phone, phone_proved_at, language)
       VALUES ($1, now(), $2, $3, now(), 'bg')`,
      [id, `${id}@example.org`, `+35988812345${at}`],
    );
    for (const device of ['Firefox', 'Safari']) {
      await db.admin.query(
        `INSERT INTO session (id, member_id, token_hash, kind, device, created_at, last_used_at,
                              idle_seconds, expires_at, ends_at, both_steps)
         VALUES (gen_random_uuid(), $1, sha256($2), 'web', $3, now(), now(), 60,
                 now() + interval '1 minute', now() + interval '1 day', false)`,
        [id, Buffer.from(`${id} ${device}`), device],
      );
    }
  }
  const whose = async () =>
    (await db.admin.query('SELECT member_id FROM session')).rows as unknown[];
  expect(await command(db, 'sign-out', 'nobody@example.org')).toEqual({
    code: 1,
    text: 'No member has this address or number.',
  });
  expect(await whose()).toHaveLength(4);
  expect(await command(db, 'sign-out', '0888 123 450')).toEqual({
    code: 0,
    text: 'Ended 2 sessions.',
  });
  expect(await whose()).toEqual([{ member_id: members[1]?.id }, { member_id: members[1]?.id }]);
  expect((await command(db, 'sign-out', 'everybody')).text).toBe('Ended 2 sessions.');
  expect(await whose()).toEqual([]);
});

it.each([
  ['replay'],
  ['replay', 'search', 'first'],
  ['admin'],
  ['sign-out'],
  ['sign-out', '0888', '123456'],
  ['old-accounts'],
  ['old-accounts', 'x', '-w'],
  ['old-recordings'],
  ['old-recordings', 'x', 'y', '--write'],
  ['help'],
])('explains itself after "%s"', async (...args) => {
  const { code, text } = await command(await testDatabase(), ...args);
  expect(code).toBe(2);
  expect(text).toContain('replay <consumer> <position>');
});

it('deletes again who had left us, after a backup', async () => {
  const db = await testDatabase();
  const { code, text } = await command(db, 'forget-again');
  expect(code).toBe(0);
  expect(text).toBe('Removed 0 items, ended 0 consents and deleted 0 members again.');
});

it('has the whole search written anew', async () => {
  const db = await testDatabase();
  const { code, text } = await command(db, 'index-again');
  expect(code).toBe(0);
  expect(text).toBe('Asked for 0 items. The worker writes them one after another.');
});

describe('the scanner', () => {
  const ask = async (scanner: Tools['scanner']) =>
    commandWith({ ...testTools(), scanner }, await testDatabase(), 'scanner');

  it('is awake if it finds the file for trying scanners, and nothing else', async () => {
    const { code, text } = await ask(testTools().scanner);
    expect(text).toContain('lets a harmless one pass');
    expect(code).toBe(0);
  });

  it.each([
    ['lets everything pass', false],
    ['stops everything', true],
  ])('is not awake if it %s', async (_, isHarmful) => {
    const { code, text } = await ask({
      ...testScanner,
      isHarmful: () => Promise.resolve(isHarmful),
    });
    expect(text).toContain('does not tell a harmful file');
    expect(code).toBe(1);
  });

  it('is missed where there is none', async () => {
    const { code, text } = await ask(undefined);
    expect(text).toContain('There is no scanner');
    expect(code).toBe(1);
  });
});

describe('the storage', () => {
  const ask = async (change: Partial<Tools> = {}, answer?: number) => {
    const quarantine = memoryQuarantine();
    vi.stubGlobal('fetch', async (address: string, { method, body }: RequestInit) => {
      const isSent = method === 'PUT';
      const status = isSent ? await quarantine.receive(address, body as Uint8Array) : 200;
      const headers = { 'access-control-allow-origin': 'https://site.invalid' };
      return new Response('', { status: answer ?? status, headers });
    });
    onTestFinished(() => {
      vi.unstubAllGlobals();
    });
    return commandWith({ ...testTools(), quarantine, ...change }, await testDatabase(), 'storage');
  };

  it('is fine if it does what we rely on', async () => {
    const { code, text } = await ask();
    expect(text).toBe('The storage does everything that we rely on.');
    expect(code).toBe(0);
  });

  it('is not if it does something else, and then each of it is named', async () => {
    const { code, text } = await ask({}, 200);
    expect(text).toContain('The storage takes more from a browser than the address was made for.');
    expect(code).toBe(1);
  });

  it('is tried without the one for what arrives where nothing can arrive', async () => {
    const { code, text } = await ask({ quarantine: undefined });
    expect(text).toContain('No files can arrive here');
    expect(code).toBe(0);
  });
});

describe('the converters', () => {
  const ask = async (leaks: readonly string[]) => {
    const tools = testTools();
    const converters = { ...tools.converters, leaks: () => Promise.resolve(leaks) };
    return commandWith({ ...tools, converters }, await testDatabase(), 'converters');
  };

  it('are fine if they work and nothing gets out', async () => {
    const { code, text } = await ask([]);
    expect(text).toContain('They are locked in.');
    expect(code).toBe(0);
  });

  it('say whether one of them writes down recordings', async () => {
    const tools = testTools();
    const ask = async (hears: boolean) => {
      const converters = { ...tools.converters, hears };
      const { text } = await commandWith(
        { ...tools, converters },
        await testDatabase(),
        'converters',
      );
      return text;
    };
    expect(await ask(true)).toContain('has understood our voice');
    expect(await ask(false)).toContain('None of them writes down recordings');
  });

  it('are not if a hostile file could do something', async () => {
    const { code, text } = await ask(['reach the network']);
    expect(text).toContain('A hostile file could reach the network.');
    expect(code).toBe(1);
  });
});

describe('the accounts of the old site', () => {
  const exported = async (users: Parameters<typeof oldSiteExport>[0]) => {
    const folder = await mkdtemp(path.join(tmpdir(), 'old-'));
    onTestFinished(async () => rm(folder, { recursive: true }));
    const file = path.join(folder, 'users.json');
    await writeFile(file, oldSiteExport(users));
    return file;
  };

  it('are brought over when asked twice, and nobody is named', async () => {
    const db = await testDatabase();
    const Password = await oldHash('три синджира роби');
    const users = [{ Password }, { Password: null }, { EMail: 'member1@example.org' }];
    const file = await exported([...users, { EMailVerified: '0' }, { EMail: 'none' }]);
    const members = async () =>
      (await db.admin.query('SELECT count(*)::int AS members FROM member')).rows as unknown[];

    const said = await command(db, 'old-accounts', file);
    expect(said.code).toBe(0);
    expect(said.text.split('\n')).toEqual([
      '     2 become members',
      '     1 have the address of another old account, and are joined to that one',
      '       3',
      '     0 have the address of a member of this site, and are joined to them',
      '     0 came with an earlier import',
      '     0 are of people who have left this site, and stay away',
      '     0 have an address that may still go back to another member: try again in a week',
      '     1 were never confirmed, and stay behind',
      '     1 have no address that works, and stay behind',
      '       5',
      '     1 of the new members have no password that we can check, and need a new one',
      '       2',
      '     0 of the new members have no name that we can show',
      'Nothing was written. Add --write to do it.',
    ]);
    expect(await members()).toEqual([{ members: 0 }]);

    const done = await command(db, 'old-accounts', file, '--write');
    expect(done).toEqual({ code: 0, text: said.text.replace(/Nothing.*$/u, 'Done.') });
    expect(await members()).toEqual([{ members: 2 }]);
  });

  it('stay where they are if the file is another one, or none', async () => {
    const db = await testDatabase();
    const missing = await command(db, 'old-accounts', '/there/is/none');
    expect(missing).toEqual({ code: 1, text: 'This file cannot be read.' });
    const { code, text } = await command(db, 'old-accounts', import.meta.filename, '--write');
    expect({ code, text }).toEqual({ code: 1, text: expect.stringContaining('JSON') as string });
  });

  it('stay where they are if nobody can say who has left this site', async () => {
    const database = await testDatabase();
    const list = () => {
      throw new Error('No storage');
    };
    const answer = oldAccounts(await exported([{}]), true, {
      database,
      files: { list },
      clock: testTools().clock,
      print: vi.fn(),
    });
    await expect(answer).rejects.toThrow('No storage');
    expect((await database.admin.query('SELECT FROM member')).rowCount).toBe(0);
  });
});

describe('the recordings of the old site', () => {
  const FILM = Buffer.from('\0\0\0\u0014ftypqt  \0\0\0\0qt  ', 'latin1');
  /** A folder with the table and two films. The second one is another than it was there. */
  const folderOf = async (videos: Parameters<typeof oldVideosExport>[0]) => {
    const folder = await mkdtemp(path.join(tmpdir(), 'old-'));
    onTestFinished(async () => rm(folder, { recursive: true }));
    const sum = createHash('sha256').update(FILM).digest('hex');
    await writeFile(path.join(folder, 'videos.json'), oldVideosExport(videos));
    await writeFile(
      path.join(folder, 'checksums.txt'),
      `${sum}  video-1.mp4\n${sum}  video-2.mp4\n`,
    );
    await writeFile(path.join(folder, 'video-1.mp4'), FILM);
    await writeFile(path.join(folder, 'video-2.mp4'), 'another');
    return folder;
  };

  it('are brought over when asked twice, and nobody is named', async () => {
    const db = await testDatabase();
    const ana = newMember();
    await db.admin.query('INSERT INTO member (id, email, language) VALUES ($1, $2, $3)', [
      ...[ana.id, 'ana@example.org', 'bg'],
    ]);
    await db.admin.query('INSERT INTO old_account (id, member_id) VALUES ($1, $2)', [
      ...[oldAccountId(1), ana.id],
    ]);
    const folder = await folderOf([{ Subject: null }, {}, {}, { UserId: '2' }]);
    const items = async () =>
      (await db.admin.query('SELECT state FROM archive_item')).rows as unknown[];
    const guid = (number: number) =>
      `       00000000-0000-4000-8000-${String(number).padStart(12, '0')}`;

    const said = await command(db, 'old-recordings', folder);
    expect(said.text.split('\n')).toEqual([
      '     1 become drafts that only their member sees',
      '     0 came with an earlier import',
      '     0 came with an earlier import, and our server still has to look at their file',
      '     0 came with an earlier import, and our server refused their file',
      '     0 were removed from this site, and stay away',
      '     0 are of people who have left this site, and stay away',
      '     1 are of an account that has not come, and stay behind',
      guid(4),
      '     0 are of a kind that we do not know, or have a file that is no recording',
      '     0 are of somebody under 18, and stay behind',
      '     1 have no file in this folder',
      guid(3),
      '     0 have a file that is too large for this site',
      '     1 have another file than the list of checksums says',
      guid(2),
      '     1 of the new drafts have no place that we are sure of',
      guid(1),
      '     0 of the new drafts have no day',
      '     1 of the new drafts do not say who speaks',
      guid(1),
      '     0 of the new drafts have lost a text that we cannot show',
      'Nothing was written. Add --write to do it.',
      'Nobody has shown us that those who speak have agreed. So every one of them is private.',
    ]);
    expect(said.code).toBe(0);
    expect(await items()).toEqual([]);

    const done = await command(db, 'old-recordings', folder, '--write');
    expect(done).toEqual({ code: 0, text: said.text.replace(/Nothing.*$/mu, 'Done.') });
    expect(await items()).toEqual([{ state: 'draft' }]);
  });

  it('stay where they are if something is missing', async () => {
    const db = await testDatabase();
    const nowhere = await command(db, 'old-recordings', '/there/is/none');
    expect(nowhere).toEqual({ code: 1, text: expect.stringContaining('videos.json') as string });

    const folder = await folderOf([{}]);
    const tools = { ...testTools(), quarantine: undefined };
    const closed = await commandWith(tools, db, 'old-recordings', folder);
    expect(closed).toEqual({ code: 1, text: 'No files can arrive here: docs/settings.md.' });

    await rm(path.join(folder, 'checksums.txt'));
    expect((await command(db, 'old-recordings', folder)).code).toBe(1);
    await writeFile(path.join(folder, 'checksums.txt'), 'none');
    const wrong = await command(db, 'old-recordings', folder);
    expect(wrong).toEqual({ code: 1, text: expect.stringContaining('line 1') as string });
  });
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
    expect(log).toHaveBeenCalledWith(expect.objectContaining({ task: 'tidy' }));
    expect(log).toHaveBeenCalledWith({ task: 'watch', outcome: 'done' });
  });
  stop.abort();
  expect(await ended).toBe(0);
  const broken = log.mock.calls.flat().filter((record) => record.broken);
  expect(broken).toEqual([
    { task: 'tidy', broken: expect.objectContaining({ name: 'Error' }) as unknown },
  ]);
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
  const onlyForTheSite = ['RATE_LIMIT_SECRET', 'SECOND_STEP_KEYS', 'DOWNLOADS'];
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
    const [said, complaints, end] = await ended;
    expect([complaints, end]).toEqual(['', [0, null]]);
    // The watch tells every minute that it has looked, and the first time at once.
    const lines = said
      .split('\n')
      .filter((line) => line !== '' && !line.includes('"task":"watch"'));
    expect(lines).toEqual([]);
  });

  const mayBeMissing = [
    'NODE_ENV',
    'STAGING_SMS_MAILBOX',
    'GOOGLE_SIGN_IN',
    'APPLE_SIGN_IN',
    'UPLOADS',
    'SCANNER_URL',
    'SPEECH_PROGRAM',
  ];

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
      severity: 'ERROR',
      '@type': expect.stringMatching(/ReportedErrorEvent$/u) as string,
      // Its name and the places, as Google wants them.
      message: expect.stringMatching(/^PrismaClient\w+\n(?: {4}at .+\n?)+$/u) as string,
    });
    expect(output + problems).not.toContain('db.invalid');
  });
});
