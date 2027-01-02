import { whereItBroke } from '@rodnapamet/domain';
import { ifAlone, takeOut, type Holdings } from '@rodnapamet/db';
import { createHash } from 'node:crypto';
import type { Clock } from './clock.ts';
import type { Log } from './log.ts';

/**
 * What a second company keeps of ours: everything that the site could not get back otherwise. Each file is
 * locked before it leaves us, and that company never gets the key.
 */
export interface SafeStore {
  readonly has: (name: string) => Promise<boolean>;
  /** Takes in one file that nobody has as a whole beforehand. */
  readonly put: (name: string, pieces: AsyncIterable<Uint8Array>) => Promise<void>;
  /** Takes in who and what is gone, so that nobody comes back with an old copy. It only ever adds. */
  readonly addGone: () => Promise<void>;
  /** Makes it hold the same files as our own storage, no more and no less. */
  readonly matchFiles: () => Promise<void>;
}

/** What stands beside a copy of the database. Without it a copy does not count: it may be half of one. */
export interface DumpRecord {
  /** Its name in the store. */
  readonly dump: string;
  readonly bytes: number;
  readonly sha256: string;
  readonly holdings: Holdings;
}

export interface BackupTools {
  /** Opens the database as the role that reads everything and changes nothing. */
  readonly databaseUrl: string;
  readonly store: SafeStore;
  readonly clock: Clock;
  readonly log: Log;
}

/** Where the record of a day stands, once its copy of the database is whole. */
export const databaseRecord = (day: string) => `done/${day}-database.json`;
const filesRecord = (day: string) => `done/${day}-files.json`;

/**
 * Brings the store up to date. It may run as often as you like: the database and the files go once a day, and
 * who is gone goes every time. So whatever fails is made up for by the next run, and never keeps the others from
 * going. Does nothing while another one is at it.
 */
export async function backUp({ databaseUrl, store, clock, log }: BackupTools): Promise<void> {
  const failures: unknown[] = [];
  const timed = async (task: string, work: () => Promise<void>) => {
    const begun = clock.now().getTime();
    try {
      await work();
      log({ task, outcome: 'done', milliseconds: clock.now().getTime() - begun });
    } catch (error) {
      log({ task, broken: whereItBroke(error) });
      failures.push(error);
    }
  };
  const day = clock.now().toISOString().slice(0, 10);
  const once = async (record: string, task: string, work: () => Promise<object>) => {
    if (await store.has(record)) return;
    await timed(task, async () => {
      const about = await work();
      await store.put(record, oneText(JSON.stringify(about)));
    });
  };

  const wasAlone = await ifAlone(databaseUrl, async () => {
    await timed('backup.gone', store.addGone);
    await once(databaseRecord(day), 'backup.database', () =>
      // Each try has a name of its own, so a broken one never stands in the way of the next.
      sendDatabase(databaseUrl, store, `database/${clock.now().toISOString()}.dump`),
    );
    await once(filesRecord(day), 'backup.files', async () => {
      await store.matchFiles();
      return { finished: clock.now().toISOString() };
    });
  });
  // Google then calls the whole run a failed one.
  if (failures.length > 0) throw failures[0];
  // Somebody waits for this line, and says so when it does not come: docs/procedures/alarms.md.
  log({ task: 'backup', outcome: wasAlone ? 'done' : 'postponed' });
}

async function sendDatabase(url: string, store: SafeStore, dump: string): Promise<DumpRecord> {
  const hash = createHash('sha256');
  let bytes = 0;
  const holdings = await takeOut(url, (pieces) =>
    store.put(
      dump,
      (async function* () {
        for await (const piece of pieces) {
          hash.update(piece);
          bytes += piece.length;
          yield piece;
        }
      })(),
    ),
  );
  return { dump, bytes, sha256: hash.digest('hex'), holdings };
}

// eslint-disable-next-line @typescript-eslint/require-await -- the store takes only what comes bit by bit
async function* oneText(text: string): AsyncGenerator<Uint8Array> {
  yield Buffer.from(text);
}
