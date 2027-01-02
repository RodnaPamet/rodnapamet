import { ifAlone } from '@rodnapamet/db';
import { testDatabase } from '@rodnapamet/db/testing';
import { pretend } from '@rodnapamet/db/testing/programs';
import { createHash } from 'node:crypto';
import { text } from 'node:stream/consumers';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { backUp, databaseRecord, type DumpRecord, type SafeStore } from '../src/backup.ts';
import type { LogRecord } from '../src/log.ts';
import { testClock } from '../src/testing/index.ts';

afterEach(() => {
  vi.unstubAllEnvs();
});

const HOUR = 60 * 60 * 1000;
/** The day on which the clock of the tests begins. */
const DAY = '2027-03-01';

/** The program and the other company, both pretended. */
async function copying(dump = 'echo the whole database') {
  const { urls } = await testDatabase();
  const program = pretend('pg_dump', dump);
  const held = new Map<string, string>();
  const did: string[] = [];
  const store: SafeStore = {
    has: (name) => Promise.resolve(held.has(name)),
    put: async (name, pieces) => {
      const whole = await text(pieces);
      held.set(name, whole);
      did.push(`put ${name}`);
    },
    addGone: vi.fn<SafeStore['addGone']>(() => {
      did.push('gone');
      return Promise.resolve();
    }),
    matchFiles: vi.fn<SafeStore['matchFiles']>(() => {
      did.push('files');
      return Promise.resolve();
    }),
  };
  const clock = testClock();
  const lines: LogRecord[] = [];
  const tools = {
    ...{ databaseUrl: urls.backup, store, clock },
    log: (line: LogRecord) => void lines.push(line),
  };
  return {
    ...{ program, held, did, store, clock, tools },
    backUp: () => backUp(tools),
    tasks: () =>
      lines
        .splice(0)
        .map(({ task, outcome, broken }) => `${task ?? ''} ${broken ? 'broken' : (outcome ?? '')}`),
  };
}

describe('the daily copy', () => {
  it('first says who is gone, and brings the database before the files', async () => {
    const all = await copying();
    await all.backUp();

    const dump = `database/${DAY}T08:00:00.000Z.dump`;
    expect(all.did).toEqual([
      ...['gone', `put ${dump}`, `put done/${DAY}-database.json`],
      ...['files', `put done/${DAY}-files.json`],
    ]);
    expect(all.held.get(dump)).toBe('the whole database\n');
    expect(all.tasks()).toEqual([
      ...['backup.gone done', 'backup.database done', 'backup.files done'],
      'backup done',
    ]);
  });

  it('writes down what is in it, so that a restored one can be compared', async () => {
    const all = await copying();
    await all.backUp();

    const record = JSON.parse(all.held.get(databaseRecord(DAY)) ?? '') as DumpRecord;
    const whole = all.held.get(record.dump) ?? '';
    expect(record).toMatchObject({
      bytes: whole.length,
      sha256: createHash('sha256').update(whole).digest('hex'),
      holdings: { member: { rows: 0, sum: '0' } },
    });
    expect(Object.keys(record.holdings).length).toBeGreaterThan(40);
  });

  it('is made once a day, and who is gone goes every time', async () => {
    const all = await copying();
    await all.backUp();
    all.did.length = 0;

    all.clock.advance(HOUR);
    await all.backUp();
    expect(all.did).toEqual(['gone']);

    all.clock.advance(24 * HOUR);
    await all.backUp();
    expect(all.did).toHaveLength(6);
  });

  it('is made by the next run if this one fails, under another name', async () => {
    const all = await copying(
      'if [ -e "$0.tried" ]; then echo whole; else touch "$0.tried"; exit 1; fi',
    );
    await expect(all.backUp()).rejects.toThrow('pg_dump ended with 1.');
    // Nobody is told that it is done, and no record says that there is a copy.
    expect(all.tasks()).not.toContain('backup done');
    expect(all.held.has(databaseRecord(DAY))).toBe(false);

    all.clock.advance(HOUR);
    await all.backUp();
    const record = JSON.parse(all.held.get(databaseRecord(DAY)) ?? '') as DumpRecord;
    expect(record.dump).toBe(`database/${DAY}T09:00:00.000Z.dump`);
    expect(all.tasks()).toContain('backup done');
  });

  it('goes on with the files if the database fails, and says which of them it was', async () => {
    const all = await copying('exit 1');
    await expect(all.backUp()).rejects.toThrow('pg_dump ended with 1.');

    expect(all.did).toEqual(['gone', 'files', `put done/${DAY}-files.json`]);
    expect(all.tasks()).toEqual([
      'backup.gone done',
      'backup.database broken',
      'backup.files done',
    ]);
  });

  it('keeps the copy of the database if only the files fail', async () => {
    const all = await copying();
    vi.mocked(all.store.matchFiles).mockRejectedValueOnce(new Error('away'));
    await expect(all.backUp()).rejects.toThrow('away');
    all.did.length = 0;

    await all.backUp();
    expect(all.did).toEqual(['gone', 'files', `put done/${DAY}-files.json`]);
  });

  it('leaves it to another one that is at it', async () => {
    const all = await copying();
    await ifAlone(all.tools.databaseUrl, all.backUp);

    expect(all.did).toEqual([]);
    expect(all.tasks()).toEqual(['backup postponed']);
  });
});
