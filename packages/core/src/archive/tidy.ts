import { endConsentsOfGone, type Database, type SystemTransaction } from '@rodnapamet/db';
import { DRAFT_DAYS, DRAFT_ENDING_DAYS, GIVER_DAYS, UPLOAD_DAYS } from '@rodnapamet/domain';
import type { Clock } from '../clock.ts';
import { tell } from '../notifications/tell.ts';
import { INCOMING, type Quarantine } from '../quarantine.ts';
import { NOT_BROUGHT } from './brought.ts';
import { moveItem } from './move.ts';

export interface TidyTools {
  readonly database: Pick<Database, 'withSystem'>;
  readonly clock: Clock;
  /** Without a storage for files nothing can be there to be removed. */
  readonly quarantine: Quarantine | undefined;
}

const HOUR = 60 * 60 * 1000;
const AT_ONCE = 100;
const OURS = /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/u;

/**
 * Cleans up what nobody goes on with: files that did not arrive, drafts that nobody has touched for a year,
 * private links that nobody has opened, consents to what is gone or has never come, and everything in the storage that no longer belongs to anything. Answers
 * whether there is more.
 */
export async function tidyArchive({ database, clock, quarantine }: TidyTools): Promise<boolean> {
  const now = clock.now();
  const before = (days: number) => new Date(now.getTime() - days * 24 * HOUR);
  const done = await database.withSystem('Gives up what nobody goes on with', async (tx) => {
    await tx.archiveFile.deleteMany({
      where: { state: 'awaited', touchedAt: { lt: before(UPLOAD_DAYS) } },
    });
    const announced = await announceEnd(tx, before(DRAFT_DAYS - DRAFT_ENDING_DAYS), now);
    const given = { untouched: before(DRAFT_DAYS), announced: before(DRAFT_ENDING_DAYS) };
    const drafts = await giveUpDrafts(tx, given, now);
    await tx.itemLink.deleteMany({ where: { openedAt: null, endsAt: { lte: now } } });
    const gone = { at: now, unused: before(GIVER_DAYS), most: AT_ONCE };
    return [announced, drafts, await endConsentsOfGone(tx, gone)];
  });
  if (quarantine)
    await tidyStorage({ database, quarantine, before: new Date(now.getTime() - HOUR) });
  return done.includes(AT_ONCE);
}

/** Tells whose draft is about to be given up. Once, unless they go on with it and leave it again. */
async function announceEnd(tx: SystemTransaction, untouched: Date, now: Date): Promise<number> {
  const drafts = await tx.archiveItem.findMany({
    where: {
      ...{ state: 'draft', sentAt: null, changedAt: { lt: untouched } },
      ...NOT_BROUGHT,
      notifications: { none: { kind: 'draft_ending', createdAt: { gte: untouched } } },
    },
    select: { id: true, memberId: true },
    take: AT_ONCE,
  });
  const news = drafts.map(({ id, memberId }) => ({
    ...{ memberId, kind: 'draft_ending' as const },
    about: { itemId: id },
  }));
  await tell(tx, news, now);
  return drafts.length;
}

/** Only of what its contributor has heard in time. What they heard before they last touched it does not count. */
async function giveUpDrafts(
  tx: SystemTransaction,
  { untouched, announced }: { readonly untouched: Date; readonly announced: Date },
  now: Date,
): Promise<number> {
  const old = {
    state: 'draft',
    sentAt: null,
    changedAt: { lt: untouched },
    ...NOT_BROUGHT,
    notifications: {
      some: { kind: 'draft_ending', createdAt: { gte: untouched, lt: announced } },
    },
  } as const;
  const drafts = await tx.archiveItem.findMany({ where: old, select: { id: true }, take: AT_ONCE });
  for (const { id } of drafts) {
    // Perhaps its owner has just come back to it.
    const { count } = await tx.archiveItem.updateMany({
      where: { id, ...old },
      data: { changedAt: now },
    });
    if (count === 1) await moveItem(tx, 'server', { id, to: 'removed', now });
  }
  return drafts.length;
}

/**
 * What has just come may have a row in a moment, so we leave alone whatever is younger than an hour. The rest
 * stays only as long as its row does.
 */
async function tidyStorage({
  database,
  quarantine,
  before,
}: {
  readonly database: Pick<Database, 'withSystem'>;
  readonly quarantine: Quarantine;
  readonly before: Date;
}): Promise<void> {
  const rowsOf = async (keys: readonly string[]) => {
    const rows = await database.withSystem('Looks up whose files are in the storage', (tx) =>
      tx.archiveFile.findMany({
        where: { id: { in: keys.map(idIn) } },
        select: { id: true, state: true, upload: true },
        take: AT_ONCE,
      }),
    );
    return new Map(rows.map((row) => [row.id, row]));
  };
  for await (const uploads of batches(quarantine.unfinished(), before)) {
    const rows = await rowsOf(uploads.map(({ key }) => key));
    for (const upload of uploads) {
      const row = rows.get(idIn(upload.key));
      if (row?.state !== 'awaited' || row.upload !== upload.id) await quarantine.giveUp(upload);
    }
  }
  for await (const files of batches(quarantine.finished(), before)) {
    const rows = await rowsOf(files.map(({ key }) => key));
    for (const { key } of files) {
      const state = rows.get(idIn(key))?.state;
      if (state !== 'awaited' && state !== 'arrived') await quarantine.remove(key);
    }
  }
}

const idIn = (key: string): string => key.slice(INCOMING.length + 1);

/** Only what this program has put there. A folder that somebody has made by hand is not our business. */
async function* batches<T extends { readonly key: string; readonly since: Date }>(
  all: AsyncIterable<T>,
  before: Date,
): AsyncGenerator<readonly T[]> {
  let batch: T[] = [];
  for await (const one of all) {
    if (one.since >= before || !OURS.test(idIn(one.key))) continue;
    batch.push(one);
    if (batch.length < AT_ONCE) continue;
    yield batch;
    batch = [];
  }
  if (batch.length > 0) yield batch;
}
